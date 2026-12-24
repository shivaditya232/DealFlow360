import prisma from "../config/prisma.js";
import { hashPassword, comparePassword } from "../utils/password.util.js";
import { signAccessToken } from "../utils/jwt.util.js";
import { assertNotRateLimited, recordFailedAttempt, clearFailedAttempts } from "../utils/rateLimit.util.js";
import { httpError } from "../utils/httpError.js";
import { isForeignKeyError } from "../utils/prismaError.util.js";
import { isEmailVerified, consumeEmailVerification, verifyOtp } from "./otp.service.js";

// Login always needs an EXISTING company (you can't log in to a workspace
// that hasn't been created yet).
async function resolveCompany(companySlug) {
  const company = await prisma.company.findUnique({ where: { slug: companySlug } });
  if (!company) throw httpError(404, "Company not found");
  return company;
}

// Turns "my-new-company" into "My New Company" — good enough as a default
// display name; nothing currently lets a company rename itself later.
function deriveCompanyName(slug) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

// Signup, unlike login, can create the company: if this is the first person
// to use this companySlug, they're standing up a brand-new workspace and
// become its ADMIN. If the slug already exists, they're joining a workspace
// someone else already created.
async function resolveOrCreateCompany(companySlug) {
  const existing = await prisma.company.findUnique({ where: { slug: companySlug } });
  if (existing) return { company: existing, isNewCompany: false };

  const company = await prisma.company.create({
    data: { slug: companySlug, name: deriveCompanyName(companySlug) },
  });
  return { company, isNewCompany: true };
}

function buildToken({ id, companyId, accountType, role }) {
  return signAccessToken({ sub: id, companyId, accountType, role: role ?? null });
}

function assertActive(user) {
  if (!user.isActive) {
    throw httpError(403, "This account isn't active. Ask an admin of your company to approve it.");
  }
}

// role is intentionally NOT accepted from the caller here — see below.
export async function signup({ companySlug, accountType, email, password, name }) {
  // Email must have been OTP-verified (POST /api/otp/request then /api/otp/verify)
  // within the last 15 minutes before signup will create anything. This is what
  // actually confirms the address is real/reachable, not just well-formed.
  if (!(await isEmailVerified(email))) {
    throw httpError(400, "Please verify your email with the OTP before creating an account.");
  }

  const passwordHash = await hashPassword(password);

  if (accountType === "INTERNAL") {
    // Signup (unlike login) may create the company: first person to use a
    // given companySlug stands up that workspace and becomes its ADMIN.
    // Anyone signing up after that is JOINING an existing workspace, and can
    // only ever self-register as SALES_REP — MANAGER/FINANCE/ADMIN are never
    // accepted from the client (that was the original privilege-escalation
    // bug: any caller could POST role:"ADMIN" and grant themselves admin on
    // someone else's company). Knowing a company's slug proves nothing, so a
    // joiner stays inactive until an Admin approves them on the Team page.
    const { company, isNewCompany } = await resolveOrCreateCompany(companySlug);
    const role = isNewCompany ? "ADMIN" : "SALES_REP";

    const existing = await prisma.user.findUnique({
      where: { companyId_email: { companyId: company.id, email } },
    });
    if (existing) throw httpError(409, "An account with this email already exists in this company");

    const user = await prisma.user.create({
      data: { companyId: company.id, email, passwordHash, name, role, isActive: isNewCompany },
    });
    await consumeEmailVerification(email);
    if (!user.isActive) {
      return {
        pendingApproval: true,
        message: `Your account was created. An admin of ${company.name} has to approve it before you can sign in.`,
      };
    }
    const token = buildToken({ id: user.id, companyId: company.id, accountType, role: user.role });
    return {
      token,
      landing: "DASHBOARD",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      company: { id: company.id, slug: company.slug, name: company.name, isNewCompany },
    };
  }

  // accountType === "CUSTOMER" — customers can only join a company that
  // already exists (a customer can't stand up someone else's workspace).
  const company = await resolveCompany(companySlug);

  // The Customer row may already exist if a rep created it while building a
  // quotation, just with no portal password yet.
  const existingCustomer = await prisma.customer.findUnique({
    where: { companyId_email: { companyId: company.id, email } },
  });

  let customer;
  if (existingCustomer) {
    if (existingCustomer.portalPasswordHash) {
      throw httpError(409, "This customer already has a portal account");
    }
    customer = await prisma.customer.update({
      where: { id: existingCustomer.id },
      data: { portalPasswordHash: passwordHash, name },
    });
  } else {
    customer = await prisma.customer.create({
      data: { companyId: company.id, email, name, portalPasswordHash: passwordHash },
    });
  }

  await consumeEmailVerification(email);
  const token = buildToken({ id: customer.id, companyId: company.id, accountType, role: null });
  return {
    token,
    landing: "PORTAL",
    customer: { id: customer.id, name: customer.name, email: customer.email },
  };
}

