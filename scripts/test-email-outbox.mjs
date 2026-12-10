/**
 * Email outbox trigger test.
 *
 * Spins up a throwaway Postgres 16 container, applies migrations 0000-0004,
 * seeds one shop and exercises every queue_* trigger branch. Never touches the
 * hosted database: DATABASE_URL is overridden for the child migrate process.
 *
 * Usage: node scripts/test-email-outbox.mjs   (keeps no state; KEEP=1 to keep)
 */

import { execFileSync, spawnSync } from "node:child_process";
import postgres from "postgres";

const NAME = "bb-outbox-test-pg";
const PORT = "5434";
const URL = `postgres://postgres:test@127.0.0.1:${PORT}/barberbook`;

const shopId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const memberId = "33333333-3333-4333-8333-333333333333";
const staffId = "44444444-4444-4444-8444-444444444444";
const serviceId = "55555555-5555-4555-8555-555555555555";
const customerId = "66666666-6666-4666-8666-666666666666";

let failures = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function docker(args, options = {}) {
  return spawnSync("docker", args, { encoding: "utf8", ...options });
}

async function waitForPostgres() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const probe = docker([
      "exec",
      NAME,
      "pg_isready",
      "-U",
      "postgres",
      "-d",
      "barberbook",
    ]);
    if (probe.status === 0) return;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("Postgres container did not become ready in 60s");
}

docker(["rm", "-f", NAME]);

const started = docker([
  "run",
  "-d",
  "--name",
  NAME,
  "-p",
  `127.0.0.1:${PORT}:5432`,
  "-e",
  "POSTGRES_PASSWORD=test",
  "-e",
  "POSTGRES_DB=barberbook",
  "postgres:16-alpine",
]);
if (started.status !== 0) {
  console.error(started.stderr || started.stdout);
  process.exit(1);
}

