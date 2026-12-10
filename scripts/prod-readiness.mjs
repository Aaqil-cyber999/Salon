/* ---------------------------------------------------------------------------
 * Production-readiness checks against the hosted (or any) Supabase backend.
 *
 *   node scripts/prod-readiness.mjs            # run everything scriptable
 *   node scripts/prod-readiness.mjs --keep     # leave fixtures for inspection
 *
 * Uses the public anon key exactly like the browser (static mode RPCs), then
 * verifies trigger output and cleans up through DATABASE_URL. Only synthetic
 * test data (QA-marked phones / names) is created, and every fixture is
 * deleted in a finally block. Never point DATABASE_URL at a database you do
 * not own; cleanup deletes only rows this script created.
 * ------------------------------------------------------------------------- */

import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const URL_ = process.env.SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const DB = process.env.DATABASE_URL;
if (!URL_ || !ANON || !DB) {
  console.error("SUPABASE_URL / VITE_SUPABASE_ANON_KEY / DATABASE_URL required");
  process.exit(2);
}

const KEEP = process.argv.includes("--keep");
const EDGE_SECRET = readSecret("EMAIL_DISPATCH_SECRET");
const nonce = randomBytes(3).toString("hex").toUpperCase();
const QA_NAME = `QA ProdTest ${nonce}`;
const QA_EMAIL = "delivered@resend.dev";
const MARKER = `prod-readiness:${nonce}`;
const madePhones = [];
const madeBookingIds = [];
const results = [];

function readSecret(key) {
  try {
    const text = readFileSync("supabase/.env.local", "utf8");
    const line = text.split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim() : "";
  } catch {
    return "";
  }
}

function record(section, name, ok, detail = "") {
  results.push({ section, name, ok, detail });
  const tag = ok === true ? "PASS" : ok === false ? "FAIL" : "INFO";
  console.log(`${tag} [${section}] ${name}${detail ? ` — ${detail}` : ""}`);
}

function newPhone() {
  const phone = `+9477${String(1_000_000 + Math.floor(Math.random() * 8_999_999))}`;
  madePhones.push(phone);
  return phone;
}

const sha = (s) => createHash("sha256").update(s).digest("hex");
const newToken = () => randomBytes(24).toString("base64url");

async function rest(path, init = {}, key = ANON) {
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text.slice(0, 200);
  }
  return { status: res.status, body };
}

