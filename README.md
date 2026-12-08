# PaySplit

PaySplit routes an incoming salary into savings wallets and bank transfers to other people, based on rules the
user defines, every pay cycle, with a double-entry record of every kobo that moves.

> Example: salary ₦600,000 with rules _10% → Savings_, _₦100,000 → Mum_, _₦50,000 → Brother_, _₦200,000 → Rent wallet_.
> When the salary lands, PaySplit sends ₦60,000, ₦100,000, ₦50,000 and ₦200,000, and ₦190,000 stays in the salary account.

- **Live app:** https://paysplit-three.vercel.app (admin console: https://paysplit-three.vercel.app/admin/login)
- **API:** https://paysplit-api-1mb7.onrender.com (free tier, so the first request after 15 idle minutes takes up to a minute)
- **API docs (OpenAPI / Swagger UI):** https://paysplit-api-1mb7.onrender.com/api/docs (raw OpenAPI JSON at `/api/docs-json`)
- **Demo video:** https://www.loom.com/share/24aa28dc313944b88d86ac5f0e9aee92 (4 min 23 s)
- **Tool choices and why:** [docs/tool-choices.md](docs/tool-choices.md)

This is a sandbox build: Monnify or Paystack, Dojah, Didit and Brevo run in their test environments and no real money moves.

## What it does

**Customer app**

- Sign up, verify email, sign in, reset password (all sessions end on reset).
- Onboarding: country and phone; employer, monthly salary and payday come next in the setup checklist.
- KYC, by region: Nigeria does a BVN or NIN check plus a selfie liveness check (Dojah); every other country verifies
  an ID document plus liveness on Didit's hosted page. One status model for both. Money features stay locked until KYC is approved; the
  API enforces this, not just the UI.
- A dedicated salary account (Monnify reserved account or Paystack dedicated virtual account) that the employer pays into.
- Savings wallets and verified beneficiaries (bank list and account-name lookup come from the payment provider; the client cannot
  set the account name).
- Split rules: fixed amount or percentage, priority order, pause/resume, edit, delete, with a live allocation preview.
- Automatic split when a salary is confirmed, plus an idempotent "Run now".
- Transactions with filters, receipts and CSV statements; in-app and email notifications.

**Admin console** (`/admin/login`, separate sign-in, admin role only)

- Overview, user search, user detail (KYC, salary account, wallets, beneficiaries, rules, pay-ins, runs).
- **Test salary pay-ins:** builds a webhook in the active provider's format, signed the way it signs and sends it through the same webhook handler a real
  payment uses, so the demo exercises the real pipeline. Test activity is labelled and audited.
- Split-run inspection, transfer list and reconciliation, append-only audit log.

## Architecture

```
apps/web        Next.js 16 (App Router) + Tailwind 4 + TanStack Query  -> Vercel
apps/api        NestJS 12 + Drizzle ORM + pg-boss                      -> Render
packages/shared Zod schemas, money helpers and types used by both apps
PostgreSQL 17   Neon in production, Docker locally
```

The browser only talks to the web app's origin. Next.js rewrites `/api/*` to the API, so the session cookie
(`__Host-sid`, HttpOnly, Secure, SameSite=Lax) stays first-party and no tokens live in JavaScript.

The API has one NestJS module per feature (`auth`, `kyc`, `wallets`, `beneficiaries`, `rules`, `splits`, `payments`,
`ledger`, `transactions`, `notifications`, `admin`, ...). Each module is a controller, a service and its schemas.

### Swappable providers

Every external dependency sits behind a small interface in `apps/api/src/providers/`, with the vendor adapters in
`apps/api/src/providers/adapters/`. The split engine, ledger and scheduler only see the interface; an environment
variable picks the adapter.

