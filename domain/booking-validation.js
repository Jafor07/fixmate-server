export function validateBookingRequest({
  customerPhone,
  address,
  preferredDate,
  problemDescription,
}) {
  const serviceDate = new Date(preferredDate);
  if (
    typeof customerPhone !== "string" ||
    customerPhone.trim().length < 7 ||
    customerPhone.trim().length > 24 ||
    typeof address !== "string" ||
    address.trim().length < 8 ||
    address.trim().length > 250 ||
    !Number.isFinite(serviceDate.getTime()) ||
    serviceDate < new Date(new Date().setHours(0, 0, 0, 0)) ||
    typeof problemDescription !== "string" ||
    problemDescription.trim().length < 20 ||
    problemDescription.length > 1500
  ) {
    return "Please complete all request details with valid values";
  }
  return null;
}