async function rpc(name, args) {
  return rest(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
}

function nextWeekdaySlot(daysAhead) {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  while (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1); // shops closed Sunday
  const ymd = d.toISOString().slice(0, 10);
  return `${ymd}T10:00:00+05:30`;
}

function shiftSlot(iso, minutes) {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

const sql = postgres(DB, { prepare: false, max: 1, onnotice: () => undefined });

const GALLE = {
  slug: "galle-road-cuts",
  id: "f5eaeede-05fe-4ea5-ad1a-6fcb70f17cfe",
  serviceId: "54a5169b-6ffe-4e4d-80f0-03f0fad52a9f",
  staffId: "3a6416f1-5072-475f-a328-fbdd448c2ce7",
};
const CEYLON = { slug: "ceylon-fade" };

let ceylon;
let ceylonSvc;

async function createBooking(slug, serviceId, startsAt, { phone, email, idem, staffId = null, note } = {}) {
  const args = {
    p_slug: slug,
    p_service_id: serviceId,
    p_staff_id: staffId,
    p_starts_at: startsAt,
    p_customer_name: QA_NAME,
    p_customer_phone: phone ?? newPhone(),
    p_note: note ?? MARKER,
    p_idempotency_key: idem ?? `${MARKER}:${randomBytes(4).toString("hex")}`,
    p_token_hash: sha(newToken()),
    p_customer_email: email ?? null,
  };
  const res = await rpc("create_public_booking", args);
  if (res.body?.reference) {
    const row = await sql`
      select id from bookings where shop_id = ${slug === GALLE.slug ? GALLE.id : ceylon.id}
        and reference = ${res.body.reference}`;
    if (row[0]) madeBookingIds.push(row[0].id);
  }
  return res.body;
}

async function ensureFreeSlot(baseIso, serviceId, staffId) {
  for (let i = 0; i < 8; i += 1) {
    const iso = shiftSlot(baseIso, i * 15);
    const probe = await createBooking(GALLE.slug, serviceId, iso, {
      staffId,
      phone: newPhone(),
      idem: `${MARKER}:probe:${i}`,
    });
    if (probe?.reference) {
      await sql`update bookings set status = 'cancelled', cancelled_by = 'shop'
        where reference = ${probe.reference}`;
      const row = await sql`select id from bookings where reference = ${probe.reference}`;
      if (row[0]) madeBookingIds.push(row[0].id);
      return { iso, ok: true };
    }
    if (probe?.error?.code !== "slot_unavailable") return { iso, ok: false, detail: JSON.stringify(probe) };
  }
  return { iso: baseIso, ok: false, detail: "no free slot" };
}

/* ------------------------------------------------------------------ */
async function sectionSecurity() {
  const S = "security";
  const tables = ["bookings", "customers", "profiles", "email_outbox", "shop_members", "platform_admins"];
  for (const t of tables) {
    const r = await rest(`${t}?select=*&limit=1`);
    const denied = r.status === 401 || r.status === 403 || (r.status === 200 && Array.isArray(r.body) && r.body.length === 0);
    record(S, `anon SELECT ${t}`, denied, `status=${r.status} body=${JSON.stringify(r.body)?.slice(0, 120)}`);
  }
  const patch = await rest("bookings?reference=eq.ZZZQANONE", {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ internal_note: "x" }),
  });
  record(S, "anon PATCH bookings", patch.status >= 400 || (Array.isArray(patch.body) && patch.body.length === 0), `status=${patch.status}`);
  const ins = await rest("email_outbox", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ kind: "welcome", recipient_kind: "shop_user", recipient_email: "x@y.z", dedupe_key: `qa-${nonce}` }),
  });
  record(S, "anon INSERT email_outbox", ins.status >= 400, `status=${ins.status} ${JSON.stringify(ins.body)?.slice(0, 120)}`);
  const admin = await rpc("static_is_admin", {});
  record(S, "anon RPC static_is_admin", admin.status >= 400 || admin.body === false, `status=${admin.status} body=${JSON.stringify(admin.body)?.slice(0, 120)}`);
  const upd = await rpc("shop_update_booking_status", {
    p_booking_id: "00000000-0000-0000-0000-000000000000",
    p_to: "cancelled",
    p_reason: "qa",
  });
  record(S, "anon shop_update_booking_status", upd.body?.error?.code === "not_found" || upd.status >= 400, `status=${upd.status} ${JSON.stringify(upd.body)?.slice(0, 120)}`);
  const edgeNoSecret = await fetch(`${URL_}/functions/v1/send-email`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    body: JSON.stringify({ drain: true }),
  });
  record(S, "edge function rejects missing secret", edgeNoSecret.status === 401, `status=${edgeNoSecret.status}`);
}

