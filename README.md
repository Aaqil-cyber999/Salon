# bookbarber.lk

Multi-tenant online booking for Sri Lankan barbershops. One deployment serves every shop: each barbershop gets a public booking page, owners get a phone-first dashboard, barbers get a scoped view of their own chair, and platform admins can manage every tenant.

Customers never install an app and never pay online. They pick a service, barber and time; the shop collects payment at the counter.

## What is in the box

- **Public booking** — `/shop/:slug` three-step flow (service → barber/time → details), live availability, Turnstile on public writes, manage links at `/b/:token`, and lookup at `/find-booking`.
- **Availability engine** — working hours, closures, time blocks, buffers, notice windows, service durations and per-barber capacity, computed in `Asia/Colombo`.
- **Dashboard** — today's queue, upcoming list, walk-ins, services, barbers, customers, stats, working hours, holidays/time off, shop profile, booking rules, share/QR, account security.
- **Roles** — owner and staff. Staff only see their own schedule and can move bookings through the lifecycle.
- **Platform admin** — `/admin`: every shop, create shop on behalf of an owner, suspend/reactivate, platform stats.
- **PWA** — installable dashboard, offline app shell, service-worker update.

## Stack

| Layer | Choice |
| --- | --- |
| Web | React 18, Vite, TypeScript (strict), Tailwind CSS, TanStack Query, react-hook-form + zod, Supabase Auth |
| API | Hono on Cloudflare Pages Functions, zod validation |
| Database | Supabase Postgres 17, Drizzle ORM (`postgres.js`), SQL migrations |
| Shared | `@barberbook/shared` — constants, phone/money/time helpers, zod schemas, status transitions, API types |
| Tests | Vitest (availability engine) |

```
apps/
  api/        Hono routes, repos, services, domain availability engine
  web/        React PWA
packages/
  db/         Drizzle schema, migrations, seed, attach-owner script
  shared/     Framework-free domain code shared by API and web
functions/
  api/[[route]].ts   Cloudflare Pages Function entry point
scripts/
  migrate.mjs        migration runner (uses the session pooler)
```

## Quick start

Requirements: Node 20+, npm 10+, a Supabase project.

```bash
npm install
cp .env.example .env      # then fill in the values
node scripts/migrate.mjs  # apply SQL migrations
npm run db:seed           # optional demo shop: Ceylon Fade Studio
npm run dev               # API on :8787, web on :5173
```

Open <http://localhost:5173>. The demo shop is at `/shop/ceylon-fade`.

### Environment

| Variable | Used by | Notes |
| --- | --- | --- |
| `DATABASE_URL` | API, scripts | Session pooler URL (port 5432). URL-encode the password. |
| `SUPABASE_URL` | API | Project URL. |
| `SUPABASE_JWT_SECRET` | API | Optional; only for legacy HS256 projects. Asymmetric projects use JWKS. |
| `VITE_SUPABASE_URL` | web | Same project URL, embedded at build time. |
| `VITE_SUPABASE_ANON_KEY` | web | Publishable/anon key. Safe to expose; RLS still applies to Direct API access. |
| `VITE_API_BASE` | web | Optional. Defaults to `/api/v1`. |
| `APP_URL` | API | Public web origin, used for links. |
| `SELF_SIGNUP_ENABLED` | API | `true` lets a signed-in user create their own shop. |
| `TURNSTILE_SECRET_KEY` | API | Empty disables Turnstile locally; production fails closed. |
| `VITE_TURNSTILE_SITE_KEY` | web | Public Turnstile site key. |

Never commit `.env` or real credentials. Only `.env.example` is tracked.

### Supabase auth setup

1. **Authentication → URL Configuration**: set the Site URL to your web origin and add redirect URLs:
   - `http://localhost:5173/**`
   - `https://your-domain/**`
2. Password recovery links redirect to `/reset-password`, where the user sets a new password with the recovery session.
3. Sign up once with the email that should own a shop. This creates the `profiles` row.

### Owner and admin access

Seeded demo:

```bash
npm run db:attach-owner -- you@example.com ceylon-fade
```

This promotes the placeholder owner membership to your real Supabase user and attaches the barber record to it.

For self-service onboarding, set `SELF_SIGNUP_ENABLED=true` and visit `/onboarding` after signing up.

Grant platform admin access to an existing account (`/admin` is platform-only;
shop owners manage their shop under `/dashboard`):

```bash
npm run db:grant-admin -- you@example.com
```

The account must have signed in once so its `profiles` row exists. The script is
idempotent. Admins are checked against `platform_admins` on every `/admin` API
request, so revoking a row takes effect immediately.

## Database and safety invariants

