import test from "node:test";
import assert from "node:assert/strict";
import { buildServiceFilter, serviceSort } from "../domain/service-search.js";

test("public service search always excludes pending and unavailable listings", () => {
  assert.deepEqual(buildServiceFilter({}), {
    approvalStatus: "approved",
    isAvailable: true,
  });
  assert.deepEqual(buildServiceFilter({ category: "AC", mode: "Home Visit" }), {
    approvalStatus: "approved",
    isAvailable: true,
    category: "AC",
    serviceMode: "Home Visit",
  });
});

test("search is case insensitive and treats user input as literal text", () => {
  const filter = buildServiceFilter({ search: "iPhone (screen)" });
  assert.deepEqual(filter.$or, [
    { title: { $regex: "iPhone \\(screen\\)", $options: "i" } },
    { category: { $regex: "iPhone \\(screen\\)", $options: "i" } },
  ]);
});

test("service sorting maps to MongoDB fields", () => {
  assert.deepEqual(serviceSort("price-asc"), { basePrice: 1 });
  assert.deepEqual(serviceSort("price-desc"), { basePrice: -1 });
  assert.deepEqual(serviceSort("newest"), { createdAt: -1 });
});
