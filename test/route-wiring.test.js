import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../index.js", import.meta.url), "utf8");

test("no handler names its request _req while reading req.db", () => {
  const handlers = source.split(/\napp\.(?:get|post|patch|delete)\(/).slice(1);
  for (const handler of handlers) {
    if (/async \(_req,/.test(handler))
      assert.doesNotMatch(handler, /\breq\./, "handler uses req but declares _req");
  }
});

test("stripe webhook raw parser is registered before express.json", () => {
  const raw = source.indexOf("express.raw(");
  const json = source.indexOf("app.use(express.json(");
  assert.ok(raw > -1 && json > -1);
  assert.ok(raw < json, "express.raw must come before express.json");
});

test("webhook only records checkout completion events", () => {
  assert.match(source, /checkout\.session\.completed/);
});
