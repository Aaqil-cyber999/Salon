import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';

// Two modes:
//   SCENARIO=paced (default) — stays under the API's 240 req/min public limit,
//     so latency and error thresholds measure normal browsing.
//   SCENARIO=burst — overloads the same endpoint on purpose. 429s are expected
//     backpressure; only 5xx/timeouts are failures.
const SCENARIO = __ENV.SCENARIO === 'burst' ? 'burst' : 'paced';
const BASE = __ENV.BASE_URL || 'http://127.0.0.1:8787/api/v1';
const ALLOW_REMOTE = __ENV.ALLOW_REMOTE === '1';
const SLUG = __ENV.SHOP_SLUG || 'ceylon-fade';

if (!ALLOW_REMOTE && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(BASE)) {
  throw new Error(
    `Refusing to load-test ${BASE}. Point BASE_URL at a local/staging API, or set ALLOW_REMOTE=1 for staging only.`,
  );
}

const serverErrors = new Rate('server_errors');
const rateLimited = new Counter('rate_limited');

const paced = {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 2 },
        { duration: '60s', target: 3 },
        { duration: '10s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    checks: ['rate>0.99'],
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
  },
};

const burst = {
  scenarios: {
    burst: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '10s', target: 10 },
        { duration: '20s', target: 10 },
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    checks: ['rate>0.99'],
    server_errors: ['rate<0.01'],
    rate_limited: ['count>0'],
  },
};

export const options = SCENARIO === 'burst' ? burst : paced;

function classify(response, label) {
  serverErrors.add(response.status >= 500 || response.status === 0);
  if (response.status === 429) rateLimited.add(1);
  const ok =
    response.status === 200 || (SCENARIO === 'burst' && response.status === 429);
  check(response, { [`${label} 200${SCENARIO === 'burst' ? '/429' : ''}`]: () => ok });
  return ok;
}

export default function () {
  const list = http.get(`${BASE}/public/shops`);
  classify(list, 'shops list');

  const detail = http.get(`${BASE}/public/shops/${SLUG}`);
  classify(detail, 'shop detail');

  let serviceId = null;
  try {
    const shop = detail.json('shop');
    serviceId = shop?.services?.[0]?.id ?? null;
  } catch {
    serviceId = null;
  }

  if (serviceId) {
    const month = new Date().toISOString().slice(0, 7);
    const days = http.get(
      `${BASE}/public/shops/${SLUG}/availability/days?serviceId=${serviceId}&month=${month}`,
    );
    classify(days, 'availability days');
  }

  // Paced mode must stay under 240 requests/minute; each iteration makes up
  // to three requests, so 2.5 s of think time keeps it well below the cap.
  sleep(SCENARIO === 'burst' ? 1 : 2.5);
}
