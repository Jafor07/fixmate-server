export function createRecordPayment({ bookings, payments, toBookingId }) {
  async function markBookingPaid(bookingId) {
    await bookings.updateOne(
      { _id: bookingId, paymentStatus: "unpaid" },
      {
        $set: { paymentStatus: "paid" },
        $push: { statusHistory: { status: "paid", changedAt: new Date() } },
      },
    );
  }

  return async function recordPayment(session) {
    if (session?.payment_status !== "paid" || !session.metadata?.bookingId)
      return null;
    const bookingId = toBookingId(session.metadata.bookingId);
    if (!bookingId) return null;
    const existing = await payments.findOne({
      $or: [
        { stripeSessionId: session.id },
        { bookingId: bookingId.toString() },
      ],
    });
    if (existing) {
      await markBookingPaid(bookingId);
      return existing;
    }
    const booking = await bookings.findOne({
      _id: bookingId,
      customerEmail: session.metadata.customerEmail,
    });
    if (
      !booking ||
      booking.status !== "completed" ||
      booking.paymentStatus !== "unpaid" ||
      !(Number(booking.finalAmount) > 0) ||
      Math.round(Number(booking.finalAmount) * 100) !==
        Number(session.amount_total)
    )
      return null;
    const payment = {
      bookingId: booking._id.toString(),
      serviceTitle: booking.serviceTitle,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      technicianName: booking.technicianName,
      technicianEmail: booking.technicianEmail,
      amount: Number(session.amount_total) / 100,
      currency: session.currency || "usd",
      transactionId: String(session.payment_intent || ""),
      stripeSessionId: session.id,
      paymentStatus: "paid",
      paidAt: new Date(),
    };
    let saved = payment;
    try {
      const result = await payments.insertOne(payment);
      saved = { ...payment, _id: result.insertedId };
    } catch (error) {
      if (error.code !== 11000) throw error;
      saved = await payments.findOne({
        $or: [
          { stripeSessionId: session.id },
          { bookingId: booking._id.toString() },
        ],
      });
      if (!saved) throw error;
    }
    await markBookingPaid(booking._id);
    return saved;
  };
}
