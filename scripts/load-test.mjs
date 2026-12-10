/**
 * Mixed-workload load test for the public API.
 *
 * Usage:
 *   node scripts/load-test.mjs [baseUrl] [concurrency] [waves]
 *
 * Defaults: http://127.0.0.1:8799/api/v1, 1000 concurrent requests, 3 waves.
 * Run only against a disposable local API + database, never the hosted one.
 */

const baseUrl = (process.argv[2] ?? "http://127.0.0.1:8799/api/v1").replace(/\/$/, "");
const concurrency = Number(process.argv[3] ?? 1000);
const waves = Number(process.argv[4] ?? 3);

if (!Number.isFinite(concurrency) || concurrency < 1 || !Number.isFinite(waves) || waves < 1) {
  console.error("Invalid arguments.");
  process.exit(1);
}

const today = new Date();
const dateString = (offsetDays = 1) => {
  const d = new Date(today);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};
const monthString = (offsetMonths = 0) => {
  const d = new Date(today.getFullYear(), today.getMonth() + offsetMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];
const uuid = () => crypto.randomUUID();
const phone = () => `07712${String(Math.floor(Math.random() * 100000)).padStart(5, "0")}`;

/* Each simulated customer presents a distinct address, like real visitors
 * behind Cloudflare (the API buckets its rate limit per client IP). */
const clientAddress = () =>
  `10.${Math.floor(Math.random() * 254)}.${Math.floor(Math.random() * 254)}.${Math.floor(Math.random() * 254)}`;

async function call(path, init = {}) {
  const started = performance.now();
  let status = 0;
  let body = null;
  let errorCode = null;
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { "x-forwarded-for": clientAddress(), ...(init.headers ?? {}) },
    });
    status = response.status;
    const text = await response.text();
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    errorCode = body?.error?.code ?? body?.error ?? null;
  } catch (error) {
    errorCode = error instanceof Error ? `network: ${error.message}` : "network";
  }
  return { ms: performance.now() - started, status, body, errorCode };
}

/* Shop catalogue is fetched once so every job works with real services,
 * barbers and slugs instead of made-up identifiers. */
async function loadCatalogue() {
  const shops = [];
  for (const slug of ["ceylon-fade", "galle-road-cuts", "kandy-hill-barbers", "negombo-fade-room"]) {
    const result = await call(`/public/shops/${slug}`);
    if (result.status !== 200 || !result.body?.shop) continue;
    const shop = result.body.shop;
    shops.push({
      slug,
      services: shop.services.map((s) => ({ id: s.id, staffIds: s.staffIds ?? [] })),
      staff: shop.staff.map((s) => s.id),
    });
  }
  if (shops.length === 0) {
    throw new Error(`No shops reachable at ${baseUrl}. Is the API running?`);
  }
  return shops;
}

