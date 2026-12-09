/**
 * Re-checks the hot public/dashboard query plans against the live database.
 *
 * It is read-only apart from `ANALYZE` (statistics refresh):
 *   node scripts/explain-availability.mjs
 *
 * Use it after a bulk import, or once bookings reach ~50k, to decide whether
 * the optional partial index from docs/performance-audit-report.md is needed.
 * Exits non-zero if a query is slow or a large table falls back to a seq scan.
 */
import "dotenv/config";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");

const sql = postgres(url, { prepare: false, max: 1, onnotice: () => undefined });

const SLOW_MS = Number(process.env.EXPLAIN_SLOW_MS ?? 100);
const LARGE_ROWS = Number(process.env.EXPLAIN_LARGE_ROWS ?? 10_000);
const slug = process.env.SHOP_SLUG ?? "ceylon-fade";

const uuid = (value) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error(`Refusing to inline a non-UUID value: ${value}`);
  }
  return value;
};
const iso = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`);
  return date.toISOString();
};
const q = (value) => `'${String(value).replaceAll("'", "''")}'`;

const [shop] = await sql`
  select id, slug, timezone from public.shops
  where slug = ${slug} or status = 'active'
  order by (slug = ${slug}) desc, created_at
  limit 1`;
if (!shop) throw new Error("No shop found to explain against");

const [service] = await sql`
  select id, name from public.services
  where shop_id = ${shop.id} and is_active
  order by created_at limit 1`;
if (!service) throw new Error(`No active service on shop ${shop.slug}`);

const shopId = uuid(shop.id);
const serviceId = uuid(service.id);

// A 31-day booking window starting at the local start of today.
const [bounds] = await sql`
  select (date_trunc('day', now() at time zone ${shop.timezone}) at time zone ${shop.timezone}) as from_instant,
         (date_trunc('day', now() at time zone ${shop.timezone}) at time zone ${shop.timezone}) + interval '31 days' as to_instant,
         to_char((now() at time zone ${shop.timezone})::date, 'YYYY-MM-DD') as from_date,
         to_char((now() at time zone ${shop.timezone})::date + 31, 'YYYY-MM-DD') as to_date`;
const fromInstant = iso(bounds.from_instant);
const toInstant = iso(bounds.to_instant);
const fromDate = String(bounds.from_date);
const toDate = String(bounds.to_date);

const queries = [
  {
    name: "availability · busy bookings",
    sql: `select staff_id, starts_at, ends_at, occupies_until
          from public.bookings
          where shop_id = ${q(shopId)}
            and status in ('pending','confirmed','arrived','in_progress')
            and starts_at < ${q(toInstant)}
            and occupies_until > ${q(fromInstant)}`,
  },
  {
    name: "availability · time blocks",
    sql: `select staff_id, starts_at, ends_at
          from public.time_blocks
          where shop_id = ${q(shopId)}
            and starts_at < ${q(toInstant)}
            and ends_at > ${q(fromInstant)}`,
  },
  {
    name: "availability · closures",
    sql: `select staff_id, starts_on, ends_on
          from public.shop_closures
          where shop_id = ${q(shopId)}
            and starts_on < ${q(toDate)}
            and ends_on >= ${q(fromDate)}`,
  },
  {
    name: "availability · barbers + service + hours",
    sql: `select st.id, st.sort_order, st.display_name,
                 wh.weekday, wh.start_minute, wh.end_minute
          from public.staff st
          join public.staff_services ss
            on ss.shop_id = st.shop_id and ss.staff_id = st.id
          left join public.working_hours wh
            on wh.shop_id = st.shop_id and wh.staff_id = st.id
          where st.shop_id = ${q(shopId)}
            and st.is_active
            and ss.service_id = ${q(serviceId)}`,
  },
  {
    name: "public · shop directory",
    sql: `select s.id, s.slug, s.name, s.city, ss2.appointment_fee_cents
          from public.shops s
          left join public.shop_settings ss2 on ss2.shop_id = s.id
          where s.status = 'active'
          order by s.name`,
  },
  {
    name: "dashboard · shop stats (31d)",
    sql: `select count(*)::int as total,
                 count(*) filter (where status = 'pending')::int as pending,
                 count(*) filter (where status = 'completed')::int as completed,
                 coalesce(sum(case when status in
                   ('pending','confirmed','arrived','in_progress','completed')
                   then total_cents else 0 end), 0)::int as revenue
          from public.bookings
          where shop_id = ${q(shopId)}
            and starts_at >= ${q(fromInstant)}
            and starts_at < ${q(toInstant)}`,
  },
  {
    name: "dashboard · bookings list",
    sql: `select id, reference, status, starts_at
          from public.bookings
          where shop_id = ${q(shopId)}
          order by starts_at desc
          limit 50`,
  },
  {
    name: "dashboard · customer lookup",
    sql: `select id, full_name, phone_e164, last_booking_at
          from public.customers
          where shop_id = ${q(shopId)}
          order by last_booking_at desc nulls last
          limit 50`,
  },
  {
    name: "admin · today's bookings",
    sql: `select count(*)::int
          from public.bookings
          where starts_at >= ${q(fromInstant)}
            and starts_at < ${q(iso(new Date(new Date(fromInstant).getTime() + 86_400_000)))}`,
  },
  {
    name: "admin · shops by status",
    sql: `select status, count(*)::int from public.shops group by status`,
  },
];

