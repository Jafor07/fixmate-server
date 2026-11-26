# FixMate API

Express API for FixMate, a role-based smart-device and home-appliance repair marketplace. It uses MongoDB with BetterAuth-managed `user` data and exactly three FixMate-owned collections: `services`, `bookings`, and `payments` (four total, counting BetterAuth users; BetterAuth session/account/verification collections are its auth internals).

**Live URL:** Not deployed yet. Configure it after deploying the API.

## Stack and setup

Node.js 20+, Express 5, MongoDB Node driver, BetterAuth-issued sessions exchanged for short-lived HMAC JWT API tokens, Stripe Checkout/webhooks, and ImgBB uploads.

```bash
cp .env.example .env
# Fill MongoDB, client URL, JWT, Stripe test, ImgBB, and seed values.
npm ci
npm run dev
```

Set the same `JWT_SECRET`, Mongo database, and client/API URLs in the client repository. BetterAuth must connect to the same MongoDB database as this API. See the client README for Next.js setup.

## Environment values

`MONGODB_URI`, `MONGODB_DB`, `PORT`, `CLIENT_URL`, `JWT_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `IMGBB_API_KEY`, and `FRONTEND_URL`. `CLIENT_URL` accepts a comma-separated origin list. Keep `.env` local and use `.env.example` as the placeholder template.

## Seed accounts and connected sample data

Set `SEED_ADMIN_EMAIL/PASSWORD`, `SEED_TECH_ONE_EMAIL/PASSWORD`, `SEED_TECH_TWO_EMAIL/PASSWORD`, and `SEED_CUSTOMER_EMAIL/PASSWORD`. Ensure the client and API point to the same database, start the Next.js client, then run:

```bash
npm run seed
```

The script signs the accounts up through BetterAuth, assigns the requested roles in the shared `user` collection, seeds 12 approved services across all categories, and adds requests in requested, in-progress, and completed/unpaid states. It never prints passwords. Use strong unique passwords and rotate demo credentials before any public deployment.

## API overview

All endpoints are under `/api`. Public routes: `GET /services` (server-side `search`, `category`, `mode`, `sort`, `page`, `limit`), `GET /services/:id`, and `GET /health`.

Customer routes (`verifyToken`, `verifyCustomer`): `POST /bookings`, `GET /bookings/my`, `PATCH /bookings/:id/cancel`, `POST /payments/create-checkout-session`, `POST /payments/verify`, and `GET /payments/my`.

Technician routes (`verifyToken`, `verifyTechnician`): `POST /services`, `GET /services/mine`, `PATCH/DELETE /services/:id`, `POST /upload`, `GET /bookings/technician`, and `PATCH /bookings/:id/status`.

Admin routes (`verifyToken`, `verifyAdmin`): `GET /admin/users`, `PATCH /admin/users/:id/role`, `GET /admin/services`, `PATCH /admin/services/:id/approval`, `GET /admin/bookings`, and `GET /admin/payments`. Authenticated profile route: `PATCH /users/profile`.

Missing/invalid API tokens receive 401; wrong roles receive 403. Booking reads and mutations are scoped to the session email. Job states can only advance through the allowed transitions. Checkout requires the owning customer, completed job, unpaid state, and positive final amount. Stripe webhooks verify the signature and use a unique Checkout Session ID to prevent duplicate payment records.

## Stripe test webhook

Configure the Stripe CLI or Dashboard test endpoint as `https://<api-host>/api/payments/webhook` and set the endpoint signing secret in `STRIPE_WEBHOOK_SECRET`. Local forwarding example: `stripe listen --forward-to localhost:5000/api/payments/webhook`.

## Commands

```bash
npm run dev
npm start
npm test
npm run seed
```

## Deployment

Deploy on a Node host with persistent environment variables and network access to MongoDB, Stripe, and ImgBB. Set `CLIENT_URL` to the exact production frontend origin(s), configure the Stripe test webhook, and use a cryptographically random shared JWT secret. Verify `/api/health` and test protected routes from a signed-in client.

## Repository

https://github.com/Jafor07/fixmate-server
