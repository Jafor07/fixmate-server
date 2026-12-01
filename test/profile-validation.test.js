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

test("profile name can be saved when optional contact fields are blank", () => {
  const result = validateProfileUpdate({
    name: "Rahim Uddin",
    phone: "",
    area: "",
    bio: "",
  });
  assert.equal(result.error, null);
  assert.deepEqual(result.fields, {
    name: "Rahim Uddin",
    phone: "",
    area: "",
    bio: "",
  });
});

test("profile optional fields can be cleared while non-empty values keep their limits", () => {
  const result = validateProfileUpdate({ name: "Rahim Uddin", phone: "  " });
  assert.equal(result.error, null);
  assert.equal(result.fields.phone, "");
  assert.ok(validateProfileUpdate({ name: "Rahim Uddin", phone: "123" }).error);
});

test("profile name remains required when supplied and photo URLs must use HTTPS", () => {
  assert.ok(validateProfileUpdate({ name: " " }).error);
  assert.ok(validateProfileUpdate({ image: "http://images.example.test/a.jpg" }).error);
});
