import test from "node:test";
import assert from "node:assert/strict";
import { resolveClientUri, rbacMode } from "../db/connections.js";

const IDENTITY_ENVS = [
  "MONGODB_URI_PUBLIC",
  "MONGODB_URI_CUSTOMER",
  "MONGODB_URI_TECHNICIAN",
  "MONGODB_URI_ADMIN",
  "MONGODB_URI_SYSTEM",
  "MONGODB_URI_SEED",
];

function withEnv(updates, fn) {
  const previous = {};
  for (const key of Object.keys(updates)) {
    previous[key] = process.env[key];
    if (updates[key] === undefined) delete process.env[key];
    else process.env[key] = updates[key];
  }
  try {
    return fn();
  } finally {
    for (const key of Object.keys(previous)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

function clearIdentityUris() {
  for (const key of IDENTITY_ENVS) delete process.env[key];
}

test("rbacMode is off when identity URIs are absent", () => {
  const mode = withEnv(
    { DB_RBAC: undefined },
    () => {
      return rbacMode();
    },
  );
  assert.equal(mode, "off");
});

test("DB_RBAC=off resolves every identity to MONGODB_URI", () => {
  const uris = withEnv(
    {
      DB_RBAC: "off",
      MONGODB_URI: "mongodb://127.0.0.1:27017/fixmate",
    },
    () => {
      return {
        public: resolveClientUri("public"),
        customer: resolveClientUri("customer"),
        technician: resolveClientUri("technician"),
        admin: resolveClientUri("admin"),
        system: resolveClientUri("system"),
      };
    },
  );
  for (const uri of Object.values(uris)) {
    assert.equal(uri, "mongodb://127.0.0.1:27017/fixmate");
  }
});

test("DB_RBAC=on resolves each identity to its own URI", () => {
  const uris = withEnv(
    {
      DB_RBAC: "on",
      MONGODB_URI_PUBLIC: "mongodb://pub/fixmate",
      MONGODB_URI_CUSTOMER: "mongodb://cus/fixmate",
      MONGODB_URI_TECHNICIAN: "mongodb://tec/fixmate",
      MONGODB_URI_ADMIN: "mongodb://adm/fixmate",
      MONGODB_URI_SYSTEM: "mongodb://sys/fixmate",
    },
    () => {
      return {
        public: resolveClientUri("public"),
        customer: resolveClientUri("customer"),
        technician: resolveClientUri("technician"),
        admin: resolveClientUri("admin"),
        system: resolveClientUri("system"),
      };
    },
  );
  assert.equal(uris.public, "mongodb://pub/fixmate");
  assert.equal(uris.customer, "mongodb://cus/fixmate");
  assert.equal(uris.technician, "mongodb://tec/fixmate");
  assert.equal(uris.admin, "mongodb://adm/fixmate");
  assert.equal(uris.system, "mongodb://sys/fixmate");
});

test("DB_RBAC=on strict throws when an identity URI is missing", () => {
  assert.throws(
    () =>
      withEnv(
        {
          DB_RBAC: "on",
          DB_RBAC_STRICT: "true",
          MONGODB_URI_PUBLIC: "mongodb://pub/fixmate",
          MONGODB_URI_CUSTOMER: "mongodb://cus/fixmate",
          MONGODB_URI_TECHNICIAN: "mongodb://tec/fixmate",
          MONGODB_URI_ADMIN: "mongodb://adm/fixmate",
          // MONGODB_URI_SYSTEM deliberately missing
        },
        () => {
          clearIdentityUris();
          resolveClientUri("system");
        },
      ),
    /Missing MONGODB_URI_SYSTEM/,
  );
});

test("DB_RBAC=on non-strict falls back to MONGODB_URI when a URI is missing", () => {
  const uri = withEnv(
    {
      DB_RBAC: "on",
      DB_RBAC_STRICT: undefined,
      MONGODB_URI: "mongodb://127.0.0.1:27017/fixmate",
      MONGODB_URI_PUBLIC: "mongodb://pub/fixmate",
      // MONGODB_URI_CUSTOMER deliberately missing
    },
    () => {
      return resolveClientUri("customer");
    },
  );
  assert.equal(uri, "mongodb://127.0.0.1:27017/fixmate");
});
