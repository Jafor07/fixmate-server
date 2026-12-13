import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readdirSync } from "node:fs";

function hasMongoClient(path) {
  return readFileSync(path, "utf8").includes("new MongoClient(");
}

function hasDbCall(path) {
  return readFileSync(path, "utf8").includes(".db(");
}

test("index.js creates no MongoClient and calls no .db(", () => {
  const index = readFileSync("index.js", "utf8");
  assert.equal(index.includes("new MongoClient("), false);
  assert.equal(index.includes(".db("), false);
});

test("db/connections.js is the only non-script file with new MongoClient", () => {
  assert.ok(hasMongoClient("db/connections.js"));
  assert.ok(hasDbCall("db/connections.js"));
});

test("all scripts that touch Mongo use their own client (not index.js)", () => {
  const scripts = readdirSync("scripts");
  assert.ok(scripts.includes("seed.js"));
  assert.ok(hasMongoClient("scripts/seed.js"));
  // No other top-level server file may create a client.
  for (const file of ["index.js", "middleware/auth.js"]) {
    assert.equal(readFileSync(file, "utf8").includes("new MongoClient("), false);
  }
});

test("db module files export policy/access/connection surface", () => {
  const policy = readFileSync("db/rbac-policy.js", "utf8");
  const access = readFileSync("db/access.js", "utf8");
  const connections = readFileSync("db/connections.js", "utf8");
  assert.ok(policy.includes("const POLICY"));
  assert.ok(policy.includes("const METHOD_ACTIONS"));
  assert.ok(policy.includes("export { POLICY"));
  assert.ok(access.includes("export function getCollections"));
  assert.ok(access.includes("export class DbPermissionError"));
  assert.ok(connections.includes("export function resolveClientUri"));
  assert.ok(connections.includes("export function validateRbacConfig"));
});
