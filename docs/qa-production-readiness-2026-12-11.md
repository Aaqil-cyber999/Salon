# Production readiness — 2026-12-11

Environment: hosted Supabase project `otsjwmovabacjwvmhalb`, live GitHub Pages
build `index-sQTPmAG0.js` (https://aaqil-cyber999.github.io/Salon/, deployed
from `593fc19`), plus a disposable local Postgres 16 + API stack for load
testing. No DNS or production configuration changes were made during this run.

Reproduce the backend half with:

```
node scripts/prod-readiness.mjs          # ~25 s, cleans up its own fixtures
```

## 1. Authentication and session persistence — PASS

| Check | Result |
| --- | --- |
| Wrong password | Friendly form error "That email and password do not match…" |
| Correct sign-in (`test@gmail.com`) | Redirects to `/dashboard/today`, owner of Ceylon Fade |
| Reload after sign-in | Stays signed in (`/dashboard/today`, session restored) |
| Sign out | Returns to home; protected URL goes to `/login?next=%2Fdashboard%2Ftoday` |
| Resend verification link | Rendered on login errors for unconfirmed accounts (added earlier) |

## 2. Customer booking and cancellation — PASS

All via the public anon key and static RPCs (same path the hosted site uses):

- create → reference returned; retry with same idempotency key reuses it;
  lookup by reference + phone and token manage link resolve; unknown token rejected
- per-phone limit (2 active) enforced
- past start, inside the 60-minute notice window, and malformed phone all refused
- customer cancel succeeds, second cancel is a conflict, and the slot is
  immediately bookable again
- shop policy respected: Ceylon Fade refuses online cancellation
- customer reschedule moves the booking

Observation (pre-existing UX, not a failure): notice-window and past-slot
refusals reuse the generic "That time was just taken" copy from `slot_check`.

## 3. Barber and shop permissions — PASS (with a limitation)

- anon `SELECT` on bookings, customers, profiles, email_outbox, shop_members,
  platform_admins → HTTP 401 (`42501 permission denied`)
- anon `PATCH bookings` and `INSERT email_outbox` → 401
- anon RPC `static_is_admin` and `shop_update_booking_status` → 401
- owner dashboard (Ceylon Fade) loads with staff/service/settings pages
- barber scoping is now exercised end-to-end through the real UI (see §9)

## 4. Appointments and walk-in queue conflicts — PASS

- six parallel same-slot bookings for one barber → exactly 1 confirmed,
  5 × `slot_unavailable`, no server errors (GiST exclusion guard)
- walk-in join issues `W-###`; retrying the same idempotency key reuses the
  ticket; the public queue payload contains no names or phones
- walk-in cannot self-cancel once `arrived` ("…can no longer be changed online")

## 5. Email notifications — PASS for customer, expected block for barber

- booking triggers queued `booking_created` for customer and barber copies;
  cancel queued `booking_cancelled`
- edge drain processed 5 rows; `delivered@resend.dev` received both a created
  and a cancelled email (`sent`, attempts 1)
- barber copy to `owner@barberbook.lk` failed with Resend's test-sender rule:
  "You can only send testing emails to your own email address
  (aaqils766@gmail.com)" — expected until the domain is verified; no action
  needed in code
- Database Webhook is still the one manual Dashboard step; the pg_cron drain
  is live and delivered these messages

## 6. Database security and exposed secrets — PASS

- live JS bundle (530 KB) and CSS: no `re_…` keys, `sb_secret`, `service_role`,
  `EMAIL_DISPATCH_SECRET` or `RESEND_API_KEY`
- edge function rejects calls without the dispatch secret (401)
- git history contains no pasted Resend key; `.env` and `supabase/.env.local`
  are git-ignored; only `.env.example` is tracked
- accepted static-mode exposure unchanged: anon can read shops, services,
  staff and schedule tables by design

## 7. Concurrent bookings and load — PASS (local disposable stack only)

Postgres 16-alpine + API on `:8799`, `scripts/load-test.mjs`, hosted system
never targeted:

| Run | RPS | p95 | 5xx | 409 |
| --- | --- | --- | --- | --- |
| 250 × 2 waves | 199–246 | ≤ 1.25 s | 0 | 6 (`slot_unavailable`) |
| 500 × 1 burst | 259 | 1.93 s | 0 | 12 (`slot_unavailable`) |

409s are the overlap guard doing its job under contention, not errors.

## 8. PWA updates — PASS for what this environment can reach

- live `sw.js` active, one precache, new bundle `index-D6ntgO97` precached,
  `SKIP_WAITING` handler present
- manifest 200 (standalone, 3 icons incl. maskable), icons 200
- the update prompt flow was exercised earlier when this build replaced the
  previous one (waiting worker → skip waiting → reload)
- Not testable here: installing on real Android/iOS/desktop, offline
  behaviour on device, and update prompts across OS versions. Needs a manual
  device pass.

## 9. End-to-end role and CRUD suite — PASS (2026-12-12)

A production-mode web build (`VITE_BASE=/Salon/`,
`VITE_PUBLIC_DATA_MODE=supabase`) was served locally and driven with headless
Chrome against the hosted Supabase project. Every fixture was prefixed `QA UI`
and removed in `finally`; the teardown reports zero leftover rows.

