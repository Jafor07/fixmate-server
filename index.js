import express from "express";
import cors from "cors";
import "dotenv/config";
import { ObjectId } from "mongodb";
import Stripe from "stripe";
import { canTransition, isPaymentEligible } from "./domain/workflow.js";
import { buildServiceFilter, serviceSort } from "./domain/service-search.js";
import { validateServiceDraft } from "./domain/service-validation.js";
import { prepareServiceUpdate } from "./domain/service-update.js";
import { validateBookingRequest } from "./domain/booking-validation.js";
import { validateProfileUpdate } from "./domain/profile-validation.js";
import { createRecordPayment } from "./domain/payment-record.js";
import {
  verifyToken,
  verifyCustomer,
  verifyTechnician,
  verifyAdmin,
} from "./middleware/auth.js";
import { validateRbacConfig, getDb } from "./db/connections.js";
import { getCollections } from "./db/access.js";

validateRbacConfig();

const app = express();
const port = process.env.PORT || 5000;
const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;
const origins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((x) => x.trim());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(new Error("Origin is not allowed by CORS"));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    optionsSuccessStatus: 204,
  }),
);

// Stripe needs the raw body to validate webhook signatures, so this route is
// registered BEFORE express.json(). Recorded through the `system` identity.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET)
      return res.status(503).send("Stripe webhook is not configured");
    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        req.headers["stripe-signature"],
        process.env.STRIPE_WEBHOOK_SECRET,
      );
    } catch (error) {
      return res.status(400).send(`Webhook Error: ${error.message}`);
    }
    if (
      event.type !== "checkout.session.completed" &&
      event.type !== "checkout.session.async_payment_succeeded"
    )
      return res.json({ received: true, ignored: event.type });
    try {
      await ensureSystemIndexes();
      await getRecordPayment()(event.data.object);
      res.json({ received: true });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Could not record payment" });
    }
  },
);

app.use(express.json({ limit: "10mb" }));
const idFilter = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
const safeError = (res, error) => {
  console.error(error);
  res.status(500).json({ message: "Something went wrong" });
};

// Map a verified API role to the database identity used for that request.
function roleToIdentity(role) {
  switch (role) {
    case "customer":
      return "customer";
    case "technician":
      return "technician";
    case "admin":
      return "admin";
    default:
      return null;
  }
}

// Attach per-identity collections to `req.db` via a lazy getter. Public
// routes run with no verified user (=> "public" identity); protected routes
// run after verifyToken, so req.user is set by the time handlers read req.db.
app.use((req, res, next) => {
  let resolved;
  Object.defineProperty(req, "db", {
    get() {
      if (!resolved) {
        const identity = req.user
          ? roleToIdentity(req.user.role)
          : "public";
        if (!identity) {
          const error = new Error("Forbidden");
          error.status = 403;
          throw error;
        }
        resolved = getCollections(identity);
      }
      return resolved;
    },
  });
  next();
});

let systemIndexesReady;
async function ensureSystemIndexes() {
  if (systemIndexesReady) return systemIndexesReady;
  systemIndexesReady = (async () => {
    const db = getDb("system");
    await Promise.all([
      db
        .collection("services")
        .createIndex({ approvalStatus: 1, isAvailable: 1, category: 1 }),
      db.collection("services").createIndex({ technicianEmail: 1 }),
      db
        .collection("bookings")
        .createIndex({ customerEmail: 1, serviceId: 1, status: 1 }),
      db.collection("bookings").createIndex({ technicianEmail: 1, status: 1 }),
      db
        .collection("payments")
        .createIndex({ stripeSessionId: 1 }, { unique: true, sparse: true }),
      db
        .collection("payments")
        .createIndex({ bookingId: 1 }, { unique: true, sparse: true }),
    ]);
  })();
  return systemIndexesReady;
}

let recordPayment;
function getRecordPayment() {
  if (!recordPayment) {
    const db = getDb("system");
    recordPayment = createRecordPayment({
      bookings: db.collection("bookings"),
      payments: db.collection("payments"),
      toBookingId: idFilter,
    });
  }
  return recordPayment;
}

