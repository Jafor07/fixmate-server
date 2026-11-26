import test from "node:test";
import assert from "node:assert/strict";
import {
  validateServiceDraft,
  validateServiceUpdate,
} from "../domain/service-validation.js";

const draft = {
  title: "Split AC service",
  category: "AC",
  description:
    "A careful inspection, filter clean, and performance check for your home AC.",
  image: "https://images.example.test/service.jpg",
  basePrice: "32",
  estimatedDuration: "2 hours",
  serviceMode: "Home Visit",
  serviceArea: "Dhanmondi, Dhaka",
};

test("service listings accept complete valid drafts", () => {
  assert.equal(validateServiceDraft(draft), null);
});

test("service listings reject invalid category, photo, duration, and price", () => {
  for (const fields of [
    { category: "Plumbing" },
    { image: "javascript:alert(1)" },
    { estimatedDuration: " " },
    { basePrice: 0 },
    { basePrice: Number.POSITIVE_INFINITY },
  ]) {
    assert.notEqual(validateServiceDraft({ ...draft, ...fields }), null);
  }
});

test("partial service updates validate only supplied fields", () => {
  assert.equal(validateServiceUpdate({ isAvailable: false }), null);
  assert.notEqual(validateServiceUpdate({ isAvailable: "false" }), null);
  assert.notEqual(validateServiceUpdate({ basePrice: -1 }), null);
  assert.equal(validateServiceUpdate({ basePrice: "45" }), null);
});