// Admin-only (gated at the route level, authorize("ADMIN")) — creates a
// MANAGER/FINANCE/SALES_REP/ADMIN teammate directly in the CALLER's own
// company. This is the invite-flow follow-up flagged in signup() above:
// there was previously no way at all to grant MANAGER/FINANCE, since
// self-signup forces every joiner to SALES_REP. Still requires the same
// OTP-verified-email gate signup() uses (isEmailVerified/
// consumeEmailVerification) — this replaces the self-registration FORM
// with an admin-driven one, not identity verification.
// List of existing internal users in the caller's company — lets the Admin
// see who's already on the team (avoid duplicate invites, confirm a role
// stuck) alongside the create form above.
export async function listTeamMembers(companyId) {
  return prisma.user.findMany({
    where: { companyId },
    select: { id: true, name: true, email: true, role: true, isActive: true },
    orderBy: [{ isActive: "asc" }, { name: "asc" }],
  });
}

export async function createTeamMember(companyId, { name, email, password, role }) {
  if (!(await isEmailVerified(email))) {
    throw httpError(400, "Please verify this email with the OTP before creating the account.");
  }

  const existing = await prisma.user.findUnique({
    where: { companyId_email: { companyId, email } },
  });
  if (existing) throw httpError(409, "An account with this email already exists in this company");

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: { companyId, email, passwordHash, name, role },
  });
  await consumeEmailVerification(email);

  return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

// Admin-only — edit a teammate's name/role in place. Was previously
// write-once at creation (no way to promote/demote a role, or fix a typo'd
// name, without hand-editing the DB). Scoped to companyId so an Admin can
// never touch another company's user by guessing an id. Guards against an
// Admin demoting themselves out of the only ADMIN seat in the company —
// same "don't lock yourself out" reasoning as removeTeamMember below.
export async function updateTeamMember(companyId, userId, { name, role, isActive }) {
  const existing = await prisma.user.findFirst({ where: { id: userId, companyId } });
  if (!existing) throw httpError(404, "Team member not found");

  const losesAdmin = (role && role !== "ADMIN") || isActive === false;
  if (losesAdmin && existing.role === "ADMIN" && existing.isActive) {
    const adminCount = await prisma.user.count({ where: { companyId, role: "ADMIN", isActive: true } });
    if (adminCount <= 1) {
      throw httpError(409, "Can't demote the only Admin in the company — promote someone else first.");
    }
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(role !== undefined ? { role } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    },
  });
  return { user: { id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive } };
}

// Admin-only — remove a teammate. Blocks removing yourself (avoids an Admin
// locking themselves out mid-session) and removing the last remaining Admin
// in the company. Someone with history (quotations, approvals, audit logs) can't
// be deleted without corrupting it, so their account is deactivated instead:
// they lose access at once and their past work keeps their name on it.
export async function removeTeamMember(companyId, userId, callerId) {
  const existing = await prisma.user.findFirst({ where: { id: userId, companyId } });
  if (!existing) throw httpError(404, "Team member not found");

  if (userId === callerId) {
    throw httpError(400, "You can't remove your own account.");
  }

  if (existing.role === "ADMIN" && existing.isActive) {
    const adminCount = await prisma.user.count({ where: { companyId, role: "ADMIN", isActive: true } });
    if (adminCount <= 1) {
      throw httpError(409, "Can't remove the only Admin in the company — promote someone else first.");
    }
  }

  try {
    await prisma.user.delete({ where: { id: userId } });
  } catch (err) {
    if (!isForeignKeyError(err)) throw err;
    await prisma.user.update({ where: { id: userId }, data: { isActive: false } });
    return { id: userId, deleted: false, deactivated: true };
  }
  return { id: userId, deleted: true };
}

