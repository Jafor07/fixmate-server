import test from "node:test";
import assert from "node:assert/strict";
import {
  createApiToken,
  verifyToken,
  verifyAdmin,
  verifyCustomer,
} from "../middleware/auth.js";

const secret = "fixmate-test-secret-with-more-than-32-characters";

function responseProbe() {
  return {
    statusCode: 200,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.payload = payload;
      return this;
    },
  };
}

test("missing, tampered, and expired API tokens receive 401", () => {
  process.env.JWT_SECRET = secret;
  for (const authorization of [
    undefined,
    "Bearer invalid",
    `Bearer ${createApiToken({ email: "a@b.test", exp: 1 }, secret)}`,
  ]) {
    const req = { headers: { authorization } };
    const res = responseProbe();
    verifyToken(req, res, () => assert.fail("invalid token must not proceed"));
    assert.equal(res.statusCode, 401);
  }
});

test("valid signed token reaches the route and wrong role receives 403", () => {
  process.env.JWT_SECRET = secret;
  const req = {
    headers: {
      authorization: `Bearer ${createApiToken({ email: "tech@example.test", role: "technician", exp: Date.now() / 1000 + 60 }, secret)}`,
    },
  };
  const res = responseProbe();
  let reached = false;
  verifyToken(req, res, () => {
    reached = true;
  });
  assert.equal(reached, true);
  assert.equal(req.user.email, "tech@example.test");
  verifyCustomer(req, res, () =>
    assert.fail("technician must not enter a customer route"),
  );
  assert.equal(res.statusCode, 403);
  verifyAdmin(req, res, () =>
    assert.fail("technician must not enter an admin route"),
  );
  assert.equal(res.statusCode, 403);
});
