# BarberBook performance & security audit

Date: 2026-12-09
Scope: public booking flow, owner dashboard, platform admin, Hono API,
Supabase/Postgres, static GitHub Pages mode, multi-tenant security.

Method: read the actual code/config/migrations first, measured a local API
baseline (median of 7 runs per endpoint), inspected query plans with
`EXPLAIN (ANALYZE, BUFFERS)`, then optimised and re-measured with the same
harness. Numbers below are local dev measurements; production TLS/CDN numbers
still need verification on deployed infrastructure.

---

## 1. Root causes

| # | Root cause | Impact |
| --- | --- | --- |
| 1 | Supabase project is in **Tokyo (`ap-northeast-1`)** while the user/API is in Sri Lanka. Each SQL round trip costs ~300 ms. | Latency was dominated by the *number* of sequential DB stages, not query cost. |
| 2 | Availability ran up to **5 sequential stages** (service → barbers → hours → blocks/bookings → closures). | Day/month slot endpoints took ~1.6 s. |
| 3 | Stats ran **2 sequential aggregate queries**, admin shop detail ran **3**, `/me` ran **3**. | Dashboard prefetches paid repeated round trips. |
| 4 | Static (GitHub Pages) catalogue **re-fetched the whole shop** on shop page, day picker and time picker. | Three repeated two-stage fetches during one booking. |
| 5 | Static availability fetched barbers/hours in **second/third** stages after services. | Extra round trips per date/month request. |
| 6 | Home directory search hit Supabase on **every keystroke**. | Redundant network traffic while typing. |
| 7 | The server-only Supabase data adapter (`static-api.ts`, ~104 kB raw) was **statically imported** into the initial bundle even for API-mode builds. | Slower first load on Cloudflare/local builds. |

Current data volume is tiny (8 bookings, 4 staff), so PostgreSQL plans are
`Seq Scan` at ~0.02–0.05 ms execution time. **Network distance, not query
execution, is the bottleneck.**

---

## 2. What changed

### API (fewer sequential round trips)

- `apps/api/src/repos/availability.ts`
  - `loadBarbers` now joins each barber's weekly hours in **one query**.
  - New `loadWindow` runs service, barbers, shop hours, closures, time blocks
    and busy bookings in **one parallel batch**.
  - `getDaySlots`, `getMonthAvailability` and `assertStartAvailable` all use
    the same batch and shared `toDayData`/slot-generation logic.
  - Business rules, buffers, closures, curation and `excludeBookingId`
    (reschedule) are unchanged.
- `apps/api/src/repos/stats.ts`
  - One aggregate query with `count(*) filter (...)` plus revenue sum.
- `apps/api/src/repos/admin.ts`
  - Admin stats: 3 independent queries in parallel.
  - Admin shop detail: owners, booking counts and staff counts in parallel.
- `apps/api/src/routes/user.ts`
  - `/me`: profile upsert, memberships and admin flag in parallel.
- `apps/api/src/routes/public.ts`
  - 15 s per-isolate cache for **public shop metadata only** (`shop` +
    `settings`). Availability/bookings still read fresh.
  - Booking creation explicitly bypasses the cache (`fresh: true`), so a
    suspended shop cannot accept a booking from a stale row.

### Web (fewer fetches, smaller initial load)

- `apps/web/src/lib/public-api.ts`
  - Promise-level 15 s cache for the static-mode shop payload; the shop page,
    day picker and time picker now share one fetch.
  - One-batch availability window (services, staff links, active staff, all
    working hours, closures, time blocks, busy ranges).
  - 30 s shared cache for the directory, filtered in memory per search.
- `apps/web/src/lib/api.ts`
  - `static-api` is now loaded with `await import()` only in static mode.
  - Initial JS: **579.4 kB → 475.2 kB** raw, **161.6 kB → 137.7 kB** gzip
    (−104 kB raw / −24 kB gzip, −18%).
- `apps/web/src/lib/supabase.ts`, `me.ts`, `public-api.ts`
  - `staticSupabaseMode` moved to `supabase.ts` so `/me` no longer pulls the
    public catalogue module into the main bundle.
- GitHub Pages build verified to emit `public-api` (11.5 kB) and `static-api`
  (23.9 kB) as separate on-demand chunks.

### Preserved

- Hono + Drizzle transaction path for booking writes.
- Per-barber exclusion constraint (`23P01` → `409 slot_unavailable`).
- RLS deny-by-default, server-side role/authz checks, no secrets in the bundle.
- Homepage booking-only layout, 45-minute slot cadence, barber photos,
  mobile marquee, split pages.

---

## 3. Before / after (local API, median of 7)

| Endpoint | Before | After | Change |
| --- | ---: | ---: | ---: |
| `GET /public/shops` | 316 ms | 319–327 ms | unchanged (one query) |
| `GET /public/shops/:slug` | 689 ms | **323 ms** | −53% |
| `.../availability/days?month=2026-12` | 1,626 ms | **340 ms** | −79% |
| `.../availability/days?month=2027-01` | 1,637 ms | **345 ms** | −79% |
| `.../availability?date=2026-12-10` | 1,640 ms | **331 ms** | −80% |

The remaining ~330 ms floor is one physical round trip to Tokyo plus CPU.
Bundle numbers are in §2.

