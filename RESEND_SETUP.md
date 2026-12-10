# Resend email integration — setup guide

Status: **code complete, inert until a sending domain and secrets exist.**
No domain has been purchased and no DNS has been changed. This guide is the
signed checklist to finish the integration when you are ready.

Official references:

- Resend setup: https://resend.com/setup.md
- Resend docs: https://resend.com/docs
- Supabase custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp

---

## 1. What this integration does

| Area | Behaviour |
| --- | --- |
| Auth email | Supabase Auth sends verification, recovery and change-email mail through **Resend SMTP** once your domain is verified. Until then Supabase uses its built-in sender. |
| Transactional mail | Booking events are queued in the `email_outbox` table **inside the booking transaction**, then delivered asynchronously by a Supabase Edge Function through the **Resend REST API**. |
| Customer email | The booking form has an optional email field. Customers without one simply get no email; the barber still does. |
| Barber email | Resolved from `staff → shop_members → profiles`. Only the barber on the booking is notified. |
| Failure isolation | A failed send never touches the booking; it only updates the outbox row. A rolled-back booking never produces an email. |
| SMS reminders | **Out of scope here.** Separate provider decision in section 15. |

## 2. Architecture at a glance

```
booking write (RPC / API)  ── same transaction ──▶  email_outbox (pending)
                                                     │
              Supabase Database Webhook (INSERT) ────┤
              pg_cron drain every 5 min (retries) ───┤
                                                     ▼
                                   Edge Function: send-email
                                   (claim pending→sending, build HTML/text)
                                                     │
                                                     ▼
                                   POST https://api.resend.com/emails
                                   Idempotency-Key: <outbox row id>
```

Why an outbox instead of sending inline:

- The send happens **after** the booking commits; mail can never exist for a
  rolled-back booking, and a Resend outage can never fail a booking.
- Rows are retried with backoff; duplicates are suppressed by `dedupe_key`
  and by only claiming rows that are still `pending`.
- It works in both runtimes: hosted API and the static GitHub Pages mode,
  because it lives entirely in Postgres + Supabase functions.

## 3. Current status

Implemented and committed to the repo:

- Migration `0004_email_outbox` — `bookings.customer_email`, `email_outbox`,
  `queue_booking_emails()` and `queue_welcome_email()` triggers.
- Shared Zod schema, API route/service and the public booking form accept an
  optional customer email (validated ≤ 254 chars, lowercased).
- Static-mode RPC `create_public_booking(...)` gained `p_customer_email`.
- `supabase/functions/send-email` + `_shared/emails.ts` / `_shared/dispatch.ts`.
- "Resend verification email" action on the sign-in page when the account is
  unconfirmed.
- Tests: template/dispatch unit tests (`npm run test:email`) and a disposable
  Postgres trigger test (`node scripts/test-email-outbox.mjs`).

Deliberately **not** done yet (blocked on your decisions):

- Any Resend account resources, API keys, domains or DNS records.
- Applying migration 0004 / the updated static SQL to the hosted database.
- Deploying the Edge Function, the Database Webhook or the pg_cron job.
- Switching Supabase Auth to custom SMTP.
- Sending any email to a real customer.

Until configured, the Edge Function returns **503 `not_configured`** and rows
stay `pending` — nothing is lost, nothing is sent.

## 4. Prerequisites

1. A Resend account (free tier is fine to start) created at
   https://resend.com — do this yourself; the API key never goes in chat.
2. Supabase project **owner/admin** access (Dashboard + CLI login).
3. A domain you own (later; section 7). No placeholder domain is configured.
4. A long random string for `EMAIL_DISPATCH_SECRET`
   (e.g. `openssl rand -hex 32`).

## 5. Environment variables and secrets

All server-side. **Never** use a `VITE_` prefix for any of these — Vite inlines
those into the browser bundle.

| Variable | Where it lives | Purpose |
| --- | --- | --- |
| `RESEND_API_KEY` | Supabase Edge Function secret | Sending-only key used by `send-email` |
| `EMAIL_FROM` | Edge Function secret | `bookbarber.lk <no-reply@mail.YOURDOMAIN>` after verification; `onboarding@resend.dev` only for tests to your own inbox |
| `APP_URL` | Edge Function secret (already exists for CORS) | Public web origin used in email links, no trailing slash |
| `EMAIL_DISPATCH_SECRET` | Edge Function secret + webhook header + pg_cron header | Shared secret that authorises calls to the function |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Provided automatically to Edge Functions | PostgREST access to the outbox |

