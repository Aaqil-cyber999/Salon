# BarberBook — Testing & Quality Assurance Audit

Date: 2026-12-09
Scope: `A:\Salon` monorepo (web app, Hono API, shared packages, Supabase static mode, GitHub Pages deployment)
Environment tested: local dev server (`http://localhost:5175`) in static Supabase mode against the project's dev Supabase database, plus direct SQL/PostgREST probes.
Safety: no production deploy, no production build, no destructive tests, no real customer data used. Database probes ran inside transactions that were rolled back.

## 1. Summary

| Area | Result |
| --- | --- |
| Automated tests | **42 passed** (`npm test`), 4 test files |
| Type checking | **Passed** (`npm run typecheck`, all workspaces) |
| Security fixes shipped | 3 (see findings F1–F3), applied to the dev database and verified |
| Confirmed open risks | 2 accepted limitations (F4–F5) |
| Manual UI smoke checks | Passed (home, shop page, dashboard Today, console clean) |
| Load / E2E / cross-browser | Not tested (tooling not installed; scripts provided) |

## 2. Automated tests added

The API workspace already used Vitest (`apps/api`), so no second framework was introduced.

| File | Tests | What it covers |
| --- | --- | --- |
| `apps/api/src/domain/availability.test.ts` (existing) | 19 | Slot generation, lunch breaks, buffers, notice window, advance window, leave, closures, UTC boundary, range helpers |
| `apps/api/src/middleware.test.ts` (extended) | 7 | Platform-admin gate, owner-only gate, staff scope gate, staff id scoping |
| `apps/api/src/validation.test.ts` (new) | 13 | Sri Lankan phone normalisation, booking/reschedule/cancel/lookup schema validation, unknown-field rejection (mass-assignment guard), token length |
| `apps/api/src/rate-limit.test.ts` (new) | 3 | Allow-up-to-limit, per-key isolation, window reset |

Result: `Test Files 4 passed (4) · Tests 42 passed (42)`.

Load test (optional, read-only): `tests/load/public-browse.js` (k6). It refuses non-local targets unless `ALLOW_REMOTE=1` is set, so it cannot accidentally hammer production. Run with `npm run test:load`. **Not executed here** because k6 is not installed on this machine.

## 3. Findings

Severity: High / Medium / Low / Info. Status uses Passed, Failed, Fixed, Not tested, Accepted risk, Blocked.

### F1 — Owner could undo a platform suspension (High) — Fixed

- **Where:** `public.shops` RLS policy `owner_update_shop` (owner may `UPDATE` any column of their own shop row).
- **Steps:** sign in as a suspended shop owner, send `PATCH /rest/v1/shops?id=eq.<own id>` with `{"status":"active"}` and the owner JWT.
- **Expected:** only platform admins change suspension state.
- **Actual (before fix):** the update succeeded; the shop became bookable again.
- **Fix:** `public.guard_shop_status()` BEFORE UPDATE trigger. Server-side connections (`auth.uid() IS NULL`) and `static_is_admin()` pass; any other JWT that touches `status`, `suspended_at` or `suspended_reason` is rejected with SQLSTATE 42501. Applied via `scripts/apply-public-static-sql.mjs`.
- **Verification:** simulated non-admin owner JWT — `status -> suspended` and `suspended_reason` were blocked (`Only platform admins can change shop status.`); a profile-only update was allowed; simulated platform-admin JWT status change was allowed.
- **Status:** Fixed, verified in rolled-back transactions.

### F2 — Staff could edit prices, times and customer fields directly (Medium) — Fixed

- **Where:** `staff_update_bookings` RLS policy allowed staff to `UPDATE` every column of their own bookings; RLS cannot restrict columns.
- **Steps:** sign in as a staff member, `PATCH /rest/v1/bookings?id=eq.<own booking>` with `{"total_cents":0}`.
- **Expected:** staff only move bookings through the status workflow (`shop_update_booking_status`).
- **Actual (before fix):** price/time/customer changes were accepted.
- **Fix:** `public.guard_booking_staff_update()` BEFORE UPDATE trigger (SECURITY INVOKER so it can tell which role ran the write). Direct PostgREST writes run as the `authenticated` role; SECURITY DEFINER RPCs (customer lookup/reschedule/cancel) run as their owner and already validate their own inputs. Server connections, platform admins and shop owners pass; staff JWTs may only change `status`, `updated_at`, `cancelled_by`, `cancel_reason`. All other columns (prices, times, staff, service, customer identity, tokens, notes) are immutable for them.
- **Verification:** simulated staff JWT — `total_cents` edit and `starts_at` edit were blocked (`Staff can only update the status of their own bookings.`); the status RPC and a raw status update were still allowed. Simulated signed-in non-member customer — `lookup_public_booking` and `reschedule_booking_by_token` still succeeded.
- **Status:** Fixed, verified. (An initial version used SECURITY DEFINER and would have blocked signed-in customers using the manage link; it was corrected before completion.)

### F3 — Reschedule race leaked a database error (Medium) — Fixed

- **Where:** `public.reschedule_booking_by_token`.
- **Steps:** two reschedules/new bookings targeting the same barber/time in parallel; the loser hits the `bookings_no_overlap` exclusion constraint.
- **Expected:** friendly `slot_unavailable` ("That time was just taken").
- **Actual (before fix):** the raw exclusion-constraint error surfaced because the function had no exception handler (create-booking already had one).
- **Fix:** wrapped the `UPDATE` in `BEGIN … EXCEPTION WHEN exclusion_violation` returning the same `slot_unavailable` payload.
- **Status:** Fixed. The race itself was **not reproduced** in a live concurrent test; the corrected path is guarded by the same constraint handling used by booking creation.

