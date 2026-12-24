import { resolveSession } from "../utils/session.util.js";
import { verifyAccessToken } from "../utils/jwt.util.js";

// Verifies the JWT, then loads the caller's current role from the database, and
// attaches { sub, companyId, accountType, role } to req.auth
export async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  let payload;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
  try {
    const session = await resolveSession(payload);
    if (!session) return res.status(401).json({ error: "Your account is no longer active" });
    req.auth = session;
    next();
  } catch (err) {
    next(err);
  }
}

// Usage: router.get("/x", authenticate, authorize("MANAGER", "FINANCE"), handler)
export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) return res.status(401).json({ error: "Not authenticated" });
    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({ error: "Forbidden: insufficient role" });
    }
    next();
  };
}

// Usage: router.post("/x", authenticate, requireInternal, handler)
// Blocks CUSTOMER-token requests from internal-only endpoints (quotation
// building, approvals) without caring which internal role it is.
export function requireInternal(req, res, next) {
  if (!req.auth) return res.status(401).json({ error: "Not authenticated" });
  if (req.auth.accountType !== "INTERNAL") {
    return res.status(403).json({ error: "Forbidden: internal users only" });
  }
  next();
}

// Blocks internal tokens from customer-only portal endpoints.
export function requireCustomer(req, res, next) {
  if (!req.auth) return res.status(401).json({ error: "Not authenticated" });
  if (req.auth.accountType !== "CUSTOMER") {
    return res.status(403).json({ error: "Forbidden: customers only" });
  }
  next();
}
