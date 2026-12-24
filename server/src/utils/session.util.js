import prisma from "../config/prisma.js";

/**
 * Turns a verified token payload into the CURRENT session. The token only proves
 * who the caller is: role and access are read from the database every time, so a
 * demotion or removal takes effect immediately instead of when the token expires.
 *
 * @returns {Promise<{sub, companyId, accountType, role}|null>} null = no longer valid
 */
export async function resolveSession(payload) {
  if (payload.accountType === "INTERNAL") {
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { companyId: true, role: true, isActive: true },
    });
    if (!user || !user.isActive) return null;
    return { sub: payload.sub, companyId: user.companyId, accountType: "INTERNAL", role: user.role };
  }
  if (payload.accountType === "CUSTOMER") {
    const customer = await prisma.customer.findUnique({
      where: { id: payload.sub },
      select: { companyId: true },
    });
    if (!customer) return null;
    return { sub: payload.sub, companyId: customer.companyId, accountType: "CUSTOMER", role: null };
  }
  return null;
}
