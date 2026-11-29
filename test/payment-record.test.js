import test from "node:test";
import assert from "node:assert/strict";
import { createRecordPayment } from "../domain/payment-record.js";

test("payment recording returns the same document on repeat calls", async () => {
  const booking = {
    _id: "booking-1",
    customerEmail: "customer@example.test",
    customerName: "Demo Customer",
    technicianName: "Arif Rahman",
    technicianEmail: "tech@example.test",
    serviceTitle: "Laptop repair",
    status: "completed",
    paymentStatus: "unpaid",
    finalAmount: 25,
  };
  const documents = [];
  let inserts = 0;
  let paidUpdates = 0;
  const bookings = {
    async findOne() {
      return booking;
    },
    async updateOne() {
      paidUpdates += 1;
      booking.paymentStatus = "paid";
      return { modifiedCount: 1 };
    },
  };
  const payments = {
    async findOne(query) {
      const clauses = query.$or;
      return documents.find((item) =>
        clauses.some((clause) =>
          Object.entries(clause).every(([key, value]) => item[key] === value),
        ),
      ) || null;
    },
    async insertOne(document) {
      inserts += 1;
      const saved = { ...document, _id: `payment-${inserts}` };
      documents.push(saved);
      return { insertedId: saved._id };
    },
  };
  const recordPayment = createRecordPayment({
    bookings,
    payments,
    toBookingId: (value) => value,
  });
  const session = {
    id: "cs_test_fixmate_seed",
    payment_status: "paid",
    amount_total: 2500,
    currency: "usd",
    payment_intent: "pi_test_fixmate_seed",
    metadata: { bookingId: "booking-1", customerEmail: "customer@example.test" },
  };
  const first = await recordPayment(session);
  const second = await recordPayment(session);
  assert.equal(first.amount, 25);
  assert.deepEqual(second, first);
  assert.equal(inserts, 1);
  assert.equal(paidUpdates, 2);
});

test("payments are accepted only for the right owner and exact completed amount", async () => {
  const recordPayment = createRecordPayment({
    bookings: { async findOne() { return null; } },
    payments: { async findOne() { return null; } },
    toBookingId: (value) => value,
  });
  assert.equal(
    await recordPayment({
      id: "cs_test",
      payment_status: "paid",
      amount_total: 1,
      metadata: { bookingId: "b1", customerEmail: "wrong@example.test" },
    }),
    null,
  );
});
