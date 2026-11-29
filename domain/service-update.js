import { validateServiceUpdate } from "./service-validation.js";

const CONTENT_FIELDS = Object.freeze([
  "title",
  "category",
  "description",
  "image",
  "basePrice",
  "estimatedDuration",
  "serviceMode",
  "serviceArea",
]);

export function prepareServiceUpdate(fields, now = new Date(), current = {}) {
  const error = validateServiceUpdate(fields);
  if (error) return { error, update: null };
  if (!Object.keys(fields).length)
    return { error: "Provide at least one service field to update", update: null };
  const contentChanged = CONTENT_FIELDS.some(
    (field) => field in fields && !Object.is(current[field], fields[field]),
  );
  return {
    error: null,
    update: {
      ...fields,
      ...(contentChanged ? { approvalStatus: "pending" } : {}),
      updatedAt: now,
    },
  };
}

