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

async function ensureAccount(account) {
  const email = process.env[`${account.key}_EMAIL`];
  const password = process.env[`${account.key}_PASSWORD`];
  if (!email || !password)
    throw new Error(
      `Set ${account.key}_EMAIL and ${account.key}_PASSWORD in .env before seeding.`,
    );
  const response = await fetch(`${frontend}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: account.name,
      email,
      password,
      role: "customer",
    }),
  });
  if (!response.ok && response.status !== 422 && response.status !== 409)
    throw new Error(`Could not create ${email}: ${await response.text()}`);
  const db = mongo.db(process.env.MONGODB_DB || "fixmate");
  const result = await db
    .collection("user")
    .updateOne({ email }, { $set: { role: account.role, name: account.name } });
  if (!result.matchedCount)
    throw new Error(
      `BetterAuth user ${email} was not found after sign up. Check FRONTEND_URL and BetterAuth Mongo settings.`,
    );
  return email;
}

try {
  await mongo.connect();
  const emails = {};
  for (const account of accounts)
    emails[account.key] = await ensureAccount(account);
  const db = mongo.db(process.env.MONGODB_DB || "fixmate");
  const serviceSeed = [
    ["iPhone screen replacement", "Smartphone", 49, "2–3 hours", "Home Visit"],
    [
      "Android battery replacement",
      "Smartphone",
      29,
      "2 hours",
      "Shop Drop-off",
    ],
    [
      "Laptop deep clean & tune-up",
      "Laptop & PC",
      35,
      "3 hours",
      "Shop Drop-off",
    ],
    ["Laptop screen replacement", "Laptop & PC", 75, "1 day", "Shop Drop-off"],
    ["Split AC service & cleaning", "AC", 28, "2 hours", "Home Visit"],
    ["AC gas refill & leak check", "AC", 42, "3 hours", "Home Visit"],
    [
      "Refrigerator cooling repair",
      "Refrigerator",
      39,
      "3 hours",
      "Home Visit",
    ],
    [
      "Fridge compressor diagnosis",
      "Refrigerator",
      32,
      "2 hours",
      "Home Visit",
    ],
    ["Smart TV display diagnosis", "TV", 25, "2 hours", "Home Visit"],
    ["Television wall mount & setup", "TV", 22, "2 hours", "Home Visit"],
    [
      "Washing machine drain repair",
      "Washing Machine",
      31,
      "2 hours",
      "Home Visit",
    ],
    ["Home electrical safety check", "Electrical", 24, "2 hours", "Home Visit"],
  ];
  const technicians = [emails.SEED_TECH_ONE, emails.SEED_TECH_TWO];
  const photo =
    "https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=1000&q=80";
  const seeded = [];
  for (let i = 0; i < serviceSeed.length; i++) {
    const [title, category, basePrice, estimatedDuration, serviceMode] =
      serviceSeed[i];
    const technicianEmail = technicians[i % 2];
    const technician = accounts[(i % 2) + 1].name;
    const values = {
      title,
      category,
      description: `Careful ${category.toLowerCase()} repair from a local FixMate professional. The technician will inspect the issue, explain the work, and confirm the final amount before starting.`,
      image: photo,
      basePrice,
      estimatedDuration,
      serviceMode,
      serviceArea: i % 2 ? "Gulshan, Dhaka" : "Dhanmondi, Dhaka",
      technicianName: technician,
      technicianEmail,
      approvalStatus: "approved",
      isAvailable: true,
      createdAt: new Date(Date.now() - (serviceSeed.length - i) * 86_400_000),
    };
    await db
      .collection("services")
      .updateOne(
        { title, technicianEmail },
        { $setOnInsert: values },
        { upsert: true },
      );
    seeded.push(
      await db.collection("services").findOne({ title, technicianEmail }),
    );
  }
  const customerEmail = emails.SEED_CUSTOMER;
  const customer = await db
    .collection("user")
    .findOne({ email: customerEmail });
  const examples = [
    { service: seeded[4], status: "requested", date: 3 },
    { service: seeded[0], status: "in-progress", date: -1 },
    { service: seeded[10], status: "completed", date: -3 },
  ];
  for (const { service, status, date } of examples) {
    const history =
      status === "requested"
        ? ["requested"]
        : status === "in-progress"
          ? ["requested", "accepted", "in-progress"]
          : ["requested", "accepted", "in-progress", "completed"];
    const booking = {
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
      preferredDate: new Date(Date.now() + date * 86_400_000),
      problemDescription: `Demo ${service.category.toLowerCase()} repair request for the assignment walkthrough.`,
      status,
      paymentStatus: "unpaid",
      finalAmount: service.basePrice + 5,
      statusHistory: history.map((step, index) => ({
        status: step,
        changedAt: new Date(Date.now() - (3 - index) * 60 * 60 * 1000),
      })),
      createdAt: new Date(),
    };
    await db.collection("bookings").updateOne(
      {
        customerEmail,
        serviceId: booking.serviceId,
        problemDescription: booking.problemDescription,
      },
      { $setOnInsert: booking },
      { upsert: true },
    );
  }
  console.log(
    "FixMate demo accounts, 12 approved services, and 3 workflow bookings are ready.",
  );
  for (const account of accounts)
    console.log(`${account.role}: ${emails[account.key]}`);
  console.log(
    "Passwords are read from the corresponding SEED_*_PASSWORD variables and are never printed.",
  );
} finally {
  await mongo.close();
}