/* ------------------------------------------------------------------ */
async function sectionBooking() {
  const S = "booking";
  const slot = await ensureFreeSlot(nextWeekdaySlot(3), GALLE.serviceId, GALLE.staffId);
  if (!slot.ok) return record(S, "free slot found", false, slot.detail), null;
  record(S, "free slot found", true, slot.iso);

  const phone = newPhone();
  const idem = `${MARKER}:appt`;
  const made = await createBooking(GALLE.slug, GALLE.serviceId, slot.iso, {
    phone, email: QA_EMAIL, idem, staffId: GALLE.staffId, note: MARKER,
  });
  record(S, "booking created", Boolean(made?.reference), JSON.stringify(made).slice(0, 160));
  if (!made?.reference) return null;

  const again = await createBooking(GALLE.slug, GALLE.serviceId, slot.iso, { phone, email: QA_EMAIL, idem, staffId: GALLE.staffId });
  record(S, "idempotent retry reuses booking", again?.reused === true && again?.reference === made.reference, JSON.stringify(again));

  const token = newToken();
  const lookup = await rpc("lookup_public_booking", {
    p_slug: GALLE.slug, p_reference: made.reference, p_phone: phone, p_new_token_hash: sha(token),
  });
  record(S, "lookup by reference+phone", lookup.body?.booking?.reference === made.reference, `status=${lookup.status} code=${lookup.body?.error?.code ?? "ok"}`);

  const view = await rpc("get_booking_by_token", { p_token_hash: sha(token) });
  record(S, "manage link token resolves", view.body?.booking?.reference === made.reference, `status=${view.status}`);

  const badCancel = await rpc("cancel_booking_by_token", { p_token_hash: sha(newToken()), p_reason: "qa" });
  record(S, "unknown token rejected", badCancel.body?.error?.code === "not_found", JSON.stringify(badCancel.body)?.slice(0, 120));

  const limitPhone = newPhone();
  const b1 = await createBooking(GALLE.slug, GALLE.serviceId, shiftSlot(slot.iso, 60), { phone: limitPhone, staffId: GALLE.staffId });
  const b2 = await createBooking(GALLE.slug, GALLE.serviceId, shiftSlot(slot.iso, 120), { phone: limitPhone, staffId: GALLE.staffId });
  const b3 = await createBooking(GALLE.slug, GALLE.serviceId, shiftSlot(slot.iso, 180), { phone: limitPhone, staffId: GALLE.staffId });
  record(S, "per-phone active limit (2)", Boolean(b1?.reference) && Boolean(b2?.reference) && b3?.error?.code === "booking_limit_reached", JSON.stringify(b3));

  const past = await createBooking(GALLE.slug, GALLE.serviceId, shiftSlot(new Date().toISOString(), -60), { phone: newPhone(), staffId: GALLE.staffId });
  record(S, "past slot refused", past?.error?.code === "slot_unavailable", JSON.stringify(past)?.slice(0, 160));

  const soon = await createBooking(GALLE.slug, GALLE.serviceId, shiftSlot(new Date().toISOString(), 20), { phone: newPhone(), staffId: GALLE.staffId });
  record(S, "min-notice refused (60 min)", soon?.error?.code === "slot_unavailable", JSON.stringify(soon)?.slice(0, 160));

  const badPhone = await createBooking(GALLE.slug, GALLE.serviceId, shiftSlot(slot.iso, 240), { phone: "0771234567", staffId: GALLE.staffId });
  record(S, "bad phone refused", badPhone?.error?.code === "validation_error", JSON.stringify(badPhone)?.slice(0, 140));

  const cancelled = await rpc("cancel_booking_by_token", { p_token_hash: sha(token), p_reason: "QA cleanup" });
  record(S, "customer cancel succeeds", cancelled.body?.booking?.status === "cancelled", JSON.stringify(cancelled.body)?.slice(0, 140));
  const twice = await rpc("cancel_booking_by_token", { p_token_hash: sha(token), p_reason: "again" });
  record(S, "second cancel refused", twice.body?.error?.code === "conflict", JSON.stringify(twice.body)?.slice(0, 140));

  const refill = await createBooking(GALLE.slug, GALLE.serviceId, slot.iso, { phone: newPhone(), staffId: GALLE.staffId });
  record(S, "cancelled slot freed", Boolean(refill?.reference), JSON.stringify(refill)?.slice(0, 140));
  if (refill?.reference) {
    const r = await sql`select id, manage_token_hash from bookings where reference = ${refill.reference}`;
    await sql`update bookings set status='cancelled', cancelled_by='shop' where id = ${r[0].id}`;
  }

  /* Shop policy negative: ceylon-fade forbids customer cancellation. */
  const cslot = nextWeekdaySlot(4);
  const cphone = newPhone();
  const c = await createBooking(CEYLON.slug, ceylonSvc, shiftSlot(cslot, 0), { phone: cphone, staffId: null });
  if (c?.reference) {
    const ctoken = newToken();
    await rpc("lookup_public_booking", { p_slug: CEYLON.slug, p_reference: c.reference, p_phone: cphone, p_new_token_hash: sha(ctoken) });
    const denied = await rpc("cancel_booking_by_token", { p_token_hash: sha(ctoken), p_reason: "qa" });
    record(S, "shop policy blocks online cancel", denied.body?.error?.code === "conflict" && /does not allow/i.test(denied.body.error.message), JSON.stringify(denied.body)?.slice(0, 160));
    const row = await sql`select id from bookings where reference = ${c.reference}`;
    await sql`update bookings set status='cancelled', cancelled_by='shop' where id = ${row[0].id}`;
    madeBookingIds.push(row[0].id);
  } else {
    record(S, "shop policy blocks online cancel", false, `setup failed: ${JSON.stringify(c)}`);
  }

  /* Reschedule round-trip on the refillable slot. */
  const rslot = shiftSlot(slot.iso, 300);
  const rphone = newPhone();
  const rb = await createBooking(GALLE.slug, GALLE.serviceId, rslot, { phone: rphone, staffId: GALLE.staffId });
  if (rb?.reference) {
    const rt = newToken();
    await rpc("lookup_public_booking", { p_slug: GALLE.slug, p_reference: rb.reference, p_phone: rphone, p_new_token_hash: sha(rt) });
    const moved = await rpc("reschedule_booking_by_token", { p_token_hash: sha(rt), p_starts_at: shiftSlot(rslot, 60) });
    record(S, "customer reschedule succeeds", Boolean(moved.body?.booking), JSON.stringify(moved.body)?.slice(0, 140));
    const row = await sql`select id from bookings where reference = ${rb.reference}`;
    await sql`update bookings set status='cancelled', cancelled_by='shop' where id = ${row[0].id}`;
  } else {
    record(S, "customer reschedule succeeds", false, `setup failed: ${JSON.stringify(rb)}`);
  }

  return { slotIso: slot.iso, bookingReference: made.reference };
}

