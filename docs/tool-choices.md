# Tool choices

Every tool below is free at this project's scale. The rule for picking was: the most boring option that does the job
well, with a sandbox that behaves like production, and no lock-in the code cannot route around.

## Languages and frameworks

| Tool | Used for | Why |
| --- | --- | --- |
| **TypeScript** | Everything | One language across web, API and shared code. Shared Zod schemas give the same validation on both sides and catch contract drift at compile time. |
| **pnpm workspaces** | Monorepo | Fast, strict about undeclared dependencies, and needs no extra build tool. `apps/web`, `apps/api` and `packages/shared` share one repo and one lockfile. |
| **Next.js 16 (App Router)** | Web app | Mature, renders the landing page on the server, deploys free on Vercel, and its rewrites put the API on the same origin so session cookies stay first-party. Chosen over TanStack Start because NestJS already owns the backend, so Start's server functions would duplicate it, and Next.js has the larger ecosystem and a more stable deployment story. |
| **React 19 + TanStack Query** | UI state | Query handles caching, polling (split runs, test pay-ins) and invalidation, so components stay simple. |
| **Tailwind CSS 4** | Styling | Maps directly onto the Figma tokens (blue `#33A7F5`, red, green, orange, gray scale) without a custom CSS framework. |
| **React Hook Form + Zod** | Forms | Uncontrolled inputs keep forms fast; the same Zod schemas validate on the API. |
| **NestJS 12** | API | Modules, guards and dependency injection fit a money system: auth, KYC and role checks are guards, and providers are injected by interface, which is what makes them swappable. Built-in OpenAPI, throttling, CSRF protection and health checks. |
| **Drizzle ORM** | Database access | Typed and SQL-shaped, with no runtime query engine. Money columns are explicit `bigint`, transactions are plain, and migrations are readable SQL files. Chosen over Prisma for its thinner runtime and closer control over SQL. |
| **Zod 4** | Validation | One schema per payload, shared by web and API. |
| **Vitest + PGlite** | Tests | Vitest is fast and ESM-native. PGlite runs real Postgres in memory with the real migrations, so ledger and split tests hit real constraints and transactions without Docker. |
| **oxlint, ESLint, Prettier** | Code quality | oxlint is fast and type-aware for the API; Next's ESLint config for the web. |

## Data and jobs

| Tool | Used for | Why |
| --- | --- | --- |
| **PostgreSQL 17** | System of record | Transactions, unique constraints and `bigint` are what a ledger needs: unique journal references and one split run per pay-in are enforced by the database. |
| **pg-boss** | Background jobs | The queue lives in the same Postgres, so there is no Redis to host and jobs are durable. Runs split jobs, transfer jobs, the pay-in sweep and the reconciler. It sits behind the `JobQueue` interface, so moving to BullMQ later is one new adapter and one env value. |
| **Docker Compose** | Local Postgres | One command for a local database that matches production. |

## Integrations (sandboxes)

| Tool | Used for | Why |
| --- | --- | --- |
| **Monnify (sandbox)** | Salary accounts, bank list, account-name lookup, transfers, webhooks | Nigerian provider whose reserved (dedicated) accounts are exactly the salary account the brief needs, plus disbursements and signed webhooks in one API. Its sandbox mirrors the live API. Behind `PaymentProvider`, so Paystack or Flutterwave could replace it. |
| **Dojah (sandbox)** | BVN/NIN lookup and selfie liveness | Both Nigerian ID checks and liveness in one sandbox with documented test identities. Behind `KycProvider`, so Smile ID or Prembly could replace it. |
| **Brevo** | Transactional email | Generous free tier, simple REST API, verified senders. Behind `EmailProvider`; a `log` adapter prints emails in local development. |

## Hosting

| Tool | Used for | Why |
| --- | --- | --- |
| **Vercel** | Web app | Native Next.js host with a free tier and preview deployments. |
| **Render** | API | Free Node web service with a `render.yaml` blueprint and health checks. A long-running process suits NestJS and the pg-boss workers, which serverless functions do not. Trade-off: the free instance sleeps when idle. |
| **Neon** | Postgres | Free serverless Postgres with TLS and no credit card. Standard Postgres, so any host can replace it. |
| **GitHub** | Code and history | Public repository required by the brief. |

## What I chose not to use

- **Redis/BullMQ now:** an extra service to host for no gain at this scale; the interface keeps it one adapter away.
- **Prisma:** heavier runtime and less direct SQL control for ledger queries.
- **JWTs in the browser:** database sessions in an HttpOnly cookie are simpler to revoke (password reset signs out everywhere).
- **Microservices:** one modular NestJS app is easier to run, test and reason about; the modules are the seams if it ever needs splitting.
