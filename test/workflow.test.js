import test from "node:test";
import assert from "node:assert/strict";
import { canTransition, isPaymentEligible } from "../domain/workflow.js";

test("technician status pipeline allows only adjacent forward moves", () => {
  assert.equal(canTransition("requested", "accepted", "technician"), true);
  assert.equal(canTransition("requested", "rejected", "technician"), true);
  assert.equal(canTransition("accepted", "in-progress", "technician"), true);
  assert.equal(canTransition("in-progress", "completed", "technician"), true);
  for (const [from, to] of [
    ["requested", "completed"],
    ["accepted", "completed"],
    ["completed", "accepted"],
    ["cancelled", "accepted"],
  ]) {
    assert.equal(
      canTransition(from, to, "technician"),
      false,
      `${from} -> ${to} must be denied`,
    );
  }
});

test("only the owning customer may cancel a still requested job", () => {
  assert.equal(canTransition("requested", "cancelled", "customer"), true);
  assert.equal(canTransition("accepted", "cancelled", "customer"), false);
  assert.equal(canTransition("requested", "cancelled", "technician"), false);
});

test("payment gate requires completed, unpaid booking with positive final price and owner", () => {
  const booking = {
    customerEmail: "customer@example.test",
    status: "completed",
    paymentStatus: "unpaid",
    finalAmount: 80,
  };
  assert.equal(isPaymentEligible(booking, "customer@example.test"), true);
  assert.equal(isPaymentEligible(booking, "someone-else@example.test"), false);
  assert.equal(
    isPaymentEligible(
      { ...booking, status: "in-progress" },
      booking.customerEmail,
    ),
    false,
  );
  assert.equal(
    isPaymentEligible(
      { ...booking, paymentStatus: "paid" },
      booking.customerEmail,
    ),
    false,
  );
  assert.equal(
    isPaymentEligible({ ...booking, finalAmount: 0 }, booking.customerEmail),
    false,
  );
});
