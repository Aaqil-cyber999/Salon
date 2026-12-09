import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:8787/api/v1';
const ALLOW_REMOTE = __ENV.ALLOW_REMOTE === '1';
const SLUG = __ENV.SHOP_SLUG || 'ceylon-fade';

if (!ALLOW_REMOTE && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(BASE)) {
  throw new Error(
    `Refusing to load-test ${BASE}. Point BASE_URL at a local/staging API, or set ALLOW_REMOTE=1 for staging only.`,
  );
}

export const options = {
  scenarios: {
    browse: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '20s', target: 5 },
        { duration: '40s', target: 10 },
        { duration: '20s', target: 0 },
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
  },
};

export default function () {
  const list = http.get(`${BASE}/public/shops`);
  check(list, { 'shops list 200': (r) => r.status === 200 });

  const detail = http.get(`${BASE}/public/shops/${SLUG}`);
  check(detail, { 'shop detail 200': (r) => r.status === 200 });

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
    check(days, { 'availability days 200': (r) => r.status === 200 });
  }

  sleep(1);
}
