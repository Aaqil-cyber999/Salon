# Production readiness — 2026-12-11

Environment: hosted Supabase project `otsjwmovabacjwvmhalb`, live GitHub Pages
build `index-D6ntgO97.js` (https://aaqil-cyber999.github.io/Salon/), plus a
disposable local Postgres 16 + API stack for load testing. No deploy, DNS or
production configuration changes were made during this run.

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
- Limitation: no barber-role login was exercised end-to-end; the staff scoping
  guard in `shop_update_booking_status` was reviewed, not executed.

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

## Open items

1. Resend: verify sending domain, set `EMAIL_FROM`, rotate the chat-pasted key,
   add the Database Webhook in the Supabase Dashboard. Barber/owner copies
   stay blocked to third-party addresses until then.
2. Manual PWA install/offline pass on Android, iOS and desktop.
3. Demo-shop leftovers from earlier QA sessions (`QA queue-test…`, `W-001–W-008`,
   all cancelled) remain on Ceylon Fade's finished list; safe to delete if the
   clean look matters.
