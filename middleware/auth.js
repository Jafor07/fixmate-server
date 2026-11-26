import crypto from "node:crypto";

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

export function createApiToken(payload, secret = process.env.JWT_SECRET) {
  if (!secret) throw new Error("JWT_SECRET is not configured");
  const head = encode({ alg: "HS256", typ: "JWT" });
  const body = encode(payload);
  const input = `${head}.${body}`;
  return `${input}.${crypto.createHmac("sha256", secret).update(input).digest("base64url")}`;
}

export function verifyToken(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token || !process.env.JWT_SECRET)
    return res.status(401).json({ message: "Unauthorized" });
  try {
    const [head, body, signature] = token.split(".");
    if (!head || !body || !signature) throw new Error("Malformed token");
    const expected = crypto
      .createHmac("sha256", process.env.JWT_SECRET)
      .update(`${head}.${body}`)
      .digest();
    const actual = Buffer.from(signature, "base64url");
    if (
      actual.length !== expected.length ||
      !crypto.timingSafeEqual(actual, expected)
    )
      throw new Error("Invalid signature");
    const claims = JSON.parse(Buffer.from(body, "base64url").toString());
    if (
      !Number.isFinite(claims.exp) ||
      claims.exp <= Date.now() / 1000 ||
      !claims.email
    )
      throw new Error("Expired or incomplete token");
    req.user = claims;
    next();
  } catch {
    res.status(401).json({ message: "Unauthorized" });
  }
}

const requireRole = (role) => (req, res, next) =>
  req.user?.role === role
    ? next()
    : res.status(403).json({ message: "Forbidden" });

export const verifyCustomer = requireRole("customer");
export const verifyTechnician = requireRole("technician");
export const verifyAdmin = requireRole("admin");
