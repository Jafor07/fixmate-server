# FixMate Server

Express API for FixMate, a repair-service booking platform for smart devices and home appliances. Customers request repairs, technicians manage services and job status, admins review listings, and customers pay through Stripe Checkout after a job is completed.

**Live API:** https://fixmate-server-kappa.vercel.app
**Live client:** https://fixmate-client-eta-gold.vercel.app
**Health check:** `GET /api/health` returns HTTP 200 with `{"name":"FixMate API","status":"ok"}`.

## Test credentials

| Role | Email | Password |
| --- | --- | --- |
| Technician 1 | `technician.one@example.test` | `Tech1234` |
| Technician 2 | `technician.two@example.test` | `Tech4321` |
| Customer | `customer@example.test` | `Customer1234` |

Stripe test card: `4242 4242 4242 4242`, any future expiry, any CVC.

## Stack and packages

- Node.js 20+ and Express 5 provide the HTTP API and route middleware.
- MongoDB Node.js driver stores BetterAuth users plus FixMate services, bookings, and payments.
- Stripe creates Checkout sessions and verifies signed webhook events.
- ImgBB stores service and profile images.
- `dotenv` loads local environment settings for development and seed scripts.
- `cors` restricts browser requests to the configured client origins.

Direct runtime packages in `package.json`:

| Package | Purpose |
| --- | --- |
| `cors` | CORS policy and preflight responses |
| `dotenv` | Local environment configuration |
| `express` | HTTP routes and middleware |
| `mongodb` | MongoDB connection, collections and indexes |
| `stripe` | Checkout and webhook verification |

The server uses only four application data collections: BetterAuth `user`, and FixMate `services`, `bookings`, and `payments`. BetterAuth also manages its own authentication support collections in the client.

## Local setup

1. Install Node.js 20 or newer and MongoDB Atlas or a local MongoDB instance.
2. Copy `.env.example` to `.env` and set the values described below. Never use real Stripe keys in a public repo.
3. Install dependencies and start the API:

   ```bash
   npm ci
   npm run dev
   ```

4. Start the client with the same `MONGODB_URI`, `MONGODB_DB`, and `JWT_SECRET`; BetterAuth and this API must use the same Mongo database.
5. Check `http://localhost:5000/api/health` for the process health response.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `MONGODB_DB` | Shared database name; defaults to `fixmate` |
| `PORT` | Local HTTP port; defaults to `5000` |
| `CLIENT_URL` | Comma-separated allowed client origins and Checkout return origin |
| `JWT_SECRET` | Shared secret used to sign and verify short-lived API tokens |
| `STRIPE_SECRET_KEY` | Stripe test or live secret key |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the configured Stripe webhook endpoint |
| `IMGBB_API_KEY` | ImgBB image-upload key |
| `MONGODB_URI_PUBLIC`, `_CUSTOMER`, `_TECHNICIAN`, `_ADMIN`, `_SYSTEM` | Per-identity MongoDB URIs used when `DB_RBAC=on`; each scoped to its role's collections/actions in `db/rbac-policy.js` |
| `MONGODB_URI_SEED` | URI used by seed/bootstrap scripts (falls back to `MONGODB_URI`) |
| `DB_RBAC` | `on` to enforce per-identity DB access; `off` (default) shares `MONGODB_URI` across all identities |
| `DB_RBAC_STRICT` | `true` to fail startup when any `DB_RBAC=on` identity URI is missing; otherwise warns and falls back to `MONGODB_URI` |
| `FRONTEND_URL` | Client origin used by the seed script to create BetterAuth users |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` | Seed admin account values |
| `SEED_TECH_ONE_EMAIL`, `SEED_TECH_ONE_PASSWORD` | First seed technician values |
| `SEED_TECH_TWO_EMAIL`, `SEED_TECH_TWO_PASSWORD` | Second seed technician values |
| `SEED_CUSTOMER_EMAIL`, `SEED_CUSTOMER_PASSWORD` | Seed customer values |

The `.env.example` contains placeholder values only. Keep `.env` local and configure production values in the hosting provider’s environment settings.

## Seed accounts and data

Set the four `SEED_*_EMAIL` and `SEED_*_PASSWORD` pairs to test accounts you control. Start the client and API against the shared database, then run:

```bash
npm run seed
```

The idempotent script creates or reuses two technicians, one admin, and one customer; adds 12 approved services spanning all seven categories; and creates connected booking examples for requested, accepted, in-progress, completed/unpaid, completed/paid, rejected, and cancelled. The paid example includes a matching payment document with a unique demo Stripe session ID. Passwords are never printed.

**Test credentials (demo data only):**

| Role | Email | Password |
| --- | --- | --- |
| Technician 1 | `technician.one@example.test` | `Tech1234` |
| Technician 2 | `technician.two@example.test` | `Tech4321` |
| Customer | `customer@example.test` | `Customer1234` |

Stripe test card: `4242 4242 4242 4242`, any future expiry, any CVC.

## API overview

All endpoints are under `/api`. Public routes include `GET /services` (search, category, mode, sort, page and limit), `GET /services/:id`, and `GET /health`.

Customer routes require a valid customer token: create and list bookings, cancel a still-requested booking, create a Stripe Checkout session, verify a payment, and list payment history. Technician routes manage owned services and bookings. Admin routes manage user roles, review services, and list bookings and payments. Authenticated profile updates and image upload require a valid API token.

The service approval and booking status pipelines are enforced by the API. A customer can cancel only a requested booking. A technician can accept or reject a request, move accepted work to in-progress, and complete in-progress work with a positive final amount. Checkout requires the owning customer and a completed, unpaid booking. Payment records are idempotent and unique by both Stripe session and booking.

## Stripe test webhook

In Stripe test mode, add this endpoint:

```text
https://<deployed-server-host>/api/payments/webhook
```

Subscribe to `checkout.session.completed`. Copy the endpoint’s signing secret into the server’s `STRIPE_WEBHOOK_SECRET` environment setting. For local development, use `stripe listen --forward-to localhost:5000/api/payments/webhook` and set the CLI signing secret locally.

## Commands

```bash
npm run dev
npm start
npm test
npm run seed
npm run rbac:generate   # writes infra/mongodb/* from db/rbac-policy.js (set MONGODB_URI_* first)
npm run db:bootstrap    # idempotently creates collections and indexes
npm run rbac:verify     # checks POLICY against the expected matrix
```

Tests cover token roles, service validation and approval resets, booking validation and transitions, payment eligibility and idempotent payment recording, and profile validation. MongoDB, Stripe, and ImgBB integration still require configured services and credentials.

## Vercel deployment

Deploy this repository as a Node.js project. The exported Express app avoids calling `listen()` when `VERCEL=1`, and MongoDB connects lazily on the first database-backed request so a missing database does not prevent the function from loading. Configure all required values in Vercel, including `CLIENT_URL` with the production client origin and `MONGODB_URI` with an Atlas URI. Check `/api/health`, then test sign-in, service listing, booking, and Stripe test checkout. Configure the Stripe webhook above after the server URL is confirmed.

## Repository

https://github.com/Jafor07/fixmate-server
