import prisma from "../config/prisma.js";
import { httpError } from "../utils/httpError.js";
import { broadcast } from "../sockets/index.js";

// ─── List pending approvals for a rep/finance user ────────────────────────────

/**
 * Returns quotations that have a pending ApprovalStep matching the caller's role.
 * Only shows the NEXT unacted step per quotation (lowest stepOrder with status=PENDING).
 *
 * Bug fix: approval.routes.js authorizes MANAGER, FINANCE, *and* ADMIN to hit
 * these endpoints, but this query used to filter strictly by
 * `approverRole: role` — since ApprovalStep.approverRole is only ever
 * "MANAGER" or "FINANCE" (see approvalRouter.js), an ADMIN account could never
 * see anything here even though the route let them in and actOnApproval below
 * never checked the role either. An ADMIN is meant to be able to act on any
 * pending step (that's the whole point of granting them route access), so for
 * ADMIN we drop the approverRole filter and show every pending step company-wide.
 */
export async function listPendingApprovals(approverId, companyId, role) {
  const roleFilter = role === "ADMIN" ? {} : { approverRole: role };

  // Find quotations with a PENDING step that matches this role (or, for
  // ADMIN, any pending step at all — see comment above).
  const steps = await prisma.approvalStep.findMany({
    where: {
      quotation: { companyId, status: "PENDING_APPROVAL" },
      status: "PENDING",
      ...roleFilter,
    },
    include: {
      quotation: {
        include: {
          customer: {
            select: {
              id: true,
              name: true,
              email: true,
              tier: true,
              reliabilityScore: true, // display-only for reviewer context
            },
          },
          rep: { select: { id: true, name: true } },
          approvalSteps: { where: { status: "PENDING" }, select: { stepOrder: true } },
          lines: {
            include: { product: { select: { name: true, category: true, taxRate: true } } },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  // Only the step whose turn it is: Finance shouldn't see a quotation until the
  // Manager has signed off.
  return steps
    .filter((s) => s.stepOrder === Math.min(...s.quotation.approvalSteps.map((x) => x.stepOrder)))
    .map(({ quotation: { approvalSteps, ...quotation }, ...step }) => ({ ...step, quotation }));
}

// ─── Act on a pending approval ────────────────────────────────────────────────

/**
 * APPROVE / REJECT / RETURN a quotation's current pending ApprovalStep.
 *
 * APPROVE: marks step done, advances chain or confirms quotation.
 * REJECT:  closes quotation as REJECTED, notifies all watchers.
 * RETURN:  moves quotation back to DRAFT so the rep can edit and resubmit it. It
 *          must not be NEGOTIATING: the customer could accept the refused discount.
 *
 * Bug fix: this used to find the current pending step and act on it with no
 * check at all that the CALLER's own role matched that step's approverRole.
 * approval.routes.js authorizes MANAGER, FINANCE and ADMIN onto this endpoint
 * as a group, so on a high-discount quotation with both a Manager step and a
 * Finance step queued, a MANAGER could hit this route and approve/reject the
 * Finance step too (and vice versa) — the two supposedly separate sign-offs
 * were both reachable by either role. Same ADMIN carve-out as
 * listPendingApprovals above: ADMIN can act on any pending step regardless
 * of its approverRole, everyone else is locked to their own role's step.
 */
export async function actOnApproval(approverId, companyId, role, quotationId, { action, reason }) {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, companyId, status: "PENDING_APPROVAL" },
    include: {
      approvalSteps: { orderBy: { stepOrder: "asc" } },
    },
  });

  if (!quotation) throw httpError(404, "Quotation not found or not pending approval");

  // Find the current active step (lowest-order PENDING step in the chain)
  const currentStep = quotation.approvalSteps.find(
    (s) => s.status === "PENDING" && s.approverRole !== null
  );

  if (!currentStep) {
    throw httpError(409, "No pending approval step found for this quotation");
  }

  // Lock the step to its own approverRole — ADMIN is the only role allowed
  // to act across roles.
  if (role !== "ADMIN" && currentStep.approverRole !== role) {
    throw httpError(403, `This step needs ${currentStep.approverRole} approval — not yours to act on`);
  }

  // Nobody signs off their own quotation, unless they are the only person in the
  // company who could.
  if (quotation.repId === approverId) {
    const otherApprover = await prisma.user.findFirst({
      where: {
        companyId,
        isActive: true,
        id: { not: approverId },
        role: { in: [currentStep.approverRole, "ADMIN"] },
      },
      select: { id: true },
    });
    if (otherApprover) throw httpError(403, "You can't approve your own quotation. Another approver has to review it.");
  }

  const now = new Date();
  const stepStatus = { APPROVE: "APPROVED", REJECT: "REJECTED", RETURN: "RETURNED" }[action];
  const nextStep =
    action === "APPROVE"
      ? quotation.approvalSteps.find((s) => s.stepOrder > currentStep.stepOrder && s.status === "PENDING")
      : null;
  // Final approval lands on APPROVED, not CONFIRMED: only the customer confirms.
  const newStatus = nextStep
    ? "PENDING_APPROVAL"
    : { APPROVE: "APPROVED", REJECT: "REJECTED", RETURN: "DRAFT" }[action];

  await prisma.$transaction(async (tx) => {
    // Conditional updates: if someone else acted a moment ago, only one wins.
    const claimedQuotation = await tx.quotation.updateMany({
      where: { id: quotationId, status: "PENDING_APPROVAL" },
      data: { status: newStatus, lastActivityAt: now },
    });
    const claimedStep = await tx.approvalStep.updateMany({
      where: { id: currentStep.id, status: "PENDING" },
      data: { status: stepStatus, approverId, actedAt: now, reason: reason ?? null },
    });
    if (claimedQuotation.count === 0 || claimedStep.count === 0) {
      throw httpError(409, "Someone else already acted on this approval. Please refresh.");
    }
    if (action !== "APPROVE") {
      await tx.approvalStep.deleteMany({ where: { quotationId, status: "PENDING" } });
    }

    await tx.auditLog.create({
      data: {
        companyId,
        userId: approverId,
        entityType: "ApprovalStep",
        entityId: currentStep.id,
        action: stepStatus,
        metadata: { reason, quotationId, approverRole: currentStep.approverRole },
      },
    });
    if (newStatus === "APPROVED") {
      await tx.auditLog.create({
        data: {
          companyId,
          userId: approverId,
          entityType: "Quotation",
          entityId: quotationId,
          action: "APPROVED",
          metadata: { approvedViaChain: true, finalApprover: approverId },
        },
      });
    }
  });

  if (nextStep) {
    broadcast(quotationId, {
      event: "APPROVAL_STEP_APPROVED",
      approvedStep: currentStep.approverRole,
      nextStep: nextStep.approverRole,
    });
    return { quotationId, status: newStatus, nextStep: nextStep.approverRole };
  }

  broadcast(quotationId, {
    event: {
      APPROVE: "QUOTATION_APPROVED",
      REJECT: "QUOTATION_REJECTED",
      RETURN: "QUOTATION_RETURNED_FOR_REVISION",
    }[action],
    actedBy: approverId,
    reason,
  });
  return { quotationId, status: newStatus };
}

// ─── Detail view for the Approval Detail screen ────────────────────────────
// Added on top of the friend's approve/reject/return logic above — read-only,
// doesn't touch anything else in this file. Full step history + audit trail
// for one quotation (listPendingApprovals only returns steps pending for the
// CALLER's role, not the whole chain, so that alone can't render Screen 6).
export async function getApprovalDetail(companyId, quotationId) {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, companyId },
    include: {
      customer: {
        include: {
          scoreEvents: {
            orderBy: { createdAt: "desc" },
            take: 1,
            include: { scoreReason: { select: { label: true } } },
          },
        },
      },
      lines: { include: { product: true } },
      approvalSteps: { include: { approver: { select: { name: true } } }, orderBy: { stepOrder: "asc" } },
    },
  });
  if (!quotation) throw httpError(404, "Quotation not found");

  const auditTrail = await prisma.auditLog.findMany({
    where: { companyId, entityId: quotationId },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  // ApprovalStep audit rows are logged with entityId = the step id, not the
  // quotation id (see actOnApproval above) — pull those in too via metadata.
  const stepAudit = await prisma.auditLog.findMany({
    where: { companyId, entityType: "ApprovalStep", metadata: { path: ["quotationId"], equals: quotationId } },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
  });
  const combinedAudit = [...auditTrail, ...stepAudit].sort((a, b) => a.createdAt - b.createdAt);

  const lastScoreEvent = quotation.customer.scoreEvents?.[0];

  return {
    id: quotation.id,
    status: quotation.status,
    blendedRiskScore: quotation.blendedRiskScore,
    customer: {
      id: quotation.customer.id,
      name: quotation.customer.name,
      tier: quotation.customer.tier,
      reliabilityScore: quotation.customer.reliabilityScore,
      latestScoreReason: lastScoreEvent?.scoreReason?.label ?? lastScoreEvent?.note ?? "No recent score changes",
    },
    lines: quotation.lines.map((line) => ({
      id: line.id,
      productName: line.product.name,
      category: line.product.category,
      discountPercent: Number(line.discountPercent),
      limit: Math.min(Number(line.categoryLimitAtTime), Number(line.tierLimitAtTime)),
      overagePoints: Math.max(
        0,
        Number(line.discountPercent) - Math.min(Number(line.categoryLimitAtTime), Number(line.tierLimitAtTime))
      ),
    })),
    approvalSteps: quotation.approvalSteps.map((s) => ({
      id: s.id,
      approverRole: s.approverRole,
      status: s.status,
      approver: s.approver?.name ?? null,
      actedAt: s.actedAt,
      reason: s.reason,
      stepOrder: s.stepOrder,
    })),
    auditTrail: combinedAudit.map((a) => ({
      user: a.user?.name ?? "System",
      action: a.action,
      date: a.createdAt,
      note: a.metadata?.reason ?? null,
    })),
  };
}
