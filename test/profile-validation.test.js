import test from "node:test";
import assert from "node:assert/strict";
import { validateProfileUpdate } from "../domain/profile-validation.js";

test("profile updates retain only validated editable fields", () => {
  const result = validateProfileUpdate({
    name: "  Samira Rahman  ",
    email: "changed@example.test",
    role: "admin",
  });
  assert.equal(result.error, null);
  assert.deepEqual(result.fields, { name: "Samira Rahman" });
});

test("profile updates reject invalid lengths and non-HTTPS photos", () => {
  assert.ok(validateProfileUpdate({ name: "A" }).error);
  assert.ok(validateProfileUpdate({ phone: "12" }).error);
  assert.ok(validateProfileUpdate({ area: "x" }).error);
  assert.ok(validateProfileUpdate({ bio: "x".repeat(501) }).error);
  assert.ok(validateProfileUpdate({ image: "http://images.example.test/a.jpg" }).error);
});

test("profile photo accepts HTTPS URLs", () => {
  assert.equal(
    validateProfileUpdate({ image: "https://images.example.test/photo.jpg" }).error,
    null,
  );
});