`.env.example` documents placeholders. Set Edge secrets from a git-ignored
file, e.g.:

```bash
npx supabase secrets set --env-file supabase/.env.local
```

`supabase/.env.local` (never committed):

```
RESEND_API_KEY=re_...
EMAIL_FROM=bookbarber.lk <no-reply@mail.YOURDOMAIN>
APP_URL=https://your-web-origin
EMAIL_DISPATCH_SECRET=...
```

## 6. Create the Resend API key (sending access only)

1. In Resend: **API Keys → Create API Key**.
2. Name it `supabase-send-email`.
3. Permission: **Sending access** (not full access). Restrict it to the
   verified domain when Resend offers that option.
4. Copy it **once** into `supabase/.env.local` as `RESEND_API_KEY`. Do not
   paste it into chat, source files, issues or frontend code.

Rotate the key by creating a new one, updating the Edge secret, and deleting
the old key.

## 7. Verify your sending domain (when you buy one)

Do this only when the domain exists and you approve DNS changes.

1. Resend → **Domains → Add Domain**. Use a sending subdomain, e.g.
   `mail.bookbarber.lk` (keeps the root domain's mail reputation separate).
2. Resend shows the DNS records. Add them in your DNS provider (Cloudflare:
   these records must be **DNS only**, grey cloud — proxying breaks them):
   - `MX` on the sending subdomain → `feedback-smtp.<region>.amazonses.com`,
     priority `10` (return-path / bounces).
   - `TXT` SPF on the sending subdomain →
     `v=spf1 include:amazonses.com ~all`.
   - `TXT` DKIM: one or more `resend._domainkey` records with the exact values
     Resend shows. Copy them verbatim.
   - Optional but recommended `TXT` DMARC on the **root** domain:
     `_dmarc` → `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain`.
3. Wait for Resend to show **Verified**.
4. Set `EMAIL_FROM=bookbarber.lk <no-reply@mail.YOURDOMAIN>` as an Edge
   secret, redeploy the function, and confirm a test send shows the verified
   domain in Resend → Emails.

Do not invent DNS values — always use the exact strings the Resend dashboard
generates for your account.

## 8. Sender identity and test limits (before the domain exists)

- Resend's shared test sender `onboarding@resend.dev` may **only** send to the
  address that owns the Resend account. This is enough to test the whole
  pipeline now by using your own inbox as the only recipient.
- After verification, `no-reply@mail.YOURDOMAIN` can send to anyone.
- From address display name: `bookbarber.lk`. Replies are not monitored, so
  templates say so in the footer.

## 9. Supabase Auth emails over Resend SMTP

This affects verification, password recovery, change-email and re-auth mail.
Do it only after section 7 passes — **Supabase refuses custom SMTP until the
sender domain is verified by Resend**.

Dashboard → **Authentication → Emails → SMTP Settings** (or Project Settings →
Auth):

| Field | Value |
| --- | --- |
| Host | `smtp.resend.com` |
| Port | `465` (TLS) — `587`/`2587` (STARTTLS), `25`/`2465` also supported |
| Username | `resend` |
| Password | the sending-only API key from section 6 |
| Sender email | `no-reply@mail.YOURDOMAIN` (must match the verified domain) |
| Sender name | `bookbarber.lk` |

Then:

1. **Authentication → URL Configuration**: Site URL = your public web origin;
   add redirect URLs for every origin you use (`http://localhost:5173`,
   `https://<user>.github.io/Salon`, the final domain). Email links are
   generated from these, and the app passes `emailRedirectTo` so they land on
   the right subpath.
2. **Authentication → Rate Limits**: after custom SMTP is active, raise the
   email rate limit to something sane (e.g. 30/hour). Supabase's built-in
   sender is limited to a couple of messages per hour — that is why
   verification mail "never arrives" pre-SMTP.
3. **Templates**: Supabase ships default English templates. Update copy/branding
   later if desired; the links must keep the `{{ .ConfirmationURL }}` variable.
4. Test: sign up with a fresh address you control → email arrives from
   `bookbarber.lk` via `smtp.resend.com` → confirm → session created, role
   unchanged. If the message lands in spam, check the Authentication log in
   Supabase and the Resend → Emails log.

Preserving sessions and roles: nothing about SMTP changes JWT/session
behaviour — confirmation merely marks the user verified; the existing
`profiles` / `shop_members` rows are keyed by user id and are untouched.

## 10. Verification resend and expired links in the app

- **Unconfirmed sign-in** shows *"Please confirm your email first…"* on the
  sign-in page plus a **Resend verification email** button. The button
  disables after a successful send and shows a toast, so impatient double
  clicks do not create duplicate mails; Supabase also rate-limits resends.
- **Expired or invalid confirmation/recovery links**: the Supabase client
  fails to establish a session, so `/reset-password` shows the "link is
  invalid or has expired" state with a link to request a new one. The
  sign-in page covers the unconfirmed case with the resend action above.

## 11. Database changes

Migration `packages/db/migrations/0004_email_outbox.sql` (already in the repo,
also mirrored for static mode in `scripts/apply-public-static-sql.mjs`):

- `bookings.customer_email text` — optional, snapshot only.
- `email_outbox` — one row per recipient per event with
  `kind`, `recipient_kind`, `recipient_email`, unique `dedupe_key`, `payload
  jsonb`, `status (pending|sending|sent|failed)`, `attempts`, `last_error`,
  `scheduled_at`, `sent_at`.
- RLS enabled, **no policies**, all privileges revoked from `anon` and
  `authenticated`: customers cannot read or write notification rows. Only the
  service role (the Edge Function) touches the table.
- Trigger `bookings_queue_emails` on insert and on updates of
  `status`, `starts_at`, `staff_id`, `cancelled_by`.
- Trigger `profiles_queue_welcome_email` on profile insert.

Apply to the hosted database **only when you approve it**:

```bash
npm run db:migrate                                  # hosted API mode
node scripts/apply-public-static-sql.mjs            # static/Pages mode RPCs
# local rehearsal (disposable Docker, no hosted state touched):
node scripts/test-email-outbox.mjs
```

## 12. Deploy the Edge Function

```bash
npx supabase login          # opens a browser; you authorise it
npx supabase link --project-ref <project-ref>
npx supabase secrets set --env-file supabase/.env.local
npx supabase functions deploy send-email --no-verify-jwt
```

`--no-verify-jwt` is intentional: the Database Webhook and pg_cron cannot mint
a user JWT, and the function authenticates callers itself with
`x-dispatch-secret` (constant-time comparison is done by the platform; rotate
the secret if it ever leaks). The function also rejects every non-POST request.

Smoke test from your machine (the secret stays in your shell history-free
environment file — never in chat):

```bash
curl -sS -X POST "$SUPABASE_URL/functions/v1/send-email" \
  -H "x-dispatch-secret: $EMAIL_DISPATCH_SECRET" \
  -H "content-type: application/json" \
  -d '{"drain":true}'
```

Expected while unconfigured: `{"error":"not_configured"}` with HTTP 503 — the
rows stay queued.

## 13. Database Webhook + scheduled drain

**Webhook (near-realtime):** Supabase Dashboard → **Database → Webhooks → Create**:

- Table `email_outbox`, event **Insert**.
- Type: HTTP request; URL
  `https://<project-ref>.supabase.co/functions/v1/send-email`.
- HTTP header `x-dispatch-secret: <EMAIL_DISPATCH_SECRET>`.

The function re-reads and claims the row, so a redelivered webhook or a race
with the cron drain cannot double-send.

**Drain (retries + missed webhooks):** enable `pg_cron` and `pg_net`
(Database → Extensions), then run once in the SQL editor (values from your
project):

```sql
select cron.schedule(
  'email-outbox-drain',
  '*/5 * * * *',
  $$
  select net.http_post(
    url     := 'https://<project-ref>.supabase.co/functions/v1/send-email',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-dispatch-secret', '<EMAIL_DISPATCH_SECRET>'
    ),
    body    := '{"drain":true}'::jsonb
  );
  $$
);
```

The drain also reclaims rows stuck in `sending` for over 15 minutes (crash
safety). Keep the secret out of git; paste it only in the SQL editor.

## 14. Reliability, tracking and provider webhooks

Guarantees built into the code:

- **Exactly-once intent**: unique `dedupe_key` per event/recipient; the
  function claims `pending → sending` via a conditional PATCH, and passes the
  row id as Resend's `Idempotency-Key`, covering retries after a crash.
- **Retries**: retryable failures (HTTP 429, 5xx, network) return the row to
  `pending` with backoff **1 → 5 → 15 → 60 min**; after 5 attempts the row is
  marked `failed` with `last_error`. Other 4xx (bad payload, unverified sender)
  fail terminally — retrying cannot help.
- **Pre-domain safety**: missing config → 503 and rows remain pending.
- **Booking safety**: the outbox is written in the booking transaction; sends
  happen after commit, and delivery state lives only in `email_outbox`.

Operational queries:

```sql
-- queued work
select status, count(*) from public.email_outbox group by status;
-- recent failures with reasons
select id, kind, recipient_email, attempts, last_error, scheduled_at
from public.email_outbox where status = 'failed'
order by created_at desc limit 50;
-- manual requeue after fixing the cause
update public.email_outbox
set status = 'pending', attempts = 0, scheduled_at = now()
where id = '<row-id>';
```

**Delivery/bounce/complaint tracking** (add when the domain is live): in
Resend → **Webhooks**, add an endpoint (a small Edge Function such as
`resend-webhook`) subscribed to `email.sent`, `email.delivered`,
`email.bounced`, `email.delivery_delayed`, `email.complained`. Resend signs
webhooks (Svix-style `svix-id` / `svix-timestamp` / `svix-signature` headers);
verify the signature with the endpoint's signing secret before trusting the
body, then update the matching `email_outbox` row (e.g. `status='failed'`,
`last_error='bounced'` for permanent bounces) and log complaints. Do not make
this endpoint public without signature verification.

## 15. Testing, SMS reminders, troubleshooting and launch checklist

**Testing now (no domain required):**

- `npm run test:email` — template rendering (escaping, timezone, CTA links)
  and dispatch logic (retry/backoff, terminal errors, max attempts).
- `node scripts/test-email-outbox.mjs` — full trigger matrix on a throwaway
  Postgres container: welcome, online booking, no-email booking, walk-in,
  dedupe, reschedule, customer/shop cancellation, approval confirmation, RLS.
- After section 12, run the drain POST and inspect `email_outbox` statuses.
  With only `onboarding@resend.dev` available, use **your own** inbox as the
  recipient — no real customer addresses until the domain is verified and you
  approve a smoke test.

**SMS reminders — separate system, not implemented here.** Email is the wrong
channel for day-of reminders in Sri Lanka. Recommendation: **Notify.lk**
primary (local sender IDs, Sinhala/Tamil transliteration, LKR billing), with
**Twilio** as the international fallback. Shape it like this integration:
another outbox (`sms_outbox`), a provider adapter, triggers on
`starts_at - lead_time`, and the same retry/claim rules. No credits are
purchased and no SMS is sent without your explicit approval.

**Troubleshooting:**

| Symptom | Likely cause / fix |
| --- | --- |
| Function returns 401 | `x-dispatch-secret` missing/mismatched in webhook or cron |
| Function returns 503 `not_configured` | Secrets not set or `EMAIL_FROM`/`APP_URL` empty; rows stay pending |
| 403 from Resend | Sender domain not verified, or key restricted to another domain |
| 422 from Resend | Invalid `to`/`from`; check `last_error` on the row |
| Mail goes to spam | DMARC missing, sending from root domain instead of subdomain, or test sender |
| Supabase verification mail slow/absent | Custom SMTP not enabled yet (built-in limit ~2/hour) or rate limit hit |
| Duplicate emails | Should be impossible per row; check `dedupe_key` uniqueness and webhook + cron both claiming (claim step prevents it) |

**Launch checklist (all require your approval):**

1. [ ] Resend account + sending-only API key in `supabase/.env.local`.
2. [ ] Domain purchased → verify in Resend → DNS (SPF, DKIM, DMARC) → `EMAIL_FROM`.
3. [ ] Apply migration 0004 + static SQL to the hosted database.
4. [ ] Deploy `send-email` + secrets; create the Database Webhook; schedule the drain.
5. [ ] Supabase Auth → Resend SMTP; raise the auth email rate limit; check redirect URLs.
6. [ ] Smoke test: own inbox only — welcome, booking created, cancel, reschedule, verification, reset.
7. [ ] Add Resend webhooks for delivered/bounced/complained with signature verification.
8. [ ] Decide on per-shop email settings (the toggle was deferred).
9. [ ] Decide on SMS provider and reminders (section 15).
