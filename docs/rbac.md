# MongoDB RBAC — FixMate server

Least-privilege database access for FixMate, enforced per request by database
identity. Each Express role maps 1:1 to a MongoDB identity whose URI is scoped
to that role's collections and actions.

## Identities

| identity | Express role | owns |
|---|---|---|
| `public` | unauthenticated | read `services`, `user` |
| `customer` | customer | `services` find; `bookings` find/insert/update; `payments` find; `user` find/update |
| `technician` | technician | `services` find/insert/update/remove; `bookings` find/update; `user` find/update |
| `admin` | admin | `services` find/update; `bookings` find; `payments` find; `user` find/update |
| `system` | Stripe webhook, payment recording, index startup, `/api/stats` | `services` find/createIndex; `bookings` find/update/createIndex; `payments` find/insert/createIndex |
| `auth` | BetterAuth (client app) | `user` find/insert/update; `session`/`account`/`verification` full CRUD |
| `seed` | seed scripts only (never deployed) | built-in readWrite + dbAdmin |

## Policy source

`db/rbac-policy.js` is the static, dependency-free source of truth:

- `POLICY[identity][collection]` = granted actions (`find`, `insert`, `update`, `remove`, `createIndex`).
- `METHOD_ACTIONS` maps driver methods to actions (reads → `find`, writes → `insert`/`update`/`remove`, indexes → `createIndex`).
- Default deny: anything not listed is denied.

This is collection/action-level only. Row-level ownership (`technicianEmail === req.user.email`), field whitelists, and role escalation remain app-level.

## Connections (`db/connections.js`)

One memoized `MongoClient` per identity. `maxPoolSize: 3`, `minPoolSize: 0`. URIs/passwords never logged.

- `DB_RBAC=off` (default): every identity shares `MONGODB_URI`; behavior unchanged.
- `DB_RBAC=on`: each identity uses `MONGODB_URI_PUBLIC` / `_CUSTOMER` / `_TECHNICIAN` / `_ADMIN` / `_SYSTEM`. Scripts use `MONGODB_URI_SEED`.
- `DB_RBAC_STRICT=true`: startup throws when any identity URI is missing (fail-closed). Without strict, missing URIs warn and fall back to `MONGODB_URI`.

Only `db/connections.js` (plus scripts) calls `new MongoClient` / `.db(`. `index.js` uses `req.db` (Proxy-guarded collections) and `getDb("system")` for webhook/payment/stats.

## Access layer (`db/access.js`)

`getCollections(identity)` returns Proxy-wrapped `{users, services, bookings, payments}`. Every driver call is checked against `POLICY`; ungranted calls throw `DbPermissionError` (generic "Database permission denied", mapped to 500 — nothing leaked).

## Provisioning

- `scripts/rbac/generate.js` (`npm run rbac:generate`) — writes `infra/mongodb/atlas-setup.sh` and `infra/mongodb/mongosh-setup.js` from `POLICY`. Passwords come from env vars only. `atlas`/`mongosh` CLIs are not installed here, so confirm flags before running.
- `scripts/db-bootstrap.js` (`npm run db:bootstrap`) — seed identity, idempotently creates the 4 own collections + `session`/`account`/`verification` + indexes.
- `scripts/verify-rbac.js` (`npm run rbac:verify`) — pass/fail table vs `POLICY`, falls back to safe probes, exits non-zero on mismatch. Cannot run without a cluster.

## Rotation

Rotate each `MONGODB_URI_*` independently; redeploy picks up new URIs on restart. Rollback: `DB_RBAC=off` restores single-URI behavior.

## Environment variables

Add to server `.env` (values from your provisioned identities, never committed):

```
MONGODB_URI_PUBLIC=...
MONGODB_URI_CUSTOMER=...
MONGODB_URI_TECHNICIAN=...
MONGODB_URI_ADMIN=...
MONGODB_URI_SYSTEM=...
MONGODB_URI_SEED=...
DB_RBAC=on
DB_RBAC_STRICT=true
```

See `.env.example` for placeholders and `Last verified: TODO`.
