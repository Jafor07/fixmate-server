const PROFILE_LIMITS = Object.freeze({
  name: [2, 80],
  phone: [7, 24],
  area: [2, 100],
  bio: [0, 500],
});

export function validateProfileUpdate(input = {}) {
  const fields = {};
  for (const [key, [min, max]] of Object.entries(PROFILE_LIMITS)) {
    if (input[key] === undefined) continue;
    if (typeof input[key] !== "string")
      return { fields: {}, error: `Profile ${key} must be text` };
    const value = input[key].trim();
    if (key !== "name" && value === "") {
      fields[key] = "";
      continue;
    }
    if (value.length < min || value.length > max)
      return {
        fields: {},
        error: `Profile ${key} must be between ${min} and ${max} characters`,
      };
    fields[key] = value;
  }
  if (input.image !== undefined) {
    try {
      const image = new URL(input.image);
      if (image.protocol !== "https:") throw new Error("Invalid protocol");
      fields.image = image.toString();
    } catch {
      return { fields: {}, error: "Profile photo must be an HTTPS URL" };
    }
  }
  if (!Object.keys(fields).length)
    return { fields, error: "Provide at least one profile field to update" };
  return { fields, error: null };
}

