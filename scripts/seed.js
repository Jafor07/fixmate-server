import "dotenv/config";
import { MongoClient } from "mongodb";

const accounts = [
  { key: "SEED_ADMIN", name: "FixMate Admin", role: "admin" },
  { key: "SEED_TECH_ONE", name: "Arif Rahman", role: "technician" },
  { key: "SEED_TECH_TWO", name: "Nadia Islam", role: "technician" },
  { key: "SEED_CUSTOMER", name: "Demo Customer", role: "customer" },
];
const frontend = (process.env.FRONTEND_URL || "http://localhost:3000").replace(
  /\/$/,
  "",
);
const mongo = new MongoClient(
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017",
);

async function ensureAccount(account, db) {
  const email = process.env[`${account.key}_EMAIL`];
  const password = process.env[`${account.key}_PASSWORD`];
  if (!email || !password)
    throw new Error(
      `Set ${account.key}_EMAIL and ${account.key}_PASSWORD in .env before seeding.`,
    );
  const response = await fetch(`${frontend}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: frontend,
    },
    body: JSON.stringify({
      name: account.name,
      email,
      password,
      role: "customer",
    }),
  });
  if (!response.ok && response.status !== 422 && response.status !== 409)
    throw new Error(`Could not create ${email}: ${await response.text()}`);
  const result = await db
    .collection("user")
    .updateOne({ email }, { $set: { role: account.role, name: account.name } });
  if (!result.matchedCount)
    throw new Error(
      `BetterAuth user ${email} was not found after sign up. Check FRONTEND_URL and BetterAuth Mongo settings.`,
    );
  return email;
}

const serviceSeed = [
  ["iPhone screen replacement", "Smartphone", 49, "2-3 hours", "Home Visit"],
  ["Android battery replacement", "Smartphone", 29, "2 hours", "Shop Drop-off"],
  ["Laptop deep clean and tune-up", "Laptop & PC", 35, "3 hours", "Shop Drop-off"],
  ["Laptop screen replacement", "Laptop & PC", 75, "1 day", "Shop Drop-off"],
  ["Split AC service and cleaning", "AC", 28, "2 hours", "Home Visit"],
  ["AC gas refill and leak check", "AC", 42, "3 hours", "Home Visit"],
  ["Refrigerator cooling repair", "Refrigerator", 39, "3 hours", "Home Visit"],
  ["Fridge compressor diagnosis", "Refrigerator", 32, "2 hours", "Home Visit"],
  ["Smart TV display diagnosis", "TV", 25, "2 hours", "Home Visit"],
  ["Television wall mount and setup", "TV", 22, "2 hours", "Home Visit"],
  ["Washing machine drain repair", "Washing Machine", 31, "2 hours", "Home Visit"],
  ["Home electrical safety check", "Electrical", 24, "2 hours", "Home Visit"],
];
const examples = [
  { key: "requested", serviceIndex: 4, status: "requested", offset: 3 },
  { key: "accepted", serviceIndex: 1, status: "accepted", offset: 2 },
  { key: "in-progress", serviceIndex: 0, status: "in-progress", offset: 1 },
  { key: "completed-unpaid", serviceIndex: 10, status: "completed", offset: -3 },
  { key: "completed-paid", serviceIndex: 11, status: "completed", offset: -2, paid: true },
  { key: "rejected", serviceIndex: 6, status: "rejected", offset: -4 },
  { key: "cancelled", serviceIndex: 8, status: "cancelled", offset: -1 },
];

function historyFor(status, createdAt) {
  const states = {
    requested: ["requested"],
    accepted: ["requested", "accepted"],
    "in-progress": ["requested", "accepted", "in-progress"],
    completed: ["requested", "accepted", "in-progress", "completed"],
    rejected: ["requested", "rejected"],
    cancelled: ["requested", "cancelled"],
  }[status];
  return states.map((step, index) => ({
    status: step,
    changedAt: new Date(createdAt.getTime() + index * 60 * 60 * 1000),
  }));
}

try {
  await mongo.connect();
  const db = mongo.db(process.env.MONGODB_DB || "fixmate");
  const emails = {};
  for (const account of accounts)
    emails[account.key] = await ensureAccount(account, db);

  const technicians = [emails.SEED_TECH_ONE, emails.SEED_TECH_TWO];
  const names = ["Arif Rahman", "Nadia Islam"];
  const photo =
    "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=1000&q=80";
  const seeded = [];
  for (let i = 0; i < serviceSeed.length; i++) {
    const [title, category, basePrice, estimatedDuration, serviceMode] =
      serviceSeed[i];
    const technicianEmail = technicians[i % 2];
    const values = {
      title,
      category,
      description: `Careful ${category.toLowerCase()} repair from a local FixMate professional. The technician will inspect the issue, explain the work, and confirm the final amount before starting.`,
      image: photo,
      basePrice,
      estimatedDuration,
      serviceMode,
      serviceArea: i % 2 ? "Gulshan, Dhaka" : "Dhanmondi, Dhaka",
      technicianName: names[i % 2],
      technicianEmail,
      approvalStatus: "approved",
      isAvailable: true,
      createdAt: new Date(Date.now() - (serviceSeed.length - i) * 86_400_000),
    };
    await db.collection("services").updateOne(
      { title, technicianEmail },
      { $setOnInsert: values },
      { upsert: true },
    );
    seeded.push(
      await db.collection("services").findOne({ title, technicianEmail }),
    );
  }

  const customerEmail = emails.SEED_CUSTOMER;
  const customer = await db.collection("user").findOne({ email: customerEmail });
  if (!customer) throw new Error("Seed customer could not be loaded.");
  for (const example of examples) {
    const service = seeded[example.serviceIndex];
    const createdAt = new Date(Date.now() + example.offset * 86_400_000);
    const finalAmount = service.basePrice + (example.paid ? 9 : 5);
    const booking = {
      seedKey: `fixmate-demo-${example.key}`,
      serviceId: service._id.toString(),
      serviceTitle: service.title,
      serviceImage: service.image,
      category: service.category,
      basePrice: service.basePrice,
      technicianName: service.technicianName,
      technicianEmail: service.technicianEmail,
      customerName: customer.name,
      customerEmail,
      customerPhone: "+8801700000000",
      address: "Road 12, Dhanmondi, Dhaka",
      preferredDate: new Date(Date.now() + example.offset * 86_400_000),
      problemDescription: `FixMate demo ${example.key} repair request for the assignment walkthrough.`,
      status: example.status,
      paymentStatus: example.paid ? "paid" : "unpaid",
      finalAmount,
      statusHistory: [
        ...historyFor(example.status, createdAt),
        ...(example.paid
          ? [{ status: "paid", changedAt: new Date(createdAt.getTime() + 4 * 60 * 60 * 1000) }]
          : []),
      ],
      createdAt,
    };
    const result = await db.collection("bookings").updateOne(
      { seedKey: booking.seedKey },
      { $setOnInsert: booking },
      { upsert: true },
    );
    const savedBooking = result.upsertedId
      ? { ...booking, _id: result.upsertedId }
      : await db.collection("bookings").findOne({ seedKey: booking.seedKey });
    if (example.paid) {
      const payment = {
        bookingId: savedBooking._id.toString(),
        serviceTitle: savedBooking.serviceTitle,
        customerName: savedBooking.customerName,
        customerEmail: savedBooking.customerEmail,
        technicianName: savedBooking.technicianName,
        technicianEmail: savedBooking.technicianEmail,
        amount: savedBooking.finalAmount,
        currency: "usd",
        transactionId: `fixmate-demo-transaction-${savedBooking._id}`,
        stripeSessionId: `fixmate-demo-session-${savedBooking._id}`,
        paymentStatus: "paid",
        paidAt: new Date(createdAt.getTime() + 4 * 60 * 60 * 1000),
      };
      await db.collection("payments").updateOne(
        { bookingId: payment.bookingId },
        { $setOnInsert: payment },
        { upsert: true },
      );
    }
  }

  console.log(
    "FixMate demo accounts, 12 approved services, and connected examples for all booking/payment states are ready.",
  );
  for (const account of accounts)
    console.log(`${account.role}: ${emails[account.key]}`);
  console.log(
    "Passwords are read from the matching SEED_*_PASSWORD variables and are never printed.",
  );
} finally {
  await mongo.close();
}
