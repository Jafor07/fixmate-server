export const SERVICE_CATEGORIES = Object.freeze([
  "Smartphone",
  "Laptop & PC",
  "AC",
  "Refrigerator",
  "TV",
  "Washing Machine",
  "Electrical",
]);

const MODES = ["Home Visit", "Shop Drop-off"];

export function validateServiceDraft({
  title,
  category,
  description,
  image,
  basePrice,
  estimatedDuration,
  serviceMode,
  serviceArea,
}) {
  if (
    typeof title !== "string" ||
    title.trim().length < 4 ||
    title.length > 100
  )
    return "Service title must be between 4 and 100 characters";
  if (!SERVICE_CATEGORIES.includes(category))
    return "Choose a valid service category";
  if (
    typeof description !== "string" ||
    description.trim().length < 20 ||
    description.length > 2000
  )
    return "Description must be between 20 and 2,000 characters";
  if (typeof image !== "string" || !image.startsWith("https://"))
    return "Choose a valid service image";
  if (typeof estimatedDuration !== "string" || !estimatedDuration.trim())
    return "Estimated duration is required";
  if (typeof serviceArea !== "string" || !serviceArea.trim())
    return "Service area is required";
  if (!MODES.includes(serviceMode)) return "Choose a valid service mode";
  if (!Number.isFinite(Number(basePrice)) || Number(basePrice) <= 0)
    return "Starting price must be greater than zero";
  return null;
}

export function validateServiceUpdate(fields) {
  if ("basePrice" in fields) {
    fields.basePrice = Number(fields.basePrice);
    if (!Number.isFinite(fields.basePrice) || fields.basePrice <= 0)
      return "Starting price must be greater than zero";
  }
  if ("category" in fields && !SERVICE_CATEGORIES.includes(fields.category))
    return "Choose a valid service category";
  if ("serviceMode" in fields && !MODES.includes(fields.serviceMode))
    return "Choose a valid service mode";
  if (
    "title" in fields &&
    (typeof fields.title !== "string" ||
      fields.title.trim().length < 4 ||
      fields.title.length > 100)
  )
    return "Service title must be between 4 and 100 characters";
  if (
    "description" in fields &&
    (typeof fields.description !== "string" ||
      fields.description.trim().length < 20 ||
      fields.description.length > 2000)
  )
    return "Description must be between 20 and 2,000 characters";
  if (
    "image" in fields &&
    (typeof fields.image !== "string" || !fields.image.startsWith("https://"))
  )
    return "Choose a valid service image";
  if ("isAvailable" in fields && typeof fields.isAvailable !== "boolean")
    return "Availability must be true or false";
  if (
    "serviceArea" in fields &&
    (typeof fields.serviceArea !== "string" || !fields.serviceArea.trim())
  )
    return "Service area is required";
  return null;
}
