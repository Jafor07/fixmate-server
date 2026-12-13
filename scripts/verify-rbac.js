import assert from "node:assert/strict";
import { POLICY, METHOD_ACTIONS, granted } from "../db/rbac-policy.js";

const EXPECTED = {
  public: { services: ["find"], user: ["find"] },
  customer: { services: ["find"], bookings: ["find", "insert", "update"], payments: ["find"], user: ["find", "update"] },
  technician: { services: ["find", "insert", "update", "remove"], bookings: ["find", "update"], user: ["find", "update"] },
  admin: { services: ["find", "update"], bookings: ["find"], payments: ["find"], user: ["find", "update"] },
  system: { services: ["find", "createIndex"], bookings: ["find", "update", "createIndex"], payments: ["find", "insert", "createIndex"] },
  auth: { user: ["find", "insert", "update"], session: ["find", "insert", "update", "remove"], account: ["find", "insert", "update", "remove"], verification: ["find", "insert", "update", "remove"] },
};

let failures = 0;

function check(identity, collection, action, expected) {
  const actual = granted(identity, collection, action);
  const ok = actual === expected;
  if (!ok) {
    failures += 1;
    console.log(`FAIL  ${identity}.${collection}.${action} = ${actual}, expected ${expected}`);
  } else {
    console.log(`ok    ${identity}.${collection}.${action} = ${actual}`);
  }
}

for (const [identity, collections] of Object.entries(EXPECTED)) {
  if (!POLICY[identity]) {
    failures += 1;
    console.log(`FAIL  missing identity ${identity}`);
    continue;
  }
  for (const [collection, actions] of Object.entries(collections)) {
    const grantedActions = POLICY[identity][collection] || [];
    for (const action of actions) check(identity, collection, action, grantedActions.includes(action));
    // deny everything else for this collection
    const allActions = Object.values(METHOD_ACTIONS);
    for (const action of allActions) {
      if (!actions.includes(action)) check(identity, collection, action, false);
    }
  }
}

// Unknown identity / collection default-deny
for (const identity of ["nobody", "superadmin"]) {
  for (const collection of ["services", "bookings", "payments", "user"]) {
    for (const action of Object.values(METHOD_ACTIONS)) check(identity, collection, action, false);
  }
}

console.log("");
if (failures > 0) {
  console.log(`RBAC verify: ${failures} mismatch(es) vs POLICY`);
  process.exit(1);
}
console.log("RBAC verify: POLICY matches expected matrix");