| Port              | Interface file        | Adapter today          | Swap example       |
| ----------------- | --------------------- | ---------------------- | ------------------ |
| `PaymentProvider` | `payment-provider.ts` | Monnify, Paystack      | Flutterwave, Squad |
| `KycProvider`     | `kyc-provider.ts`     | Dojah (NG), Didit      | Smile ID, Persona  |
| `EmailProvider`   | `email-provider.ts`   | Brevo, or `log` in dev | Resend, SES        |
| `JobQueue`        | `job-queue.ts`        | pg-boss                | BullMQ             |

To swap one, write a class that implements the interface, register it in `providers.module.ts`, and add its name to
the env enum (for example `JOB_QUEUE=bullmq`). Nothing else changes.

### Money flow

1. The provider calls `POST /api/webhooks/payments`. The handler checks the HMAC-SHA512 signature over the raw
   body (`monnify-signature`, or Paystack's `x-paystack-signature` / `paystack-signature`), stores the event once per provider event key, and acknowledges redeliveries.
2. The pay-in is recorded once per provider transaction reference and posted to the ledger
   (salary account +, `external` −). A `split.run` job is queued; a sweep every 5 minutes picks up any pay-in whose job was lost.
3. The split run is unique per pay-in, so a pay-in can never be split twice. It loads the active rules and plans the
   allocations (`splits/allocation.ts`, a pure function):
   - rules run by priority, then creation time, then id;
   - percentages are taken from the original salary, in basis points, floored to whole kobo with `BigInt`;
   - a fixed rule that no longer fits is skipped whole and later rules still run;
   - whatever is left stays in the salary account.
4. Wallet allocations post a ledger journal immediately. Beneficiary allocations move the money to an
   `in_transit` ledger account and queue a transfer job that calls the provider with a deterministic reference.
5. Transfer webhooks and the reconciler settle the transfer. A failure or reversal posts a refund journal back to the
   salary account. A timed-out transfer is looked up at the provider before any retry, so it is never sent twice.

### Ledger

- All amounts are integer kobo (`bigint` columns). No floats anywhere in the money path.
- Every movement is a journal of signed postings that must sum to zero (`ledger/ledger.service.ts`).
- Balances are derived from postings; there is no mutable balance column to drift.
- Journals have a unique reference, so retries cannot double-post.
- Ledger rows, webhook events and audit logs are append-only.

### Security

- Passwords hashed; sign-in for an unknown email still runs a dummy hash check to keep timing constant.
- Database-backed sessions; password reset and change invalidate every other session.
- One-time, expiring tokens for email verification and password reset; verification consumes the token on POST, so
  email link scanners cannot burn it.
- Rate limits per IP and per account/email on auth endpoints; CSRF protection with a trusted-origin check.
- Role guards: customer routes need a customer with a verified email, money routes also need approved KYC, admin routes need the admin role.
- Full BVN/NIN numbers are never stored; only a masked value is kept.
- Provider failures map to HTTP 502 with a safe message; the raw provider response is only logged.

### API documentation

Swagger UI at `/api/docs` documents every endpoint: what it does, who may call it, the request body and query (generated
from the same Zod schemas that validate requests), the response body, and each error status with its cause. Response
schemas live in `apps/api/src/common/api-responses.ts`, and each route declares its docs with one `@ApiDoc(...)`
decorator (`apps/api/src/common/api-docs.ts`). Conventions that apply everywhere are on the page itself: the session
cookie, money in kobo, the error body, rate limits and the `Idempotency-Key` header on money-moving POSTs.

### Observability

- **Structured logs:** the API logs JSON in production (Render keeps them). Every request gets one line with method,
  path, status, duration, user ID and an `x-request-id`, which is also returned to the client.
- **Error tracking:** Sentry on the API (`SENTRY_DSN`) and the web app (`NEXT_PUBLIC_SENTRY_DSN`). It reports
  unexpected errors, provider failures and failed background jobs, never 4xx responses. Request bodies and cookies
  are never sent, because they can hold BVNs, NINs, selfies and passwords.
- **Health checks:** `GET /health` (process up, used by Render) and `GET /ready` (database reachable).

## Running locally

Requirements: Node.js 22+, pnpm 8 (`corepack enable`), Docker.

```bash
pnpm install
pnpm db:up                                  # Postgres 17 on localhost:5433
cp apps/api/.env.example apps/api/.env      # every variable is listed and explained there
cp apps/web/.env.example apps/web/.env.local
pnpm --filter @paysplit/shared build
pnpm --filter @paysplit/api db:migrate
pnpm dev                                    # API on :4000, web on :3000
```

Open http://localhost:3000. Swagger UI is at http://localhost:4000/api/docs.

Without provider keys the app still starts in development (it warns), sign-up and rules work, and email goes to the
API log (`EMAIL_PROVIDER=log`). KYC, bank lookup, salary accounts and transfers need sandbox keys.

### Environment variables (API)

`apps/api/.env.example` lists every variable with its default and where to get each key. Summary:

| Variable                                | Required        | Notes                                                                   |
| --------------------------------------- | --------------- | ----------------------------------------------------------------------- |
| `DATABASE_URL`                          | yes             | Postgres connection string                                              |
| `APP_URL`                               | yes             | Public web URL; used in email links and as the CORS/CSRF origin         |
| `PORT`                                  | no              | Default `4000`                                                          |
| `PAYMENT_PROVIDER`                      | no              | `monnify` (default) or `paystack`; only that provider's keys are needed |
| `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY` | yes (prod)      | Monnify sandbox keys; the secret also signs webhooks                    |
| `MONNIFY_CONTRACT_CODE`                 | yes (prod)      | Reserved-account contract                                               |
| `MONNIFY_WALLET_ACCOUNT_NUMBER`         | yes (prod)      | Disbursement wallet that funds transfers                                |
| `MONNIFY_BASE_URL`                      | no              | Default `https://sandbox.monnify.com`                                   |
| `MONNIFY_SANDBOX_ACCOUNT_NAME`          | no              | Sandbox only: name used when Monnify's sandbox account lookup fails     |
| `PAYSTACK_SECRET_KEY`                   | with `paystack` | Test secret key (`sk_test_...`); also verifies legacy webhooks          |
| `PAYSTACK_DEDICATED_ACCOUNT_BANK`       | no              | Default `test-bank` (test mode); live e.g. `wema-bank`                  |
| `PAYSTACK_WEBHOOK_SECRET`               | no              | `whsec_...` signing secret for the `paystack-signature` header          |
| `DOJAH_APP_ID`, `DOJAH_SECRET_KEY`      | yes (prod)      | Dojah sandbox keys                                                      |
| `DOJAH_BASE_URL`                        | no              | Default `https://sandbox.dojah.io`                                      |
| `DIDIT_API_KEY`, `DIDIT_WORKFLOW_ID`    | yes (prod)      | Didit sandbox key and a KYC workflow (ID document + liveness)           |
| `KYC_PROVIDER_NIGERIA`                  | no              | Adapter for users in Nigeria: `dojah` (default) or `didit`              |
| `KYC_PROVIDER_INTERNATIONAL`            | no              | Adapter for every other country: `didit` (default) or `dojah`           |
| `KYC_STRICT_NAME_MATCH`                 | no              | Default `true`; set `false` in sandbox, where test IDs have fixed names |
| `EMAIL_PROVIDER`                        | no              | `brevo` or `log` (default)                                              |
| `BREVO_API_KEY`, `EMAIL_FROM`           | with `brevo`    | `EMAIL_FROM` must be a sender verified in Brevo                         |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`         | no              | Creates or updates the admin account at startup                         |
| `SENTRY_DSN`                            | no              | Sentry error tracking; unset sends nothing                              |

The web app has two: `API_URL` (where `/api/*` is forwarded, default `http://localhost:4000`) and the optional
`NEXT_PUBLIC_SENTRY_DSN`, read at build time.

### Sandbox test data

- Dojah: NIN `70123456789`, BVN `22222222222`, OTP `1234`.
- Didit: pick a non-Nigeria country at onboarding, then use any sample document on Didit's sandbox page. Add the
  deployed web URL to the allowed callback domains in the Didit console.
- Monnify: transfer OTP is on by default; ask integration-support@monnify.com to disable it for the sandbox contract,
  otherwise every automatic transfer waits for an emailed OTP.
- Paystack: turn off transfer OTP yourself under Settings → Preferences → Transfer approvals (untick "Confirm
  transfers before sending"). Dedicated accounts use the `test-bank` slug in test mode.
- Point the provider's webhook URL at `<api-url>/api/webhooks/payments` (in Monnify: Developer → Webhook URLs →
  "Transaction completion").

## Tests

```bash
pnpm test     # all workspaces
pnpm lint
pnpm build
```

The API tests run against a real Postgres engine in memory (PGlite) with the real migrations. They cover:

- allocation rules: the brief's example, percentage basis, flooring, skipping, ordering, large salaries;
- ledger: balanced journals, idempotent references, rollback inside a transaction;
- webhooks: signature checks, tamper rejection, redelivery recorded once;
- provider adapters: Monnify and Paystack signatures, event normalisation and transfer/retry handling (HTTP stubbed);
- split execution end to end: one run per pay-in, wallet credits, transfer success, failure refund, reversal refund,
  timeout reconciliation before retry, and manual-run idempotency;
- KYC name matching and run-status rules; shared money parsing and formatting.

## Deployment

- **Database:** create a Neon project and copy its connection string (`?sslmode=require`).
- **API (Render):** New → Blueprint → this repo. `render.yaml` builds the workspace, runs migrations and starts
  `node apps/api/dist/main` with `/health` as the health check. Fill in the secret env vars in the dashboard.
- **Web (Vercel):** import the repo with root directory `apps/web` (settings in `apps/web/vercel.json`) and set
  `API_URL` to the Render URL. Then set the API's `APP_URL` to the Vercel URL.
- **Email (Brevo):** `EMAIL_FROM` must be a sender verified in Brevo. Brevo accepts mail from an unverified sender and
  then drops it, and that only shows in Brevo's logs.
- **Payment provider:** set `PAYMENT_PROVIDER` and point the Monnify or Paystack webhook URL at
  `<render-url>/api/webhooks/payments` (Monnify: the "Transaction completion" URL).

## Decisions and trade-offs

- **Next.js over TanStack Start:** mature, server-rendered landing page, free Vercel hosting, and its rewrites give a
  same-origin API without extra code. NestJS owns the backend, so Start's server functions add nothing here.
- **Postgres queue (pg-boss) over Redis:** jobs commit in the same database as the money they move and one free
  database runs everything. The `JobQueue` port keeps BullMQ a drop-in upgrade.
- **Percentages of the original salary:** a user who says "10%" means 10% of their pay, regardless of rule order.
- **Skip, don't shrink, a fixed rule that doesn't fit:** paying ₦30,000 of a ₦50,000 rent rule is worse than paying
  none and leaving the money in the salary account, where the user can see it.
- **The remainder stays in the salary account** rather than moving to an implicit "rest" wallet.
- **No external bank or card funding:** salary arrives only via the reserved account. The Figma "Link account" step
  became salary-account provisioning.
- **Test pay-ins sign a webhook locally** with the sandbox secret instead of using the provider's dashboard simulator, so an
  admin can trigger them from the app. Each payment adapter only builds this webhook with sandbox keys (Monnify: a
  sandbox base URL; Paystack: an `sk_test_` key), so test pay-ins can't be faked in production.
- **Two payment adapters:** Monnify's reserved accounts match the salary-account brief most directly; Paystack is a
  drop-in alternative whose transfer OTP can be turned off from its dashboard. `PAYMENT_PROVIDER` picks one.
- **Free-tier limits:** Render's free API sleeps after 15 idle minutes, so the first request can take up to a minute.