let sql;
try {
  await waitForPostgres();

  sql = postgres(URL, { max: 1, onnotice: () => undefined });

  // Supabase roles that migration 0001/0004 revoke from.
  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
      END IF;
    END $$`;

  execFileSync(process.execPath, ["scripts/migrate.mjs"], {
    env: { ...process.env, DATABASE_URL: URL },
    stdio: "inherit",
  });

  /* ---------------------------------------------------------------- */
  /* Fixtures                                                          */
  /* ---------------------------------------------------------------- */

  await sql.begin(async (tx) => {
    await tx`INSERT INTO public.shops (id, slug, name, phone, city, timezone)
      VALUES (${shopId}, 'outbox-test', 'Outbox Cuts', '+94 11 000 0000', 'Colombo', 'Asia/Colombo')`;
    await tx`INSERT INTO public.shop_settings (shop_id) VALUES (${shopId})`;
    await tx`INSERT INTO public.profiles (id, email, full_name)
      VALUES (${userId}, 'Owner@Example.com', 'Owner One')`;
    await tx`INSERT INTO public.shop_members (id, shop_id, user_id, role)
      VALUES (${memberId}, ${shopId}, ${userId}, 'owner')`;
    await tx`INSERT INTO public.staff (id, shop_id, member_id, display_name)
      VALUES (${staffId}, ${shopId}, ${memberId}, 'Amara')`;
    await tx`INSERT INTO public.services
        (id, shop_id, name, duration_minutes, price_cents)
      VALUES (${serviceId}, ${shopId}, 'Signature fade', 30, 250000)`;
    await tx`INSERT INTO public.customers (id, shop_id, full_name, phone_e164)
      VALUES (${customerId}, ${shopId}, 'Nuwan Perera', '+94771234567')`;
  });

  /* ---------------------------------------------------------------- */
  /* Helpers                                                           */
  /* ---------------------------------------------------------------- */

  const rows = (bookingId) =>
    sql`SELECT kind, recipient_kind, recipient_email, dedupe_key, payload, status
        FROM public.email_outbox WHERE booking_id = ${bookingId}
        ORDER BY created_at, kind, recipient_kind`;

  let referenceSeq = 0;
  const makeBooking = async ({
    source = "online",
    status = "confirmed",
    email = "nuwan@example.com",
  }) => {
    referenceSeq += 1;
    /* Each fixture sits in its own hour so the exclusion constraint never
     * rejects two test bookings against the same barber. */
    const startsAt = new Date(Date.UTC(2026, 11, 20, 4, 30) + (referenceSeq - 1) * 3_600_000);
    const endsAt = new Date(startsAt.getTime() + 30 * 60_000);
    const [booking] = await sql`
      INSERT INTO public.bookings (
        shop_id, reference, staff_id, service_id, customer_id,
        customer_name, customer_phone_e164, customer_email,
        starts_at, ends_at, occupies_until, status, source,
        service_name, duration_minutes, service_price_cents,
        appointment_fee_cents, total_cents
      ) VALUES (
        ${shopId}, ${`BB-TEST-${referenceSeq}`}, ${staffId}, ${serviceId}, ${customerId},
        'Nuwan Perera', '+94771234567', ${email},
        ${startsAt.toISOString()}::timestamptz,
        ${endsAt.toISOString()}::timestamptz,
        ${endsAt.toISOString()}::timestamptz,
        ${status}::public.booking_status, ${source}::public.booking_source,
        'Signature fade', 30, 250000, 0, 250000
      ) RETURNING id`;
    return booking.id;
  };

  /* ---------------------------------------------------------------- */
  /* Welcome email                                                     */
  /* ---------------------------------------------------------------- */

  const [welcome] = await sql`
    SELECT kind, recipient_kind, recipient_email, dedupe_key, payload
    FROM public.email_outbox WHERE kind = 'welcome'`;
  check("profile insert queues one welcome email", Boolean(welcome));
  check(
    "welcome email is lowercased and keyed by profile id",
    welcome?.recipient_email === "owner@example.com" &&
      welcome?.dedupe_key === `welcome:${userId}`,
  );
  check(
    "welcome payload carries the full name",
    welcome?.payload?.fullName === "Owner One",
  );

  /* ---------------------------------------------------------------- */
  /* Online booking                                                    */
  /* ---------------------------------------------------------------- */

  const onlineId = await makeBooking({});
  const onlineRows = await rows(onlineId);
  check(
    "online booking queues customer + barber emails",
    onlineRows.length === 2,
    JSON.stringify(onlineRows.map((r) => r.recipient_kind)),
  );
  const customerRow = onlineRows.find((r) => r.recipient_kind === "customer");
  const barberRow = onlineRows.find((r) => r.recipient_kind === "barber");
  check(
    "customer email goes to the booking email",
    customerRow?.recipient_email === "nuwan@example.com",
  );
  check(
    "barber email resolves through staff -> member -> profile",
    barberRow?.recipient_email === "owner@example.com",
  );
  check(
    "payload includes shop, barber, service, time and reference",
    customerRow?.payload?.shopName === "Outbox Cuts" &&
      customerRow?.payload?.staffName === "Amara" &&
      customerRow?.payload?.serviceName === "Signature fade" &&
      customerRow?.payload?.reference === "BB-TEST-1" &&
      typeof customerRow?.payload?.startsAt === "string",
  );
  check(
    "queued rows start pending",
    onlineRows.every((r) => r.status === "pending"),
  );

  const noEmailId = await makeBooking({ email: null });
  const noEmailRows = await rows(noEmailId);
  check(
    "booking without an email still notifies the barber only",
    noEmailRows.length === 1 && noEmailRows[0].recipient_kind === "barber",
  );

  const walkInId = await makeBooking({ source: "walk_in" });
  const walkInRows = await rows(walkInId);
  check(
    "walk-ins never email the customer",
    walkInRows.every((r) => r.recipient_kind !== "customer"),
  );

  /* ---------------------------------------------------------------- */
  /* Reschedule + deduplication                                        */
  /* ---------------------------------------------------------------- */

  await sql`UPDATE public.bookings
    SET starts_at = timestamptz '2026-12-21 15:00+05:30',
        ends_at = timestamptz '2026-12-21 15:30+05:30',
        occupies_until = timestamptz '2026-12-21 15:30+05:30'
    WHERE id = ${onlineId}`;
  const rescheduled = await rows(onlineId);
  const rescheduleRows = rescheduled.filter((r) => r.kind === "booking_rescheduled");
  check(
    "reschedule queues one email per audience with a timestamped key",
    rescheduleRows.length === 2 &&
      rescheduleRows.every((r) => /:\d{14}:[0-9a-f-]{36}$/.test(r.dedupe_key)),
  );

  await sql`UPDATE public.bookings SET starts_at = starts_at WHERE id = ${onlineId}`;
  const afterSameUpdate = await rows(onlineId);
  check(
    "re-saving the same time does not duplicate reschedule mail",
    afterSameUpdate.filter((r) => r.kind === "booking_rescheduled").length === 2,
    `got ${afterSameUpdate.length} rows`,
  );

  /* ---------------------------------------------------------------- */
  /* Cancellation                                                      */
  /* ---------------------------------------------------------------- */

  await sql`UPDATE public.bookings
    SET status = 'cancelled', cancelled_by = 'customer'
    WHERE id = ${onlineId}`;
  const cancelled = await rows(onlineId);
  const cancelRows = cancelled.filter((r) => r.kind === "booking_cancelled");
  check(
    "customer cancellation queues customer + barber emails",
    cancelRows.length === 2,
    JSON.stringify(cancelRows.map((r) => r.recipient_kind)),
  );

  await sql`UPDATE public.bookings
    SET status = 'cancelled', cancel_reason = 'again'
    WHERE id = ${onlineId}`;
  const cancelAgain = await rows(onlineId);
  check(
    "re-cancelling does not queue a second email",
    cancelAgain.filter((r) => r.kind === "booking_cancelled").length === 2,
  );

  await sql`UPDATE public.bookings
    SET starts_at = timestamptz '2026-12-22 09:00+05:30',
        ends_at = timestamptz '2026-12-22 09:30+05:30',
        occupies_until = timestamptz '2026-12-22 09:30+05:30'
    WHERE id = ${onlineId}`;
  const afterCancelMove = await rows(onlineId);
  check(
    "moving a cancelled booking queues nothing",
    afterCancelMove.filter((r) => r.kind === "booking_rescheduled").length === 2,
  );

  const shopCancelId = await makeBooking({});
  await sql`UPDATE public.bookings
    SET status = 'cancelled', cancelled_by = 'shop_user'
    WHERE id = ${shopCancelId}`;
  const shopCancelRows = await rows(shopCancelId);
  check(
    "shop-side cancellation only emails the customer",
    shopCancelRows.filter((r) => r.kind === "booking_cancelled").length === 1 &&
      shopCancelRows.find((r) => r.kind === "booking_cancelled")?.recipient_kind ===
        "customer",
  );

  /* ---------------------------------------------------------------- */
  /* Approval flow                                                     */
  /* ---------------------------------------------------------------- */

  const pendingId = await makeBooking({ status: "pending" });
  await sql`UPDATE public.bookings SET status = 'confirmed' WHERE id = ${pendingId}`;
  const confirmedRows = await rows(pendingId);
  check(
    "pending -> confirmed queues a confirmation email",
    confirmedRows.filter((r) => r.kind === "booking_confirmed").length === 1 &&
      confirmedRows.find((r) => r.kind === "booking_confirmed")?.recipient_kind ===
        "customer",
  );

  /* ---------------------------------------------------------------- */
  /* Privacy                                                           */
  /* ---------------------------------------------------------------- */

  const [{ rls }] = await sql`
    SELECT relrowsecurity AS rls FROM pg_class WHERE oid = 'public.email_outbox'::regclass`;
  check("email_outbox has RLS enabled", rls === true);

  const grants = await sql`
    SELECT r.rolname, has_table_privilege(r.rolname, 'public.email_outbox', 'SELECT') AS can_select
    FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'public')`;
  check(
    "anon/authenticated have no direct table access",
    grants.filter((g) => g.rolname !== "public").every((g) => g.can_select === false),
  );

  let denied = false;
  try {
    await sql.begin(async (tx) => {
      await tx`SET LOCAL ROLE authenticated`;
      await tx`SELECT count(*) FROM public.email_outbox`;
    });
  } catch {
    denied = true;
  }
  check("querying the outbox as an authenticated user is denied", denied);
} finally {
  if (sql) await sql.end({ timeout: 5 }).catch(() => undefined);
  if (process.env.KEEP === "1") {
    console.log(`Container ${NAME} kept for inspection.`);
  } else {
    docker(["rm", "-f", NAME]);
  }
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll outbox trigger checks passed.");
