import "dotenv/config";
import { MongoClient } from "mongodb";

const DB_NAME = process.env.MONGODB_DB || "fixmate";
const URI = process.env.MONGODB_URI_SEED || process.env.MONGODB_URI || "mongodb://127.0.0.1:27017";

const OWN_COLLECTIONS = ["user", "services", "bookings", "payments"];
const AUTH_COLLECTIONS = ["session", "account", "verification"];

const INDEXES = {
  services: [
    { keys: { approvalStatus: 1, isAvailable: 1, category: 1 } },
    { keys: { technicianEmail: 1 } },
  ],
  bookings: [
    { keys: { customerEmail: 1, serviceId: 1, status: 1 } },
    { keys: { technicianEmail: 1, status: 1 } },
  ],
  payments: [
    { keys: { stripeSessionId: 1 }, options: { unique: true, sparse: true } },
    { keys: { bookingId: 1 }, options: { unique: true, sparse: true } },
  ],
};

async function ensureCollection(db, name) {
  const names = await db.listCollections({ name }).toArray();
  if (names.length === 0) await db.createCollection(name);
}

async function ensureIndexes(db) {
  for (const [collection, specs] of Object.entries(INDEXES)) {
    const coll = db.collection(collection);
    for (const { keys, options } of specs) {
      await coll.createIndex(keys, options);
    }
  }
}

async function main() {
  const client = new MongoClient(URI, { maxPoolSize: 3, minPoolSize: 0 });
  try {
    await client.connect();
    const db = client.db(DB_NAME);
    for (const name of [...OWN_COLLECTIONS, ...AUTH_COLLECTIONS]) await ensureCollection(db, name);
    await ensureIndexes(db);
    console.log(`FixMate DB bootstrapped: ${[...OWN_COLLECTIONS, ...AUTH_COLLECTIONS].join(", ")} + indexes`);
  } finally {
    await client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