`EXPLAIN ANALYZE` (availability bookings/time blocks, closures, barber/service
join, staff hours, stats, customers, bookings list) showed all hot queries
served by existing indexes or a trivial sequential scan on 8 rows; planning
and execution were <1 ms. No new index was added because it would add write
cost without measurable read benefit at this size.

Existing indexes already cover the hot paths:

- `bookings (shop_id, starts_at)`, `(shop_id, staff_id, starts_at)`,
  `(shop_id, status, starts_at)`, `(shop_id, customer_id)`
- `time_blocks (shop_id, staff_id, starts_at)`
- `shop_closures (shop_id, starts_on, ends_on)`
- `working_hours (shop_id, staff_id, weekday)`
- `staff_services` PK `(staff_id, service_id)` + shop/service indexes
- `shops.slug` unique, `shops.status`, `customers (shop_id, phone_e164)` unique

---

## 4. Security review

Verified in code and against the running API:

- **Double booking:** two concurrent creates for the same barber/slot returned
  **201 + 409** (`slot_unavailable`); DB exclusion constraint remains the
  authority. Cleanup cancellation returned 200.
- **Multi-tenant:** every shop API route still requires a verified token and
  an active `shop_members` row (`loadShopMembership`); staff scope and owner
  checks unchanged.
- **RLS:** deny-by-default in `0001_hardening.sql`; public read policies only
  expose non-pending shops and catalogue rows; booking writes go through
  `SECURITY DEFINER` functions that pin `search_path = public, pg_temp`.
  Internal helpers (`booking_view_json`, `slot_check`, guards) are revoked from
  `anon`/`authenticated`; only the required public RPCs are executable.
- **Cache safety:** only public catalogue GETs use the 15 s metadata cache;
  booking creation reads the shop row fresh, so suspension revocation is not
  delayed by the cache.
- **Secrets:** no service-role key or DB URL in the web bundle; only the
  publishable/anon key is shipped, and RLS still applies.

Residual risks (unchanged from the prior QA report):

- Static GitHub Pages mode bypasses the Hono rate limiter and Turnstile; a
  scripted client can call the public booking/signup RPCs directly. Enable
  Supabase Auth rate limits and a Cloudflare rate-limit/WAF rule before
  wider launch.
- A live two-shop UI isolation test still needs real Supabase owner accounts
  (`node scripts/create-test-account.mjs` exists for this).

---

## 5. Remaining bottlenecks & recommendations

1. **Move the Supabase project closer (highest impact).** Tokyo → Singapore
   (`ap-southeast-1`) should cut RTT from ~300 ms to ~60–90 ms and take the
   API floor from ~330 ms to ~100–150 ms. Requires a new project/restore and
   updated `DATABASE_URL`/`SUPABASE_URL`/anon key.
2. **Collapse the public shop payload into one query** (shop + settings +
   services + staff + links + hours) with JSON aggregation. Would remove the
   last extra stage on a cold `/shops/:slug` request.
3. **Re-check indexes at scale.** Re-run `EXPLAIN ANALYZE` after ~50k bookings
   and add a partial index such as
   `bookings (shop_id, occupies_until) WHERE status IN ('pending','confirmed','arrived','in_progress')`
   only if a plan shows a slow scan.
4. **Trim the initial bundle further.** Split vendor chunks (React, router,
   query, Supabase auth) for deploy-to-deploy caching, or defer the Supabase
   auth SDK on public routes. No dependency was added.
5. **Dashboard prefetch**: up to 9 queries fire on mount, each also paying a
   membership lookup. Consider `requestIdleCallback` or prefetching only the
   visible tab if dashboards feel heavy on slow links.
6. **Edge caching**: public directory/shop payloads could use Cloudflare Cache
   API with a 15–30 s TTL; availability must stay uncached.
7. **Measure on production**: Lighthouse/Playwright/k6 are not installed here,
   so Core Web Vitals and load-test numbers were not measured locally.

---

## 6. Verification

- `npm run typecheck` — pass.
- `npm test` — 42 tests pass (availability cadence/concurrency/validation/auth).
- `npm run build -w apps/web` — pass in default and
  `VITE_PUBLIC_DATA_MODE=supabase` modes.
- HTTP smoke — home 200, `/shop/ceylon-fade` 200, shop API 200, 13 slots on
  2026-12-10 starting 08:00 (+05:30), 20 bookable days in 2026-12.
- Concurrency smoke — second same-slot booking blocked with 409 and cleaned up.

## 7. Manual Supabase / hosting actions

1. Migrate the Supabase project to the closest region (Singapore recommended)
   and update the four env values; re-run `node scripts/migrate.mjs`.
2. Apply the static-mode RPCs/policies once if this environment is new:
   `node scripts/apply-public-static-sql.mjs`.
3. Run `ANALYZE` after any bulk seed/import; keep autovacuum on.
4. Enable Supabase Auth rate limits and add a Cloudflare rate-limit rule for
   `/api/v1/public/*` (especially static-mode deployments that bypass Hono).
5. Confirm the Cloudflare build leaves `VITE_PUBLIC_DATA_MODE` unset (API
   mode); the GitHub Pages workflow must keep it set to `supabase`.
6. Run PageSpeed Insights / WebPageTest against the deployed URL to confirm
   real-user LCP/INP and TTFB.