### F4 — Static Supabase mode cannot enforce Turnstile or server-side rate limits (Medium) — Accepted risk

- **Observation:** the browser calls SECURITY DEFINER RPCs directly with the public key. The Hono API's Turnstile verification and in-memory rate limiter are bypassed in static mode; a scripted client can create bookings or self-signup shops repeatedly. Database checks still apply (slot conflicts, slug uniqueness, pending approval).
- **Impact:** spam bookings / pending-shop noise, not data disclosure.
- **Recommendation:** enable Supabase Auth rate limits and, for public booking RPCs, a token/session or edge rate-limit layer (e.g. Cloudflare rules) before wider launch; or switch bookings to the Hono API.
- **Status:** Accepted risk (documented, not changed — it is a hosting-mode limitation, not a code defect).

### F5 — Public read of full staff rows for non-pending shops (Low) — Accepted risk

- **Observation:** `public_read_staff` lets `anon` select all staff columns of any shop whose status is not `pending`, including `member_id`.
- **Impact:** low (membership UUIDs, not user IDs or credentials); suspended shops' catalogue is also readable via REST even though the app hides them.
- **Recommendation:** expose a `public_staff` view with only display name/photo/active and point the frontend at it.
- **Status:** Accepted risk.

### F6 — Confirmed-good security controls (Info) — Passed

- No XSS sinks found (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `javascript:` — no matches in `apps/web/src`).
- No `.env` file is tracked; no `.env` ever appears in git history; `.env.example` contains placeholders only.
- No `service_role`/secret key anywhere in tracked files; the GitHub Pages workflow embeds only the public publishable key.
- API JWT verification pins issuer, audience and algorithms (`apps/api/src/auth.ts`).
- Error handler returns generic messages; stacks are logged server-side only.
- Public API routes are rate-limited; booking lookup is limited to 8 per 10 minutes and uses constant-time phone comparison; manage tokens are stored hashed.
- RLS is deny-by-default for customer data; storage bucket policies restrict writes to platform admins; `admin_*` policies check `static_is_admin()`.
- `admin_create_shop` enforces `static_is_admin()`; `self_create_shop` creates `pending` shops (requires approval) and requires a signed-in user.

## 4. Functional / manual checks

| Check | Method | Result |
| --- | --- | --- |
| Home page loads, shop cards render, favourite placeholder populated | In-app browser | Passed (14 shop links, placeholder "Your favourites: …", 0 console errors) |
| Public shop page loads with booking entry points | In-app browser | Passed ("Find my booking", "Book appointment") |
| Dashboard Today loads queue counters and lists | In-app browser | Passed ("In the chair / Walk-ins waiting / Appointments due / Done", later appointments) |
| Customer booking, manage link, cancel/reschedule | Verified earlier in this project (static mode) | Passed |
| Walk-in + appointment priority (10 walk-ins + due appointment) | Verified earlier in this project | Passed |
| Admin shop photo upload → Supabase Storage → public URL; anon upload denied | Verified earlier in this project | Passed |
| Favourites persistence and dark/light rendering | Verified earlier in this project | Passed |

## 5. Not tested / blocked

- **k6 load and stress:** k6 not installed; script added, not run. No latency numbers are claimed.
- **Playwright / React Testing Library E2E:** not installed; avoided adding a duplicate framework without a decision.
- **Live concurrency race for F3:** not reproduced; fix is constraint-based and shares the tested booking-creation pattern.
- **Cross-browser matrix (Safari/Firefox/Android):** not tested here.
- **Core Web Vitals / Lighthouse:** not measured.
- **Screen-reader audit:** not performed (key controls have `aria-pressed`/labels, but no formal WCAG pass).
- **Backup/restore drill:** not tested.
- **Multi-tenant Shop A/B isolation:** enforced by RLS policies and verified by code inspection of `static_is_member/owner/staff_id`; a live two-shop UI test was not run.

## 6. How to run

```bash
npm test                      # Vitest — 42 tests
npm run typecheck             # all workspaces
node scripts/apply-public-static-sql.mjs   # re-apply RPCs, policies, triggers
npm run test:load             # optional k6, local only by default
```

## 7. Changes in plain language

- **Shop status guard:** the database policy let a shop owner edit *any* field of their own shop row, including the suspension flag. A trigger now watches updates to `shops`: if the caller is a normal signed-in user and tries to change the status/suspension fields, it aborts. Platform admins and trusted server connections still pass.
- **Staff booking guard:** staff could previously rewrite prices, times or customer details on their own bookings by calling the database directly. The new trigger lets them only change the workflow status fields; everything else stays locked. Direct dashboard writes are checked, while the trusted database functions used by the customer manage link (look up, reschedule, cancel) are exempt because they run under the database owner and validate their own inputs. Owners and admins are unaffected, and the normal "mark arrived / complete" buttons still work because they go through the status function.
- **Reschedule error handling:** if two people grab the same slot at the same moment, the database refuses the second write. The reschedule function now catches that refusal and returns the same friendly "That time was just taken" message that new bookings already used, instead of a raw database error.
- **New tests:** added checks for phone-number formats, booking form validation (including rejecting unexpected fields), rate limiting, and owner/staff permission gates. These run with the existing `npm test` command.
