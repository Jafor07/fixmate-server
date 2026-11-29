import test from "node:test";
import assert from "node:assert/strict";
import { validateBookingRequest } from "../domain/booking-validation.js";

const valid = {
  customerPhone: "+880 1700 000000",
  address: "Road 12, Dhanmondi, Dhaka",
  preferredDate: new Date(Date.now() + 86_400_000).toISOString(),
  problemDescription: "The refrigerator is making a loud sound and not cooling.",
};

test("booking details accept a valid repair description", () => {
  assert.equal(validateBookingRequest(valid), null);
});

test("booking descriptions need at least 20 non-whitespace characters", () => {
  assert.ok(
    validateBookingRequest({ ...valid, problemDescription: "1234567890123456789" }),
  );
  assert.equal(
    validateBookingRequest({ ...valid, problemDescription: "12345678901234567890" }),
    null,
  );
  assert.ok(
    validateBookingRequest({ ...valid, problemDescription: "                    " }),
  );
});

test("booking details reject past dates and incomplete contact information", () => {
  assert.ok(validateBookingRequest({ ...valid, preferredDate: "invalid" }));
  assert.ok(validateBookingRequest({ ...valid, customerPhone: "123" }));
  assert.ok(validateBookingRequest({ ...valid, address: "short" }));
});
