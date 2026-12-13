// Per-identity MongoDB connections.
//
// This is the ONLY place in the server (and its scripts) allowed to call
// `new MongoClient`. One client is lazily created and memoized per database
// identity. With DB_RBAC=off every identity shares the single legacy
// MONGODB_URI so behavior is unchanged. With DB_RBAC=on each identity uses its
// own URI so the database itself enforces least privilege.
//
// URIs and passwords are never logged.

import { MongoClient } from 'mongodb';

const DB_NAME = process.env.MONGODB_DB || 'fixmate';

const IDENTITY_ENVS = {
  public: 'MONGODB_URI_PUBLIC',
  customer: 'MONGODB_URI_CUSTOMER',
  technician: 'MONGODB_URI_TECHNICIAN',
  admin: 'MONGODB_URI_ADMIN',
  system: 'MONGODB_URI_SYSTEM',
  seed: 'MONGODB_URI_SEED',
};

function legacyUri() {
  return process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
}

const CLIENT_OPTIONS = { maxPoolSize: 3, minPoolSize: 0 };

const clients = new Map();
let legacyClient = null;
let ready = false;

function isRbacOn() {
  return process.env.DB_RBAC === 'on';
}

function isStrict() {
  return process.env.DB_RBAC_STRICT === 'true';
}

function uriFor(identity) {
  const env = IDENTITY_ENVS[identity];
  if (!env) throw new Error(`Unknown database identity: ${identity}`);
  return process.env[env];
}

function missingIdentityUris() {
  return Object.values(IDENTITY_ENVS).filter((env) => !process.env[env]);
}

export function rbacMode() {
  if (isRbacOn()) return 'on';
  const missing = missingIdentityUris();
  if (missing.length > 0) {
    console.warn(
      '[fixmate] DB_RBAC is off: identity URIs not set (' +
        missing.join(', ') +
        '). All requests use MONGODB_URI.',
    );
  }
  return 'off';
}

// Validate configuration at startup. Throws in strict mode when any identity
// URI is missing; otherwise warns and falls back to MONGODB_URI.
export function validateRbacConfig() {
  const mode = rbacMode();
  if (mode === 'off') {
    ready = true;
    return { mode, legacy: true };
  }
  const missing = missingIdentityUris();
  if (missing.length > 0) {
    const message = `DB_RBAC=on but missing identity URIs: ${missing.join(', ')}`;
    if (isStrict()) {
      throw new Error(message);
    }
    console.warn(`[fixmate] ${message}. Falling back to MONGODB_URI.`);
  }
  ready = true;
  return { mode: 'on', legacy: false };
}

function clientUri(identity) {
  return resolveClientUri(identity);
}

// Pure URI resolution for an identity, depending only on process.env at call
// time. Exported so configuration can be tested without creating clients.
export function resolveClientUri(identity) {
  if (!isRbacOn()) return legacyUri();
  const uri = uriFor(identity);
  if (!uri) {
    if (isStrict()) {
      throw new Error(`Missing MONGODB_URI_${identity.toUpperCase()}`);
    }
    return legacyUri();
  }
  return uri;
}

export function getClient(identity) {
  if (!isRbacOn()) {
    if (!legacyClient) {
      legacyClient = new MongoClient(legacyUri(), CLIENT_OPTIONS);
    }
    return legacyClient;
  }
  if (clients.has(identity)) return clients.get(identity);
  const client = new MongoClient(clientUri(identity), CLIENT_OPTIONS);
  clients.set(identity, client);
  return client;
}

let dbCache = new Map();

export function getDb(identity) {
  if (dbCache.has(identity)) return dbCache.get(identity);
  const client = getClient(identity);
  const db = client.db(DB_NAME);
  dbCache.set(identity, db);
  return db;
}

export function isReady() {
  return ready;
}

// Close all memoized clients (useful in tests and short-lived processes).
export async function closeAll() {
  for (const client of clients.values()) await client.close().catch(() => {});
  clients.clear();
  if (legacyClient) {
    await legacyClient.close().catch(() => {});
    legacyClient = null;
  }
  dbCache.clear();
  ready = false;
}