app.use(async (req, res, next) => {
  if (req.path === "/" || req.path === "/api/health") return next();
  try {
    await ensureSystemIndexes();
    next();
  } catch (error) {
    safeError(res, error);
  }
});

app.get("/", (_req, res) => res.json({ name: "FixMate API", status: "ok" }));
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
// API tokens are issued only by the Next.js route after validating a BetterAuth session.

app.get("/api/services", async (req, res) => {
  try {
    const { search, category, mode, sort = "newest" } = req.query;
    const query = buildServiceFilter({ search, category, mode });
    const sortBy = serviceSort(sort);
    const pageValue = Number(req.query.page);
    const limitValue = Number(req.query.limit);
    const page = Number.isFinite(pageValue)
      ? Math.min(100_000, Math.max(1, Math.floor(pageValue)))
      : 1;
    const limit = Number.isFinite(limitValue)
      ? Math.min(24, Math.max(1, Math.floor(limitValue)))
      : 12;
    const [items, total] = await Promise.all([
      req.db.services
        .find(query, { projection: { technicianEmail: 0 } })
        .sort(sortBy)
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      req.db.services.countDocuments(query),
    ]);
    res.json({ items, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    safeError(res, error);
  }
});
app.get(
  "/api/services/mine",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    try {
      res.json(
        await req.db.services
          .find({ technicianEmail: req.user.email })
          .sort({ createdAt: -1 })
          .toArray(),
      );
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.get("/api/services/:id", async (req, res) => {
  try {
    const id = idFilter(req.params.id);
    if (!id) return res.status(404).json({ message: "Not found" });
    const item = await req.db.services.findOne(
      {
        _id: id,
        approvalStatus: "approved",
        isAvailable: true,
      },
      { projection: { technicianEmail: 0 } },
    );
    if (!item) return res.status(404).json({ message: "Not found" });
    const technician = await req.db.users.findOne(
      { email: item.technicianEmail },
      { projection: { name: 1, image: 1, area: 1, bio: 1 } },
    );
    const { technicianEmail: _privateEmail, ...publicService } = item;
    res.json({ ...publicService, technician: technician || null });
  } catch (error) {
    safeError(res, error);
  }
});
app.post("/api/upload", verifyToken, async (req, res) => {
  try {
    if (!process.env.IMGBB_API_KEY)
      return res
        .status(503)
        .json({ message: "Image upload is not configured" });
    const { image } = req.body || {};
    if (
      typeof image !== "string" ||
      image.length > 7_000_000 ||
      !/^data:image\/(jpeg|png|webp);base64,/i.test(image)
    )
      return res.status(400).json({ message: "Choose an image under 5 MB" });
    const form = new URLSearchParams({
      image: image.replace(/^data:image\/[^;]+;base64,/, ""),
    });
    const response = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(process.env.IMGBB_API_KEY)}`,
      { method: "POST", body: form },
    );
    const result = await response.json();
    if (!response.ok || !result.success)
      return res
        .status(502)
        .json({ message: "Image upload failed. Please try again." });
    res.json({ url: result.data.display_url });
  } catch (error) {
    safeError(res, error);
  }
});
app.post("/api/services", verifyToken, verifyTechnician, async (req, res) => {
  try {
    const {
      title,
      category,
      description,
      image,
      basePrice,
      estimatedDuration,
      serviceMode,
      serviceArea,
    } = req.body;
    const validationError = validateServiceDraft(req.body);
    if (validationError)
      return res.status(400).json({
        message: validationError,
      });
    const item = {
      title: title.trim(),
      category,
      description,
      image,
      basePrice: Number(basePrice),
      estimatedDuration,
      serviceMode,
      serviceArea,
      technicianName: req.user.name,
      technicianEmail: req.user.email,
      approvalStatus: "pending",
      isAvailable: true,
      createdAt: new Date(),
    };
    const result = await req.db.services.insertOne(item);
    res.status(201).json({ ...item, _id: result.insertedId });
  } catch (error) {
    safeError(res, error);
  }
});
app.patch(
  "/api/services/:id",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    try {
      const id = idFilter(req.params.id);
      if (!id) return res.status(404).json({ message: "Not found" });
      const allowed = [
        "title",
        "category",
        "description",
        "image",
        "basePrice",
        "estimatedDuration",
        "serviceMode",
        "serviceArea",
        "isAvailable",
      ];
      const fields = Object.fromEntries(
        Object.entries(req.body).filter(([key]) => allowed.includes(key)),
      );
      const current = await req.db.services.findOne({
        _id: id,
        technicianEmail: req.user.email,
      });
      if (!current) return res.status(404).json({ message: "Not found" });
      const prepared = prepareServiceUpdate(fields);
      if (prepared.error)
        return res.status(400).json({ message: prepared.error });
      const update = prepareServiceUpdate(fields, new Date(), current).update;
      const result = await req.db.services.updateOne(
        { _id: id, technicianEmail: req.user.email },
        { $set: update },
      );
      res
        .status(result.matchedCount ? 200 : 404)
        .json({ modifiedCount: result.modifiedCount });
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.delete(
  "/api/services/:id",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    try {
      const id = idFilter(req.params.id);
      if (!id) return res.status(404).json({ message: "Not found" });
      const result = await req.db.services.deleteOne({
        _id: id,
        technicianEmail: req.user.email,
      });
      res
        .status(result.deletedCount ? 200 : 404)
        .json({ deletedCount: result.deletedCount });
    } catch (error) {
      safeError(res, error);
    }
  },
);

app.post("/api/bookings", verifyToken, verifyCustomer, async (req, res) => {
  try {
    const {
      serviceId,
      customerPhone,
      address,
      preferredDate,
      problemDescription,
    } = req.body;
    const id = idFilter(serviceId);
    if (!id) return res.status(400).json({ message: "Invalid service" });
    const service = await req.db.services.findOne({
      _id: id,
      approvalStatus: "approved",
      isAvailable: true,
    });
    if (!service)
      return res.status(404).json({ message: "Service is unavailable" });
    if (service.technicianEmail === req.user.email)
      return res
        .status(403)
        .json({ message: "You cannot book your own service" });
    const validationError = validateBookingRequest({
      customerPhone,
      address,
      preferredDate,
      problemDescription,
    });
    if (validationError)
      return res.status(400).json({
        message: validationError,
      });
    const serviceDate = new Date(preferredDate);
    const active = await req.db.bookings.findOne({
      serviceId: id.toString(),
      customerEmail: req.user.email,
      status: { $in: ["requested", "accepted", "in-progress"] },
    });
    if (active)
      return res.status(409).json({
        message: "You already have an active request for this service",
      });
    const booking = {
      serviceId: id.toString(),
      serviceTitle: service.title,
      serviceImage: service.image,
      category: service.category,
      basePrice: service.basePrice,
      technicianName: service.technicianName,
      technicianEmail: service.technicianEmail,
      customerName: req.user.name,
      customerEmail: req.user.email,
      customerPhone: customerPhone.trim(),
      address: address.trim(),
      preferredDate: serviceDate,
      problemDescription: problemDescription.trim(),
      status: "requested",
      paymentStatus: "unpaid",
      finalAmount: service.basePrice,
      statusHistory: [{ status: "requested", changedAt: new Date() }],
      createdAt: new Date(),
    };
    const result = await req.db.bookings.insertOne(booking);
    res.status(201).json({ ...booking, _id: result.insertedId });
  } catch (error) {
    safeError(res, error);
  }
});
app.get("/api/bookings/my", verifyToken, verifyCustomer, async (req, res) => {
  try {
    res.json(
      await req.db.bookings
        .find({ customerEmail: req.user.email })
        .sort({ createdAt: -1 })
        .toArray(),
    );
  } catch (error) {
    safeError(res, error);
  }
});
app.patch(
  "/api/bookings/:id/cancel",
  verifyToken,
  verifyCustomer,
  async (req, res) => {
    try {
      const id = idFilter(req.params.id);
      if (!id) return res.status(404).json({ message: "Not found" });
      const result = await req.db.bookings.updateOne(
        { _id: id, customerEmail: req.user.email, status: "requested" },
        {
          $set: { status: "cancelled" },
          $push: {
            statusHistory: { status: "cancelled", changedAt: new Date() },
          },
        },
      );
      res.status(result.modifiedCount ? 200 : 409).json({
        modifiedCount: result.modifiedCount,
        message: result.modifiedCount
          ? "Request cancelled"
          : "Only requested jobs can be cancelled",
      });
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.get(
  "/api/bookings/technician",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    try {
      res.json(
        await req.db.bookings
          .find({ technicianEmail: req.user.email })
          .sort({ createdAt: -1 })
          .toArray(),
      );
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.patch(
  "/api/bookings/:id/status",
  verifyToken,
  verifyTechnician,
  async (req, res) => {
    try {
      const id = idFilter(req.params.id);
      if (!id) return res.status(404).json({ message: "Not found" });
      const { status, finalAmount } = req.body;
      const current = await req.db.bookings.findOne({
        _id: id,
        technicianEmail: req.user.email,
      });
      if (!current)
        return res.status(404).json({ message: "Booking not found" });
      if (!canTransition(current.status, status, "technician"))
        return res
          .status(409)
          .json({ message: "This status transition is not allowed" });
      if (status === "completed" && !(Number(finalAmount) > 0))
        return res
          .status(400)
          .json({ message: "Final amount must be greater than zero" });
      const fields = { status };
      if (status === "completed") fields.finalAmount = Number(finalAmount);
      const result = await req.db.bookings.updateOne(
        {
          _id: id,
          technicianEmail: req.user.email,
          status: current.status,
          paymentStatus: "unpaid",
        },
        {
          $set: fields,
          $push: { statusHistory: { status, changedAt: new Date() } },
        },
      );
      res
        .status(result.modifiedCount ? 200 : 409)
        .json({ modifiedCount: result.modifiedCount });
    } catch (error) {
      safeError(res, error);
    }
  },
);

app.post(
  "/api/payments/create-checkout-session",
  verifyToken,
  verifyCustomer,
  async (req, res) => {
    try {
      if (!stripe)
        return res.status(503).json({ message: "Stripe is not configured" });
      const id = idFilter(req.body.bookingId);
      if (!id) return res.status(400).json({ message: "Invalid booking" });
      const booking = await req.db.bookings.findOne({
        _id: id,
        customerEmail: req.user.email,
      });
      if (!isPaymentEligible(booking, req.user.email))
        return res.status(409).json({
          message: "Payment is available for completed unpaid bookings only",
        });
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          customer_email: req.user.email,
          line_items: [
            {
              price_data: {
                currency: "usd",
                product_data: { name: booking.serviceTitle },
                unit_amount: Math.round(booking.finalAmount * 100),
              },
              quantity: 1,
            },
          ],
          metadata: {
            bookingId: booking._id.toString(),
            customerEmail: req.user.email,
          },
          success_url: `${process.env.CLIENT_URL?.split(",")[0] || "http://localhost:3000"}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${process.env.CLIENT_URL?.split(",")[0] || "http://localhost:3000"}/payment/cancel`,
        },
        {
          idempotencyKey: `fixmate-booking-${booking._id}-${booking.finalAmount}`,
        },
      );
      res.json({ url: session.url });
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.post(
  "/api/payments/verify",
  verifyToken,
  verifyCustomer,
  async (req, res) => {
    try {
      if (!stripe)
        return res.status(503).json({ message: "Stripe is not configured" });
      const session = await stripe.checkout.sessions.retrieve(
        req.body.sessionId,
      );
      if (
        session.metadata?.customerEmail !== req.user.email ||
        session.payment_status !== "paid"
      )
        return res
          .status(403)
          .json({ message: "Payment could not be verified" });
      // Authenticated as the customer, but the payment record is written
      // through the system identity so payments stay append-only for app roles.
      const payment = await getRecordPayment()(session);
      if (!payment)
        return res
          .status(403)
          .json({ message: "Payment could not be verified" });
      res.json({
        success: true,
        amount: payment.amount,
        transactionId: payment.transactionId,
        serviceTitle: payment.serviceTitle,
      });
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.get("/api/payments/my", verifyToken, verifyCustomer, async (req, res) => {
  try {
    res.json(
      await req.db.payments
        .find({ customerEmail: req.user.email })
        .sort({ paidAt: -1 })
        .toArray(),
    );
  } catch (error) {
    safeError(res, error);
  }
});

app.patch("/api/users/profile", verifyToken, async (req, res) => {
  try {
    const { fields, error } = validateProfileUpdate(req.body);
    if (error) return res.status(400).json({ message: error });
    await req.db.users.updateOne({ email: req.user.email }, { $set: fields });
    res.json({ success: true });
  } catch (error) {
    safeError(res, error);
  }
});
app.get("/api/admin/users", verifyToken, verifyAdmin, async (req, res) => {
  try {
    res.json(
      await req.db.users
        .find(
          {},
          {
            projection: {
              name: 1,
              email: 1,
              image: 1,
              role: 1,
              phone: 1,
              area: 1,
              createdAt: 1,
            },
          },
        )
        .toArray(),
    );
  } catch (error) {
    safeError(res, error);
  }
});
app.patch(
  "/api/admin/users/:id/role",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const id = idFilter(req.params.id);
      if (!id || !["customer", "technician", "admin"].includes(req.body.role))
        return res.status(400).json({ message: "Invalid role" });
      if (req.user.email === (await req.db.users.findOne({ _id: id }))?.email)
        return res
          .status(400)
          .json({ message: "You cannot change your own role" });
      const result = await req.db.users.updateOne(
        { _id: id },
        { $set: { role: req.body.role } },
      );
      res.json({ modifiedCount: result.modifiedCount });
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.patch(
  "/api/admin/services/:id/approval",
  verifyToken,
  verifyAdmin,
  async (req, res) => {
    try {
      const id = idFilter(req.params.id);
      const approvalStatus = req.body.approvalStatus;
      if (!id || !["approved", "rejected"].includes(approvalStatus))
        return res.status(400).json({ message: "Invalid approval status" });
      // Admins may approve or reject a service from any status.
      const result = await req.db.services.updateOne(
        { _id: id },
        { $set: { approvalStatus, reviewedAt: new Date() } },
      );
      res.json({ modifiedCount: result.modifiedCount });
    } catch (error) {
      safeError(res, error);
    }
  },
);
app.get("/api/admin/services", verifyToken, verifyAdmin, async (req, res) => {
  try {
    res.json(await req.db.services.find({}).sort({ createdAt: -1 }).toArray());
  } catch (error) {
    safeError(res, error);
  }
});
app.get("/api/admin/bookings", verifyToken, verifyAdmin, async (req, res) => {
  try {
    res.json(await req.db.bookings.find({}).sort({ createdAt: -1 }).toArray());
  } catch (error) {
    safeError(res, error);
  }
});
app.get("/api/admin/payments", verifyToken, verifyAdmin, async (req, res) => {
  try {
    res.json(await req.db.payments.find({}).sort({ paidAt: -1 }).toArray());
  } catch (error) {
    safeError(res, error);
  }
});

// Public platform stats. Counts only, no personal data. Runs through the
// `system` DB identity (services find + bookings find).
app.get("/api/stats", async (req, res) => {
  try {
    res.set("Cache-Control", "public, max-age=300");
    const db = getDb("system");
    const [approvedServices, completedJobs, technicians] = await Promise.all([
      db
        .collection("services")
        .countDocuments({ approvalStatus: "approved", isAvailable: true }),
      db.collection("bookings").countDocuments({ status: "completed" }),
      db.collection("services").distinct("technicianEmail", {
        approvalStatus: "approved",
        isAvailable: true,
      }),
    ]);
    res.json({
      technicians: technicians.length,
      approvedServices,
      completedJobs,
    });
  } catch (error) {
    safeError(res, error);
  }
});

if (process.env.VERCEL !== "1")
  app.listen(port, () => console.log(`FixMate API listening on ${port}`));
export default app;
