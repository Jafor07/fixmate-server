import test from "node:test";
import assert from "node:assert/strict";
import { wrapCollection, DbPermissionError } from "../db/access.js";

function makeCollection() {
  const calls = [];
  const coll = {
    find() {
      calls.push("find");
      return "found";
    },
    findOne() {
      calls.push("findOne");
      return "one";
    },
    countDocuments() {
      calls.push("countDocuments");
      return 0;
    },
    insertOne() {
      calls.push("insertOne");
      return "inserted";
    },
    updateOne() {
      calls.push("updateOne");
      return "updated";
    },
    insertMany() {
      calls.push("insertMany");
      return "inserted-many";
    },
    deleteOne() {
      calls.push("deleteOne");
      return "deleted";
    },
    createIndex() {
      calls.push("createIndex");
      return "indexed";
    },
    nonDataMethod() {
      calls.push("nonDataMethod");
      return "ok";
    },
  };
  return { coll, calls };
}

test("guard allows permitted calls for the identity", () => {
  const { coll, calls } = makeCollection();
  const guarded = wrapCollection(coll, "customer", "bookings");
  assert.equal(guarded.find(), "found");
  assert.equal(guarded.findOne(), "one");
  assert.equal(guarded.countDocuments(), 0);
  assert.equal(guarded.insertOne(), "inserted");
  assert.equal(guarded.updateOne(), "updated");
  assert.deepEqual(calls, ["find", "findOne", "countDocuments", "insertOne", "updateOne"]);
});

test("guard throws DbPermissionError for forbidden actions", () => {
  const { coll } = makeCollection();
  const guarded = wrapCollection(coll, "customer", "bookings");
  assert.throws(() => guarded.deleteOne(), DbPermissionError);
  assert.throws(() => guarded.createIndex(), DbPermissionError);
  assert.equal(guarded.insertMany(), "inserted-many");
});

test("public cannot write bookings or payments", () => {
  const { coll } = makeCollection();
  const bookings = wrapCollection(coll, "public", "bookings");
  const payments = wrapCollection(coll, "public", "payments");
  assert.throws(() => bookings.insertOne(), DbPermissionError);
  assert.throws(() => payments.find(), DbPermissionError);
});

test("system can createIndex and insert payments", () => {
  const { coll } = makeCollection();
  const payments = wrapCollection(coll, "system", "payments");
  assert.equal(payments.insertOne(), "inserted");
  assert.equal(payments.createIndex(), "indexed");
});

test("non-data methods pass through unchecked", () => {
  const { coll, calls } = makeCollection();
  const guarded = wrapCollection(coll, "customer", "bookings");
  assert.equal(guarded.nonDataMethod(), "ok");
  assert.deepEqual(calls, ["nonDataMethod"]);
});

test("DbPermissionError carries identity, collection, and action", () => {
  const { coll } = makeCollection();
  const guarded = wrapCollection(coll, "technician", "payments");
  try {
    guarded.insertOne();
    assert.fail("should have thrown");
  } catch (error) {
    assert.equal(error.name, "DbPermissionError");
    assert.equal(error.code, "DB_PERMISSION_DENIED");
    assert.equal(error.identity, "technician");
    assert.equal(error.collection, "payments");
    assert.equal(error.action, "insert");
  }
});
