import test from "node:test";
import assert from "node:assert/strict";
import {
  POLICY,
  METHOD_ACTIONS,
  ACTIONS,
  granted,
  collectionActions,
  identities,
} from "../db/rbac-policy.js";

test("POLICY contains every required identity", () => {
  assert.deepEqual(
    [...identities()].sort(),
    ["admin", "auth", "customer", "public", "system", "technician"].sort(),
  );
});

test("METHOD_ACTIONS maps read methods to find", () => {
  for (const method of [
    "find",
    "findOne",
    "countDocuments",
    "aggregate",
    "distinct",
  ]) {
    assert.equal(METHOD_ACTIONS[method], "find");
  }
  assert.ok(ACTIONS.has("find"));
  assert.ok(ACTIONS.has("insert"));
  assert.ok(ACTIONS.has("update"));
  assert.ok(ACTIONS.has("remove"));
  assert.ok(ACTIONS.has("createIndex"));
});

test("METHOD_ACTIONS maps write and index methods", () => {
  assert.equal(METHOD_ACTIONS.insertOne, "insert");
  assert.equal(METHOD_ACTIONS.insertMany, "insert");
  assert.equal(METHOD_ACTIONS.updateOne, "update");
  assert.equal(METHOD_ACTIONS.updateMany, "update");
  assert.equal(METHOD_ACTIONS.findOneAndUpdate, "update");
  assert.equal(METHOD_ACTIONS.replaceOne, "update");
  assert.equal(METHOD_ACTIONS.deleteOne, "remove");
  assert.equal(METHOD_ACTIONS.deleteMany, "remove");
  assert.equal(METHOD_ACTIONS.createIndex, "createIndex");
});

test("public can read services and user only", () => {
  assert.equal(granted("public", "services", "find"), true);
  assert.equal(granted("public", "user", "find"), true);
  assert.equal(granted("public", "bookings", "find"), false);
  assert.equal(granted("public", "payments", "find"), false);
  assert.equal(granted("public", "services", "insert"), false);
});

test("customer matrix", () => {
  assert.equal(granted("customer", "services", "find"), true);
  assert.equal(granted("customer", "bookings", "find"), true);
  assert.equal(granted("customer", "bookings", "insert"), true);
  assert.equal(granted("customer", "bookings", "update"), true);
  assert.equal(granted("customer", "bookings", "remove"), false);
  assert.equal(granted("customer", "payments", "find"), true);
  assert.equal(granted("customer", "payments", "insert"), false);
  assert.equal(granted("customer", "payments", "remove"), false);
  assert.equal(granted("customer", "user", "find"), true);
  assert.equal(granted("customer", "user", "update"), true);
});

test("technician can insert/update/remove services but not payments", () => {
  assert.equal(granted("technician", "services", "find"), true);
  assert.equal(granted("technician", "services", "insert"), true);
  assert.equal(granted("technician", "services", "update"), true);
  assert.equal(granted("technician", "services", "remove"), true);
  assert.equal(granted("technician", "bookings", "find"), true);
  assert.equal(granted("technician", "bookings", "update"), true);
  assert.equal(granted("technician", "bookings", "insert"), false);
  assert.equal(granted("technician", "bookings", "remove"), false);
  assert.equal(granted("technician", "payments", "find"), false);
  assert.equal(granted("technician", "user", "find"), true);
  assert.equal(granted("technician", "user", "update"), true);
});

test("admin can read and update services/user, read bookings/payments", () => {
  assert.equal(granted("admin", "services", "find"), true);
  assert.equal(granted("admin", "services", "update"), true);
  assert.equal(granted("admin", "services", "remove"), false);
  assert.equal(granted("admin", "bookings", "find"), true);
  assert.equal(granted("admin", "bookings", "update"), false);
  assert.equal(granted("admin", "payments", "find"), true);
  assert.equal(granted("admin", "payments", "insert"), false);
  assert.equal(granted("admin", "payments", "remove"), false);
  assert.equal(granted("admin", "user", "find"), true);
  assert.equal(granted("admin", "user", "update"), true);
});

test("system can createIndex and record payments but not touch user", () => {
  assert.equal(granted("system", "services", "find"), true);
  assert.equal(granted("system", "services", "createIndex"), true);
  assert.equal(granted("system", "bookings", "find"), true);
  assert.equal(granted("system", "bookings", "update"), true);
  assert.equal(granted("system", "bookings", "createIndex"), true);
  assert.equal(granted("system", "bookings", "insert"), false);
  assert.equal(granted("system", "payments", "find"), true);
  assert.equal(granted("system", "payments", "insert"), true);
  assert.equal(granted("system", "payments", "createIndex"), true);
  assert.equal(granted("system", "payments", "update"), false);
  assert.equal(granted("system", "user", "find"), false);
  assert.equal(granted("system", "user", "insert"), false);
  assert.equal(granted("system", "user", "update"), false);
});

test("auth owns user/session/account/verification with full CRUD", () => {
  assert.equal(granted("auth", "user", "find"), true);
  assert.equal(granted("auth", "user", "insert"), true);
  assert.equal(granted("auth", "user", "update"), true);
  assert.equal(granted("auth", "user", "remove"), false);
  for (const collection of ["session", "account", "verification"]) {
    for (const action of ["find", "insert", "update", "remove"]) {
      assert.equal(granted("auth", collection, action), true);
    }
  }
});

test("collectionActions returns the granted actions for an identity", () => {
  assert.deepEqual(
    [...collectionActions("customer", "bookings")].sort(),
    ["find", "insert", "update"].sort(),
  );
  assert.deepEqual(collectionActions("customer", "payments"), ["find"]);
  assert.deepEqual(collectionActions("nobody", "services"), []);
});

test("default deny for unknown identity, collection, or action", () => {
  assert.equal(granted("nobody", "services", "find"), false);
  assert.equal(granted("customer", "services", "remove"), false);
  assert.equal(granted("customer", "services", "createIndex"), false);
  assert.equal(granted("admin", "services", "insert"), false);
  assert.equal(granted("public", "bookings", "find"), false);
});