| Suite | Result |
| --- | --- |
| `scripts/_role-ui-check.mjs` — real UI per role | **83 passed, 0 failed** |
| `scripts/_role-security-test.mjs` — scoping/IDOR/write guards | **47 passed, 0 failed** |
| `scripts/_role-crud-test.mjs` — live CRUD + admin lifecycle | **27 passed, 0 failed** |
| `scripts/_live-smoke.mjs` — deployed Pages site | **9 passed, 0 failed** |

What the UI suite proves:

- **Owner**: signs in through the form, sees Today/Customers/Stats/Settings and
  no admin nav, opens a booking and gets the Reassign panel, switches
  Upcoming/Completed/Cancelled, adds→edits→removes a service, adds a barber then
  deactivates it (the product's "delete"), adds→deletes blocked time and a shop
  closure.
- **Public customer**: home lists the live shop, the bell and "Find my booking"
  link render, picks service/barber/time, submits details, lands on the manage
  link, shows a `BK-` reference, and the row persists in the database.
- **Phone lookup**: `/find-booking` with a phone opens the matching booking and
  shows its reference.
- **Platform admin**: signs in, loads cross-shop appointments, opens one, and
  does not see owner-only reassignment.
- **Barber**: signs in with a temporary auth user, sees only their own chair,
  cannot see Customers/Settings/services edit or the admin area, opens their
  booking and marks the customer arrived; the dashboard has no horizontal
  overflow at 390 px.
- No uncaught exceptions or unexpected console errors during the run.

Deployment: `593fc19` pushed to `main`; "Deploy web to GitHub Pages" finished
**success** (build + deploy). Live asset `index-sQTPmAG0.js` returns 200 and the
deployed home, `/find-booking`, `/shop/ceylon-fade` and `/login` render with a
clean console.

Caveat (test harness only): the QA host clock ran ~5.5 h behind the database
clock, so the browser offered early-morning slots the server correctly refused
as past. The suite now derives a server-safe slot from the database before
booking. This is clock skew in the test machine, not an app defect.

## 10. Notification center, admin broadcasts and push reminders — PASS

The header bell is a notification center, not a shortcut to Find-my-booking.

- **Bell**: lists the newest broadcast messages (title, body, time), shows an
  unread dot until the panel is opened, and keeps the device-level reminder
  opt-in/opt-out control. There is no Find-my-booking link inside it.
- **Admin broadcast**: `/admin/notifications` (platform-admin only) composes a
  title, message and optional `/path` or `https://` link. Sending stores the
  notice in `public.notifications` and pushes it immediately to every distinct
  push endpoint; the 5-minute drain retries anything the immediate send missed.
  "All users" means every device that enabled reminders — customers have no
  accounts, so device subscriptions are the reachable audience.
- **Reminders**: the pre-existing day-before (~24 h) and hour-before (~1 h) push
  windows are live under the `booking-push-reminders` pg_cron job (every
  5 minutes), which also flushes pending broadcasts as a safety net.

Database (`0009_broadcast_notifications.sql`, applied to the hosted project):
`notifications` is publicly readable, writable only through the SECURITY
DEFINER `admin_create_notification` RPC (anon execute revoked,
`authenticated` execute gated by `static_is_admin()`); `notification_deliveries`
is deny-by-default and service-role only, with a unique
`(notification_id, endpoint)` key so retries cannot double-send.

Verification:

| Check | Result |
| --- | --- |
| `scripts/_notify-test.mjs` — RPC + edge authorization | **7 passed, 0 failed** |
| `scripts/_notify-ui-check.mjs` — bell + admin form in Chrome | **10 passed, 0 failed** |
| `npm run test:email` — reminder window/message unit tests | **44 passed, 0 failed** |
| `scripts/_cron-check.mjs` — cron job state | active, every 5 min, recent runs `succeeded` |

Proven in the browser: the bell opens with a clean empty state and no Find link;
a platform admin can send from the UI; the broadcast then appears in the public
bell; no console errors. Authorization proven transactionally: anon and a
non-admin shop owner are rejected by both the RPC (401/403) and the edge
function (403), while the platform admin succeeds. Real device delivery still
needs a physical push-enabled device (open item 3).

## Open items

1. Resend: verify sending domain, set `EMAIL_FROM`, rotate the chat-pasted key,
   add the Database Webhook in the Supabase Dashboard. Barber/owner copies
   stay blocked to third-party addresses until then.
2. Turnstile: create the Cloudflare widget and set `TURNSTILE_SECRET_KEY` /
   `VITE_TURNSTILE_SITE_KEY` before applying migration `0006`; booking currently
   uses the direct RPC (`cf7d740`) and works without it.
3. Manual PWA install/offline/push pass on real Android, iOS and desktop
   devices; in-app browsers deny notification permission.
4. Demo-shop leftovers from earlier QA sessions (`QA queue-test…`, `W-001–W-008`,
   all cancelled) remain on Ceylon Fade's finished list; safe to delete if the
   clean look matters.
