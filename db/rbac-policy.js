// Role-based access control policy for FixMate's MongoDB layer.
//
// This file is the single source of truth for what each database identity may
// do on each collection. It is intentionally static and dependency-free so it
// can be tested without a database and used to generate provisioning scripts.
//
// Identities map 1:1 to the Express roles the server chooses per request:
//   public   -> unauthenticated API callers
//   customer -> verified customer role
//   technician -> verified technician role
//   admin -> verified admin role
//   system   -> Stripe webhook, payment recording, index startup, /api/stats
//   auth     -> BetterAuth (client app), owns user/session/account/verification
//   seed     -> scripts only (never deployed), built-in readWrite + dbAdmin
//
// Actions are collection- and action-level only. They cannot enforce "own rows
// only" or field-level rules; that remains app-level (ownership filters,
// profile whitelist, admin-only role route, BetterAuth allowed roles).
//
// Default: any action/collection not listed here is denied.

const POLICY = Object.freeze({
  public: {
    services: ['find'],
    user: ['find'],
  },
  customer: {
    services: ['find'],
    bookings: ['find', 'insert', 'update'],
    payments: ['find'],
    user: ['find', 'update'],
  },
  technician: {
    services: ['find', 'insert', 'update', 'remove'],
    bookings: ['find', 'update'],
    user: ['find', 'update'],
  },
  admin: {
    services: ['find', 'update'],
    bookings: ['find'],
    payments: ['find'],
    user: ['find', 'update'],
  },
  system: {
    services: ['find', 'createIndex'],
    bookings: ['find', 'update', 'createIndex'],
    payments: ['find', 'insert', 'createIndex'],
  },
  auth: {
    user: ['find', 'insert', 'update'],
    session: ['find', 'insert', 'update', 'remove'],
    account: ['find', 'insert', 'update', 'remove'],
    verification: ['find', 'insert', 'update', 'remove'],
  },
});

// Map MongoDB driver collection methods to RBAC actions. Reads map to `find`,
// writes to `insert`/`update`/`remove`, index management to `createIndex`.
const METHOD_ACTIONS = Object.freeze({
  find: 'find',
  findOne: 'find',
  countDocuments: 'find',
  aggregate: 'find',
  distinct: 'find',
  insertOne: 'insert',
  insertMany: 'insert',
  updateOne: 'update',
  updateMany: 'update',
  findOneAndUpdate: 'update',
  findOneAndReplace: 'update',
  replaceOne: 'update',
  deleteOne: 'remove',
  deleteMany: 'remove',
  createIndex: 'createIndex',
  createIndexes: 'createIndex',
  listCollections: 'find',
  listIndexes: 'find',
});

const ACTIONS = new Set(
  Object.values(METHOD_ACTIONS),
);

export { POLICY, METHOD_ACTIONS, ACTIONS };

export function isKnownAction(action) {
  return ACTIONS.has(action);
}

export function granted(identity, collection, action) {
  return Boolean(
    POLICY[identity]?.[collection]?.includes(action),
  );
}

export function collectionActions(identity, collection) {
  return POLICY[identity]?.[collection] || [];
}

export function identities() {
  return Object.keys(POLICY);
}

export function collectionsFor(identity) {
  return Object.keys(POLICY[identity] || {});
}
