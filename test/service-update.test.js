import test from "node:test";
import assert from "node:assert/strict";
import { prepareServiceUpdate } from "../domain/service-update.js";

test("availability-only service edits preserve the current review status", () => {
  const now = new Date("2026-01-01T00:00:00Z");
  const result = prepareServiceUpdate({ isAvailable: false }, now);
  assert.equal(result.error, null);
  assert.deepEqual(result.update, { isAvailable: false, updatedAt: now });
});

test("service content edits return to pending review", () => {
  const result = prepareServiceUpdate({ title: "New repair title" });
  assert.equal(result.error, null);
  assert.equal(result.update.approvalStatus, "pending");
});

test("unchanged service content does not reset approval during another edit", () => {
  const result = prepareServiceUpdate(
    { title: "Existing repair title", isAvailable: false },
    new Date(),
    { title: "Existing repair title", approvalStatus: "approved" },
  );
  assert.equal(result.error, null);
  assert.equal("approvalStatus" in result.update, false);
});

test("empty or invalid service edits are rejected", () => {
  assert.ok(prepareServiceUpdate({}).error);
  assert.ok(prepareServiceUpdate({ isAvailable: "false" }).error);
});
