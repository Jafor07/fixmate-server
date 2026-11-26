export const JOB_TRANSITIONS = Object.freeze({
  requested: ["accepted", "rejected", "cancelled"],
  accepted: ["in-progress"],
  "in-progress": ["completed"],
  rejected: [],
  completed: [],
  cancelled: [],
});

export function canTransition(from, to, actorRole) {
  if (!JOB_TRANSITIONS[from]?.includes(to)) return false;
  if (to === "cancelled")
    return actorRole === "customer" && from === "requested";
  return actorRole === "technician";
}

export function isPaymentEligible(booking, customerEmail) {
  return (
    booking?.customerEmail === customerEmail &&
    booking.status === "completed" &&
    booking.paymentStatus === "unpaid" &&
    Number(booking.finalAmount) > 0
  );
}
