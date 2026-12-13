// Fail-fast collection access layer.
//
// `getCollections(identity)` returns { users, services, bookings, payments }
// where each collection is a Proxy guard. Every driver method is looked up in
// METHOD_ACTIONS and the call is rejected with DbPermissionError when the
// identity's policy (rbac-policy.js) lacks the action for that collection.
//
// This mirrors the real MongoDB grants so the app fails fast instead of
// receiving an opaque authorization error from the server. DbPermissionError
// is intentionally generic: Express maps it to a generic 500/403 and never
// leaks policy details to the client.

import { getDb } from './connections.js';
import { POLICY, METHOD_ACTIONS } from './rbac-policy.js';

export class DbPermissionError extends Error {
  constructor(identity, collection, action) {
    super('Database permission denied');
    this.name = 'DbPermissionError';
    this.identity = identity;
    this.collection = collection;
    this.action = action;
    this.code = 'DB_PERMISSION_DENIED';
  }
}

function allowed(identity, collection, action) {
  return Boolean(
    POLICY[identity]?.[collection]?.includes(action),
  );
}

function wrapCollection(collection, identity, collectionName) {
  return new Proxy(collection, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value !== 'function') return value;
      return function guarded(...args) {
        const action = METHOD_ACTIONS[prop];
        if (action !== undefined && !allowed(identity, collectionName, action)) {
          throw new DbPermissionError(identity, collectionName, action);
        }
        return value.apply(target, args);
      };
    },
  });
}

export { wrapCollection };

export function getCollections(identity) {
  const db = getDb(identity);
  return {
    users: wrapCollection(db.collection('user'), identity, 'user'),
    services: wrapCollection(
      db.collection('services'),
      identity,
      'services',
    ),
    bookings: wrapCollection(db.collection('bookings'), identity, 'bookings'),
    payments: wrapCollection(db.collection('payments'), identity, 'payments'),
  };
}