const jobs = {
  async listShops() {
    return call("/public/shops");
  },

  async viewShop(catalogue) {
    return call(`/public/shops/${pick(catalogue).slug}`);
  },

  async viewQueue(catalogue) {
    return call(`/public/shops/${pick(catalogue).slug}/queue`);
  },

  async checkAvailability(catalogue) {
    const shop = pick(catalogue);
    const service = pick(shop.services);
    const staff = Math.random() < 0.5 || shop.staff.length === 0 ? "" : `&staffId=${pick(shop.staff)}`;
    return call(
      `/public/shops/${shop.slug}/availability?serviceId=${service.id}&date=${dateString(1 + Math.floor(Math.random() * 13))}${staff}`,
    );
  },

  async checkDays(catalogue) {
    const shop = pick(catalogue);
    const service = pick(shop.services);
    return call(
      `/public/shops/${shop.slug}/availability/days?serviceId=${service.id}&month=${monthString()}`,
    );
  },

  /* Write: a queue ticket, then its status read - two round trips per job. */
  async joinWalkIn(catalogue) {
    const shop = pick(catalogue);
    const staff = shop.staff.length && Math.random() < 0.5 ? pick(shop.staff) : null;
    const join = await call(`/public/shops/${shop.slug}/walk-in`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Load Test",
        customerPhone: phone(),
        staffId: staff,
        idempotencyKey: uuid(),
      }),
    });
    if (join.status !== 201 || !join.body?.statusToken) return join;
    const status = await call(`/public/walk-in/${join.body.statusToken}`);
    return { ...status, ms: join.ms + status.ms, status: status.status };
  },

  /* Write: book the first free slot for a random shop/service/date, then
   * cancel it so the database stays lean. Under contention most of these
   * legitimately lose the slot race; those count as expected outcomes. */
  async bookAndCancel(catalogue) {
    const shop = pick(catalogue);
    const service = pick(shop.services);
    const day = dateString(1 + Math.floor(Math.random() * 13));
    const slots = await call(
      `/public/shops/${shop.slug}/availability?serviceId=${service.id}&date=${day}`,
    );
    if (slots.status !== 200 || !slots.body?.slots?.length) {
      return { ...slots, ms: slots.ms, status: slots.status, errorCode: "no_slots" };
    }
    const startsAt = pick(slots.body.slots).startsAt ?? pick(slots.body.slots);
    const booking = await call(`/public/shops/${shop.slug}/bookings`, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": uuid() },
      body: JSON.stringify({
        serviceId: service.id,
        staffId: null,
        startsAt: typeof startsAt === "string" ? startsAt : new Date(startsAt).toISOString(),
        customerName: "Load Test",
        customerPhone: phone(),
      }),
    });
    if (booking.status !== 201 || !booking.body?.manageToken) {
      return { ...booking, ms: slots.ms + booking.ms };
    }
    const cancel = await call(`/public/bookings/${booking.body.manageToken}/cancel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "Load test cleanup" }),
    });
    return { ...cancel, ms: slots.ms + booking.ms + cancel.ms };
  },
};

const weights = [
  ["listShops", 3],
  ["viewShop", 10],
  ["viewQueue", 15],
  ["checkAvailability", 20],
  ["checkDays", 10],
  ["joinWalkIn", 20],
  ["bookAndCancel", 22],
];
const weightTotal = weights.reduce((sum, [, w]) => sum + w, 0);

function pickJob() {
  let roll = Math.random() * weightTotal;
  for (const [name, weight] of weights) {
    roll -= weight;
    if (roll <= 0) return name;
  }
  return weights[weights.length - 1][0];
}

const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];

async function runWave(catalogue, index) {
  const results = [];
  let next = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (next < concurrency) {
      next += 1;
      const name = pickJob();
      try {
        const result = await jobs[name](catalogue);
        results.push({ job: name, ...result });
      } catch (error) {
        results.push({ job: name, ms: 0, status: 0, errorCode: `threw: ${error}` });
      }
    }
  });
  const started = performance.now();
  await Promise.all(workers);
  const elapsed = performance.now() - started;

  const latencies = results.map((r) => r.ms).sort((a, b) => a - b);
  const serverErrors = results.filter((r) => r.status >= 500 || r.status === 0);
  const byJob = {};
  for (const result of results) {
    const bucket = (byJob[result.job] ??= { count: 0, ok: 0, client: 0, server: 0, timeouts: 0 });
    bucket.count += 1;
    if (result.status >= 200 && result.status < 300) bucket.ok += 1;
    else if (result.status >= 500 || result.status === 0) bucket.server += 1;
    else bucket.client += 1;
  }
  const statusCounts = {};
  const errorDetail = {};
  for (const r of results) {
    const statusKey = String(r.status);
    statusCounts[statusKey] = (statusCounts[statusKey] ?? 0) + 1;
    if (r.status < 200 || r.status >= 300) {
      const key = `${r.status} ${r.errorCode ?? ""}`.trim();
      errorDetail[key] = (errorDetail[key] ?? 0) + 1;
    }
  }

  return {
    wave: index,
    requests: results.length,
    seconds: Number((elapsed / 1000).toFixed(2)),
    rps: Math.round((results.length / elapsed) * 1000),
    p50: Math.round(percentile(latencies, 50)),
    p90: Math.round(percentile(latencies, 90)),
    p95: Math.round(percentile(latencies, 95)),
    p99: Math.round(percentile(latencies, 99)),
    max: Math.round(latencies[latencies.length - 1] ?? 0),
    ok: results.filter((r) => r.status >= 200 && r.status < 300).length,
    clientErrors: results.filter((r) => r.status >= 400 && r.status < 500).length,
    serverErrors: serverErrors.length,
    statusCounts,
    errorDetail,
    byJob,
  };
}

const catalogue = await loadCatalogue();
console.log(`Target ${baseUrl} | shops ${catalogue.length} | concurrency ${concurrency} | waves ${waves}`);

/* Small warm-up so connection setup is not part of wave one. */
await Promise.all(Array.from({ length: 20 }, () => jobs.viewShop(catalogue)));

const reports = [];
for (let wave = 1; wave <= waves; wave += 1) {
  const report = await runWave(catalogue, wave);
  reports.push(report);
  console.log(JSON.stringify(report));
}