const hotTables = [
  "bookings",
  "time_blocks",
  "shop_closures",
  "working_hours",
  "staff",
  "staff_services",
  "shops",
  "services",
  "customers",
  "shop_settings",
];

console.log(`Shop: ${shop.slug} (${shopId}) · service: ${service.name}`);
console.log(`Window: ${fromDate} .. ${toDate} (${fromInstant} → ${toInstant})`);
console.log(`Refreshing statistics (ANALYZE) on ${hotTables.length} tables…`);
for (const table of hotTables) {
  await sql.unsafe(`analyze public.${table}`);
}

const rowCounts = await sql`
  select relname as table, n_live_tup::int as rows
  from pg_stat_user_tables
  where schemaname = 'public' and relname = any(${hotTables})
  order by n_live_tup desc`;
console.log(
  "Rows: " + rowCounts.map((r) => `${r.table}=${r.rows}`).join(", "),
);

const flatten = (node, out = []) => {
  out.push(node);
  for (const child of node.Plans ?? []) flatten(child, out);
  return out;
};

let failures = 0;
for (const query of queries) {
  const planRows = await sql.unsafe(
    `explain (analyze, buffers, format json) ${query.sql}`,
  );
  const result = planRows[0]["QUERY PLAN"][0];
  const plan = result.Plan;
  const execution = Number(result["Execution Time"]);
  const planning = Number(result["Planning Time"]);
  const nodes = flatten(plan);
  const scans = nodes.filter((n) => n["Node Type"]?.includes("Scan"));
  const seq = scans.filter((n) => n["Node Type"] === "Seq Scan");
  const indexes = [...new Set(scans.map((n) => n["Index Name"]).filter(Boolean))];
  const seqOnLarge = seq.filter((n) => {
    const rel = n["Relation Name"];
    const rows = rowCounts.find((r) => r.table === rel)?.rows ?? 0;
    return rows >= LARGE_ROWS;
  });
  const slow = execution > SLOW_MS;
  if (slow || seqOnLarge.length) failures += 1;

  const status = slow || seqOnLarge.length ? "REVIEW" : "OK";
  console.log(
    `\n[${status}] ${query.name}\n` +
      `  exec ${execution.toFixed(3)} ms · plan ${planning.toFixed(3)} ms · rows ${plan["Actual Rows"] ?? "?"}\n` +
      `  scans: ${scans.map((n) => n["Node Type"]).join(", ") || "none"}\n` +
      `  indexes: ${indexes.join(", ") || "—"}`,
  );
  if (seqOnLarge.length) {
    console.log(
      `  large seq scans: ${seqOnLarge
        .map((n) => `${n["Relation Name"]} (${n["Actual Rows"]} rows)`)
        .join(", ")}`,
    );
  }
}

const indexes = await sql`
  select tablename as table, indexname as index, indexdef as definition
  from pg_indexes
  where schemaname = 'public' and tablename = any(${hotTables})
  order by tablename, indexname`;
console.log("\nExisting indexes on hot tables:");
for (const index of indexes) console.log(`  ${index.table}: ${index.index}`);

const bookingRows = rowCounts.find((r) => r.table === "bookings")?.rows ?? 0;
console.log(
  `\nOptional partial index (only if the plans above ever show a large scan):\n` +
    `  create index concurrently if not exists bookings_active_window_idx\n` +
    `    on public.bookings (shop_id, occupies_until)\n` +
    `    where status in ('pending','confirmed','arrived','in_progress');\n` +
    `Bookings now: ${bookingRows} rows (recommend re-checking around 50k).`,
);

if (failures > 0) {
  console.error(
    `\n${failures} quer${failures === 1 ? "y needs" : "ies need"} review ` +
      `(slow > ${SLOW_MS} ms or seq scan on a table >= ${LARGE_ROWS} rows).`,
  );
} else {
  console.log(`\nAll plans within ${SLOW_MS} ms with no large seq scans.`);
}

await sql.end({ timeout: 5 });
process.exitCode = failures > 0 ? 1 : 0;