- Every tenant-owned table carries `shop_id`; membership is checked on every private request.
- RLS is enabled with **deny-by-default** policies. The browser uses Supabase only for auth and never queries tables directly; all data goes through the API.
- A per-barber exclusion constraint (GiST over `tstzrange`, `btree_gist`) makes overlapping active bookings impossible at the database level, even under concurrent requests. The API maps `23P01` to `409 slot_unavailable`.
- Money is stored as integer LKR cents. Phones are normalised to `+947XXXXXXXX`.
- Calendar logic uses `Asia/Colombo` (UTC+05:30, no DST).
- Public manage tokens are returned once on creation/lookup, stored hashed, and expire 30 days after the appointment.
- The API owns authorisation. The database connection uses a trusted Postgres role rather than the browser anon role, so the API must remain the only write path.

Apply migrations with the included runner; `drizzle-kit migrate` can exit silently in this setup:

```bash
node scripts/migrate.mjs
```

Useful scripts:

```bash
npm run db:seed             # idempotent demo data
npm run db:attach-owner -- <email> [slug]
npm run db:studio           # Drizzle Studio
```

## Commands

```bash
npm run dev                 # API + web together
npm run dev:api             # API only (:8787)
npm run dev:web             # web only (:5173, proxies /api)
npm run typecheck           # all workspaces
npm test                    # availability engine tests
npm run build               # production web build (typecheck + PWA)
```

### API surface

All routes are under `/api/v1`:

- `/public/*` — shop page, services/staff, availability, create booking, lookup/manage.
- `/me`, `POST /shops` — signed-in profile and optional self-service shop creation.
- `/shops/:shopId/*` — profile, settings, services, staff, working hours, closures, time blocks, bookings, today, walk-ins, status, reschedule, customers, stats.
- `/admin/*` — platform-admin shops, create shop, suspend/reactivate, stats.

Errors are JSON `{ "error": { "code", "message", "details?" } }`.

## Deploy to Cloudflare Pages

The repository is already shaped for Cloudflare Pages: static build in `apps/web/dist` and Functions in `functions/`.

1. Create a Pages project.
2. Build command: `npm run build`. Build output: `apps/web/dist`.
3. Add environment variables in the Pages project (Production and Preview):
   - `DATABASE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_JWT_SECRET` (only if needed)
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `APP_URL`
   - `SELF_SIGNUP_ENABLED`
   - `TURNSTILE_SECRET_KEY`
   - `VITE_TURNSTILE_SITE_KEY`
4. Enable compatibility flag `nodejs_compat` (the Postgres driver uses Cloudflare TCP sockets).
5. Deploy:

```bash
npm run deploy
# or
npx wrangler pages deploy apps/web/dist --project-name <your-pages-project>
```

`wrangler.toml` sets the output directory and compatibility options. Because the API runs in Functions, `_routes.json` is not required; `/api/*` is handled by `functions/api/[[route]].ts`.

For production Postgres, consider a Cloudflare Hyperdrive binding. `apps/api/src/env.ts` already prefers `env.HYPERDRIVE.connectionString` when present.

## Deploy the frontend to GitHub Pages

GitHub Pages is static hosting only — it can serve the React frontend, but not the Hono API. The API must run somewhere public (Cloudflare Pages above) and the frontend is built to call it via `VITE_API_BASE`.

1. In the API deployment, set `APP_URL` to the Pages origin so CORS allows it. Multiple origins are comma-separated, e.g. `https://barberbook.pages.dev,https://aaqil-cyber999.github.io`.
2. In the GitHub repo, add **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_API_BASE` — e.g. `https://<project>.pages.dev/api/v1`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY` (public publishable key; never the `service_role` key)
3. In **Settings → Pages**, set **Source: GitHub Actions**.
4. In Supabase **Authentication → URL Configuration**, add `https://aaqil-cyber999.github.io/Salon/` to the redirect allow list.
5. Push to `main` (or run the workflow manually). `.github/workflows/deploy-pages.yml` builds with `VITE_BASE=/Salon/`, writes `404.html` + `.nojekyll`, and deploys to `https://aaqil-cyber999.github.io/Salon/`.

Notes:
- Project Pages URLs include the repo name (`/Salon/`). If you rename the repo, update `VITE_BASE` in the workflow.
- The build sets the router `basename` from `BASE_URL`, and the PWA manifest uses relative `start_url`/`scope`, so the same code works at `/` (Cloudflare) and under `/Salon/` (GitHub Pages).
- The workflow builds with `VITE_PUBLIC_DATA_MODE=supabase`. In that mode the public pages (directory, shop page, availability, booking, manage link, find booking) read Supabase directly through RLS-limited SELECT policies and write through `SECURITY DEFINER` functions — no API server required. Apply them once with `node scripts/apply-public-static-sql.mjs`.
- Static mode limits: Cloudflare Turnstile is skipped (no server to verify it), shop-owner and admin dashboards still need the Hono API, and the publishable key is embedded in the bundle (RLS still applies).
- Extra demo shops for the directory: `node scripts/seed-demo-shops.mjs`.

## Known limitations

- No online payments; appointment fees are recorded, not charged.
- v1 rate limiting is in-memory per isolate; use Cloudflare WAF/rate-limiting rules for hard guarantees.
- Statistics are operational counters, not accounting records.
- SMS/email reminders are not included.
