import test from "node:test";
import assert from "node:assert/strict";
import { SERVICE_CATEGORIES } from "../domain/service-validation.js";
import { SERVICE_SEED_DATA } from "../domain/seed-data.js";

test("seed data has 12 unique verified-style service images across all categories", () => {
  assert.equal(SERVICE_SEED_DATA.length, 12);
  assert.deepEqual(
    [...new Set(SERVICE_SEED_DATA.map((service) => service.category))].sort(),
    [...SERVICE_CATEGORIES].sort(),
  );

  const images = SERVICE_SEED_DATA.map((service) => service.image);
  assert.equal(new Set(images).size, SERVICE_SEED_DATA.length);
  for (const image of images) {
    const url = new URL(image);
    assert.equal(url.protocol, "https:");
    assert.equal(url.hostname, "images.unsplash.com");
    assert.match(url.pathname, /^\/photo-[\w-]+$/);
  }
  assert.ok(
    images.every(
      (image) => !image.includes("photo-1621905251189-08b45d6a269e"),
    ),
  );

  for (const service of SERVICE_SEED_DATA) {
    assert.ok(service.basePrice > 0);
    assert.ok(["Home Visit", "Shop Drop-off"].includes(service.serviceMode));
  }
});