export async function login({ companySlug, email, password }) {
  const company = await resolveCompany(companySlug);

  // Redis-backed brute-force guard, scoped per company+email so one bad actor
  // can't lock out unrelated accounts.
  await assertNotRateLimited(companySlug, email);

  const user = await prisma.user.findUnique({
    where: { companyId_email: { companyId: company.id, email } },
  });
  if (user) {
    const ok = await comparePassword(password, user.passwordHash);
    if (!ok) {
      await recordFailedAttempt(companySlug, email);
      throw httpError(401, "Invalid credentials");
    }
    await clearFailedAttempts(companySlug, email);
    assertActive(user);
    const token = buildToken({ id: user.id, companyId: company.id, accountType: "INTERNAL", role: user.role });
    return {
      token,
      landing: "DASHBOARD",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }

  const customer = await prisma.customer.findUnique({
    where: { companyId_email: { companyId: company.id, email } },
  });
  if (customer && customer.portalPasswordHash) {
    const ok = await comparePassword(password, customer.portalPasswordHash);
    if (!ok) {
      await recordFailedAttempt(companySlug, email);
      throw httpError(401, "Invalid credentials");
    }
    await clearFailedAttempts(companySlug, email);
    const token = buildToken({ id: customer.id, companyId: company.id, accountType: "CUSTOMER", role: null });
    return {
      token,
      landing: "PORTAL",
      customer: { id: customer.id, name: customer.name, email: customer.email },
    };
  }

  await recordFailedAttempt(companySlug, email);
  throw httpError(401, "Invalid credentials");
}

export async function otpLogin({ email, otp, companySlug }) {
  // A company that doesn't exist is an error, never "any company". Checked before
  // the OTP is used up, so a typo doesn't cost the user their code.
  const company = companySlug ? await resolveCompany(companySlug) : null;

  await verifyOtp(email, otp);
  await consumeEmailVerification(email);

  const where = { email, ...(company ? { companyId: company.id } : {}) };
  const [users, customers] = await Promise.all([
    prisma.user.findMany({ where, include: { company: true } }),
    prisma.customer.findMany({ where, include: { company: true } }),
  ]);

  if (!company && users.length + customers.length > 1) {
    throw httpError(400, "This email is used in more than one company. Please enter the company as well.");
  }

  const user = users[0];
  if (user) {
    assertActive(user);
    return {
      token: buildToken({ id: user.id, companyId: user.companyId, accountType: "INTERNAL", role: user.role }),
      landing: "DASHBOARD",
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      company: { id: user.company.id, slug: user.company.slug, name: user.company.name },
    };
  }

  const customer = customers[0];
  if (customer) {
    return {
      token: buildToken({ id: customer.id, companyId: customer.companyId, accountType: "CUSTOMER", role: null }),
      landing: "PORTAL",
      customer: { id: customer.id, name: customer.name, email: customer.email },
      company: { id: customer.company.id, slug: customer.company.slug, name: customer.company.name },
    };
  }

  throw httpError(404, "No account found associated with this email address. Please sign up.");
}

// Forgot password: the emailed OTP proves the caller owns the address.
export async function resetPassword({ companySlug, email, otp, password }) {
  const company = await resolveCompany(companySlug);
  await verifyOtp(email, otp);
  await consumeEmailVerification(email);

  const passwordHash = await hashPassword(password);
  const where = { companyId: company.id, email };
  const users = await prisma.user.updateMany({ where, data: { passwordHash } });
  if (users.count === 0) {
    // Customers without a portal password haven't signed up yet; they use signup.
    const customers = await prisma.customer.updateMany({
      where: { ...where, portalPasswordHash: { not: null } },
      data: { portalPasswordHash: passwordHash },
    });
    if (customers.count === 0) throw httpError(404, "No account found for this email in that company.");
  }
  await clearFailedAttempts(companySlug, email);
  return { message: "Password updated. You can sign in now." };
}