/* ------------------------------------------------------------------ */
async function sectionConflict() {
  const S = "conflicts";
  const target = await ensureFreeSlot(nextWeekdaySlot(5), GALLE.serviceId, GALLE.staffId);
  if (!target.ok) return record(S, "same-slot race", false, target.detail);

  const attempts = await Promise.all(
    Array.from({ length: 6 }, (_, i) =>
      createBooking(GALLE.slug, GALLE.serviceId, target.iso, {
        staffId: GALLE.staffId,
        phone: newPhone(),
        idem: `${MARKER}:race:${i}`,
      }),
    ),
  );
  const wins = attempts.filter((b) => b?.reference);
  const loses = attempts.filter((b) => b?.error?.code === "slot_unavailable");
  record(S, "same-slot race yields exactly 1 booking", wins.length === 1 && loses.length === 5, `wins=${wins.length} slot_unavailable=${loses.length} other=${JSON.stringify(attempts.filter((b) => !b?.reference && b?.error?.code !== "slot_unavailable"))?.slice(0, 120)}`);

  const winner = wins[0];
  if (winner) {
    const row = await sql`select id, status, staff_id from bookings where reference = ${winner.reference}`;
    const confirmed = row[0]?.status === "confirmed" && row[0]?.staff_id === GALLE.staffId;
    record(S, "winner is confirmed on requested barber", confirmed, JSON.stringify(row[0]));
    await sql`update bookings set status='cancelled', cancelled_by='shop' where id = ${row[0].id}`;
  }

  /* Walk-in queue */
  const wphone = newPhone();
  const widem = `${MARKER}:walkin`;
  const wtokenHash = sha(newToken());
  const walk = await rpc("create_public_walkin", {
    p_slug: GALLE.slug,
    p_service_id: GALLE.serviceId,
    p_staff_id: GALLE.staffId,
    p_customer_name: QA_NAME,
    p_customer_phone: wphone,
    p_idempotency_key: widem,
    p_token_hash: wtokenHash,
  });
  record(S, "walk-in join creates ticket", /^W-\d+$/.test(walk.body?.booking?.queueToken ?? ""), JSON.stringify(walk.body)?.slice(0, 160));

  const wdupHash = sha(newToken());
  const wdup = await rpc("create_public_walkin", {
    p_slug: GALLE.slug,
    p_service_id: GALLE.serviceId,
    p_staff_id: GALLE.staffId,
    p_customer_name: QA_NAME,
    p_customer_phone: wphone,
    p_idempotency_key: widem,
    p_token_hash: wdupHash,
  });
  record(S, "walk-in retry reuses ticket", wdup.body?.reused === true && wdup.body?.booking?.queueToken === walk.body?.booking?.queueToken, JSON.stringify(wdup.body)?.slice(0, 160));

  const queue = await rpc("public_shop_queue", { p_slug: GALLE.slug });
  const qtext = JSON.stringify(queue.body);
  record(S, "public queue is aggregate-only", queue.status === 200 && !qtext.includes(QA_NAME) && !qtext.includes(wphone), `status=${queue.status} keys=${Object.keys(queue.body ?? {}).join(",")}`);

  const stop = await rpc("cancel_booking_by_token", { p_token_hash: wdupHash, p_reason: "qa" });
  record(S, "walk-in cannot self-cancel", stop.body?.error?.code === "conflict", JSON.stringify(stop.body)?.slice(0, 140));

  if (walk.body?.booking?.reference) {
    const row = await sql`select id from bookings where reference = ${walk.body.booking.reference}`;
    if (row[0]) madeBookingIds.push(row[0].id);
  }
}

/* ------------------------------------------------------------------ */
async function sectionEmail() {
  const S = "email";
  if (!madeBookingIds.length) return record(S, "outbox rows exist", false, "no fixtures");
  const rows = await sql`
    select kind, recipient_kind, recipient_email, status, attempts, last_error
    from email_outbox
    where booking_id = any(${madeBookingIds})
    order by created_at`;
  record(S, "booking_created queued for customer", rows.some((r) => r.kind === "booking_created" && r.recipient_kind === "customer" && r.recipient_email === QA_EMAIL), `rows=${rows.length}`);
  record(S, "booking_cancelled queued for customer", rows.some((r) => r.kind === "booking_cancelled" && r.recipient_kind === "customer"), `rows=${rows.length}`);

  /* A ceylon-fade booking also queues the barber copy from shop_members. */
  const cslot = nextWeekdaySlot(6);
  const c = await createBooking(CEYLON.slug, ceylonSvc, cslot, { email: QA_EMAIL, staffId: null });
  let barberRows = [];
  if (c?.reference) {
    const row = await sql`select id from bookings where reference = ${c.reference}`;
    madeBookingIds.push(row[0].id);
    barberRows = await sql`
      select recipient_kind, recipient_email, status, attempts, last_error, dedupe_key
      from email_outbox where booking_id = ${row[0].id} order by recipient_kind`;
    record(S, "barber copy queued", barberRows.some((r) => r.recipient_kind === "barber"), JSON.stringify(barberRows.map((r) => `${r.recipient_kind}:${r.recipient_email}:${r.status}`)));
  }

  if (!EDGE_SECRET) {
    record(S, "drain run", null, "EMAIL_DISPATCH_SECRET not in supabase/.env.local; skipped drain");
    return;
  }

  const drain = await fetch(`${URL_}/functions/v1/send-email`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "x-dispatch-secret": EDGE_SECRET, "Content-Type": "application/json" },
    body: JSON.stringify({ drain: true }),
  });
  const dbody = await drain.json().catch(() => ({}));
  record(S, "drain endpoint responds", drain.status === 200, `status=${drain.status} processed=${dbody.processed}`);

  const after = await sql`
    select kind, recipient_kind, recipient_email, status, attempts, last_error
    from email_outbox where booking_id = any(${madeBookingIds}) order by created_at`;
  for (const r of after) {
    const ok = r.status === "sent";
    record(S, `${r.kind}/${r.recipient_kind} delivery ${r.recipient_email}`, ok ? true : null, `status=${r.status} attempts=${r.attempts}${r.last_error ? ` err=${String(r.last_error).slice(0, 120)}` : ""}`);
  }
  if (!after.length) record(S, "outbox delivery statuses", false, "no rows for fixtures");
}

/* ------------------------------------------------------------------ */
async function cleanup() {
  if (KEEP) {
    console.log(`INFO keeping fixtures: ${madeBookingIds.join(",")} phones=${madePhones.join(",")}`);
    return;
  }
  if (madeBookingIds.length) {
    await sql`delete from booking_status_history where booking_id = any(${madeBookingIds})`;
    await sql`delete from email_outbox where booking_id = any(${madeBookingIds})`;
    await sql`delete from bookings where id = any(${madeBookingIds})`;
  }
  await sql`delete from email_outbox where dedupe_key like ${"%" + nonce + "%"}`;
  if (madePhones.length) {
    await sql`delete from customers where phone_e164 = any(${madePhones}) and full_name = ${QA_NAME}`;
  }
  const leftover = await sql`select count(*)::int as n from bookings where customer_name = ${QA_NAME}`;
  console.log(`INFO cleanup complete; leftover QA bookings=${leftover[0].n}`);
}

/* ------------------------------------------------------------------ */
const t0 = Date.now();
try {
  const base = await sql`select count(*)::int as n from bookings where customer_name = ${QA_NAME}`;
  console.log(`INFO run ${nonce} base QA rows=${base[0].n}`);

  ceylon = (await sql`select id, slug, timezone from shops where slug = 'ceylon-fade'`)[0];
  ceylonSvc = (await sql`select id from services where shop_id = ${ceylon.id} and is_active order by sort_order limit 1`)[0].id;

  await sectionSecurity();
  await sectionBooking();
  await sectionConflict();
  await sectionEmail();
} catch (error) {
  record("harness", "uncaught error", false, error?.stack?.split("\n")[0] ?? String(error));
} finally {
  try {
    await cleanup();
  } catch (error) {
    record("cleanup", "delete fixtures", false, String(error?.message ?? error));
  }
  await sql.end({ timeout: 5 });
}

const fails = results.filter((r) => r.ok === false).length;
const passes = results.filter((r) => r.ok === true).length;
console.log(`\n${passes} passed, ${fails} failed, ${results.length - passes - fails} informational — ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exitCode = fails ? 1 : 0;
