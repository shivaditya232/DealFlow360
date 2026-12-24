import prisma from "../config/prisma.js";
import { httpError } from "../utils/httpError.js";
import { computeBlendedRiskScore, fetchCurrentLimits } from "../utils/riskCalculator.js";
import { resolveApprovalSteps } from "../utils/approvalRouter.js";
import { billingEventStatus } from "./billing.service.js";
import { broadcast } from "../sockets/index.js";
import { processConfirmedOrder } from "./orderProcessing.service.js";
import { computeCycleTotal, computeLineTotal, roundMoney } from "../utils/pricing.util.js";

const PROPOSAL_TTL_MS = 72 * 60 * 60 * 1000;
const NEGOTIABLE_STATUSES = ["APPROVED", "NEGOTIATING"];

// ─── Helpers ──────────────────────────────────────────────────────────────────
//
// Portal access is decided by customerId alone. Reps may sell to customers of any
// company on the platform, so a quotation's companyId (the seller) can differ from
// the customer's own; everything written here uses the quotation's companyId.

function assertQuotationOwnership(quotation, customerId) {
  if (!quotation || quotation.customerId !== customerId) {
    throw httpError(403, "Quotation not found or access denied");
  }
}

function assertQuotationNegotiable(quotation) {
  if (!NEGOTIABLE_STATUSES.includes(quotation.status)) {
    throw httpError(409, `Quotation is not open for negotiation (status: ${quotation.status})`);
  }
  const now = new Date();
  if ((quotation.expiresAt && quotation.expiresAt < now) ||
      (quotation.confirmationDeadline && quotation.confirmationDeadline < now)) {
    throw httpError(409, "This quotation has expired. Please ask your sales rep for an updated one.");
  }
}

// Moves the quotation to `data.status` only if it is still open, and locks its row
// until the transaction ends. Every write path below goes through this first, so
// two simultaneous requests can't both confirm the same order.
async function claimQuotation(tx, quotationId, data) {
  const { count } = await tx.quotation.updateMany({
    where: { id: quotationId, status: { in: NEGOTIABLE_STATUSES } },
    data: { ...data, lastActivityAt: new Date() },
  });
  if (count === 0) throw httpError(409, "This quotation was already updated. Please refresh.");
}

// Same idea for a proposal: only one response can win.
async function claimProposal(tx, proposalId, status) {
  const { count } = await tx.negotiationProposal.updateMany({
    where: {
      id: proposalId,
      status: "PENDING",
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    data: { status, respondedAt: new Date() },
  });
  if (count === 0) throw httpError(409, "This proposal has expired or was already answered.");
}

// ─── Portal: view quotations ───────────────────────────────────────────────────

// Portal-visible statuses — what a customer can actually see
// Bug fix: FULFILLED was missing here, so the instant a quotation finished
// shipping/backorder-resolution it VANISHED from the customer's Quotations
// list entirely (filtered out server-side) instead of showing as Fulfilled —
// looked to the customer like it was stuck on whatever status it had last,
// since there was nowhere left to see the new one.
const PORTAL_VISIBLE_STATUSES = ["APPROVED", "NEGOTIATING", "CONFIRMED", "PENDING_APPROVAL", "FULFILLED"];

/**
 * Lists all quotations visible to a customer on the portal.
 * Supports optional ?status= filter for dashboard tabs.
 * Returns orderTotal and lineCount computed from lines.
 *
 * @param {string} customerId
 * @param {string|undefined} statusFilter  - optional QuotationStatus value
 */
export async function listPortalQuotations(customerId, statusFilter) {
  const validFilter =
    statusFilter && PORTAL_VISIBLE_STATUSES.includes(statusFilter)
      ? statusFilter
      : undefined;

  const quotations = await prisma.quotation.findMany({
    where: {
      customerId,
      status: validFilter ? validFilter : { in: PORTAL_VISIBLE_STATUSES },
    },
    orderBy: { lastActivityAt: "desc" },
    select: {
      id: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      expiresAt: true,
      confirmationDeadline: true,
      lastActivityAt: true,
      lines: {
        select: {
          unitPrice: true,
          quantity: true,
          discountPercent: true,
          product: { select: { taxRate: true } },
        },
      },
    },
  });

  return quotations.map(({ lines, ...q }) => {
    const orderTotal = lines.reduce(
      (sum, l) => sum + computeLineTotal({ ...l, taxRate: l.product.taxRate }),
      0
    );
    return {
      ...q,
      lineCount: lines.length,
      orderTotal: roundMoney(orderTotal),
    };
  });
}

/**
 * Returns a single quotation with line detail — only if it belongs to this customer
 * and is in a portal-visible status. Fields are listed explicitly: risk score,
 * discount limits and other internal columns must not reach the customer.
 */
export async function getPortalQuotation(customerId, quotationId) {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, customerId, status: { in: PORTAL_VISIBLE_STATUSES } },
    select: {
      id: true,
      companyId: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      lastActivityAt: true,
      expiresAt: true,
      confirmationDeadline: true,
      promisedDeliveryDate: true,
      lines: {
        select: {
          id: true,
          quantity: true,
          unitPrice: true,
          discountPercent: true,
          lineType: true,
          billingCycle: true,
          customTenureMonths: true,
          product: { select: { name: true, category: true, unit: true, taxRate: true } },
          variant: { select: { attributeName: true, attributeValue: true } },
        },
      },
      // Full history for the chat view, oldest first.
      negotiationProposals: {
        select: {
          id: true,
          lineId: true,
          proposedByType: true,
          proposedByUser: { select: { name: true } },
          proposedByCustomer: { select: { name: true } },
          proposedChanges: true,
          message: true,
          requestedDeliveryDate: true,
          status: true,
          expiresAt: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!quotation) throw httpError(403, "Quotation not found or access denied");
  const { companyId, negotiationProposals, ...visible } = quotation;

  // Compute line totals in application logic (not stored on the row)
  const lines = quotation.lines.map((l) => ({
    ...l,
    lineTotal: computeLineTotal({ ...l, taxRate: l.product.taxRate }),
  }));
  const orderTotal = roundMoney(lines.reduce((sum, l) => sum + l.lineTotal, 0));

  const negotiationThread = negotiationProposals.map((p) => ({
    id: p.id,
    lineId: p.lineId,
    from: p.proposedByType,
    fromName: p.proposedByUser?.name ?? p.proposedByCustomer?.name ?? p.proposedByType,
    message: p.message,
    proposedChanges: p.proposedChanges,
    requestedDeliveryDate: p.requestedDeliveryDate,
    status: p.status,
    createdAt: p.createdAt,
  }));

  const now = new Date();
  const currentProposal =
    negotiationProposals.filter((p) => p.status === "PENDING" && !(p.expiresAt && p.expiresAt < now)).pop() ?? null;

  // Activity feed — newest first, so customers have a history even when they
  // missed live events. Internal approval activity is left out.
  const auditLogs = await prisma.auditLog.findMany({
    where: {
      companyId,
      action: { notIn: ["ESCALATED", "SUBMITTED", "RE_APPROVAL_TRIGGERED", "BILLING_SKIPPED"] },
      OR: [
        { entityId: quotationId },
        { entityType: "FulfillmentSplit", metadata: { path: ["quotationId"], equals: quotationId } },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return {
    ...visible,
    negotiationThread,
    currentProposal,
    lines,
    orderTotal,
    lineCount: lines.length,
    activityFeed: auditLogs.map((log) => ({ action: log.action, createdAt: log.createdAt, note: null })),
  };
}

// ─── Portal: profile ──────────────────────────────────────────────────────────

/**
 * Returns the customer's own profile info + reliability score + last score event.
 * Decision (locked): uses ScoreReason.label as-is (internal wording).
 * lastScoreChange is null if the customer has never had a score event.
 */
export async function getProfile(customerId) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId },
    select: {
      name: true,
      email: true,
      tier: true,
      reliabilityScore: true,
      scoreEvents: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          scoreReason: { select: { label: true } },
        },
      },
    },
  });

  if (!customer) throw httpError(404, "Customer not found");

  const lastEvent = customer.scoreEvents[0] ?? null;

  return {
    name: customer.name,
    email: customer.email,
    tier: customer.tier,
    reliabilityScore: customer.reliabilityScore,
    lastScoreChange: lastEvent
      ? {
          delta: lastEvent.delta,
          reason: lastEvent.scoreReason.label,
          createdAt: lastEvent.createdAt,
        }
      : null,
  };
}

// ─── Portal: accept quotation ──────────────────────────────────────────────────

/**
 * Customer accepts the quotation as-is → CONFIRMED.
 * Writes AuditLog + broadcasts to rep's workspace.
 */
export async function acceptQuotation(customerId, quotationId) {
  const quotation = await prisma.quotation.findUnique({ where: { id: quotationId } });
  assertQuotationOwnership(quotation, customerId);
  assertQuotationNegotiable(quotation);

  await prisma.$transaction(async (tx) => {
    await claimQuotation(tx, quotationId, { status: "CONFIRMED", processingPending: true });

    // Confirming while an offer is still open is ambiguous — which terms apply?
    const pendingProposal = await tx.negotiationProposal.findFirst({
      where: { quotationId, status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      select: { proposedByType: true },
    });
    if (pendingProposal) {
      throw httpError(
        409,
        pendingProposal.proposedByType === "CUSTOMER"
          ? "Cannot confirm while your request is waiting for the sales rep's answer."
          : "Please accept or decline the sales rep's counter-offer first."
      );
    }

    await tx.auditLog.create({
      data: {
        companyId: quotation.companyId,
        entityType: "Quotation",
        entityId: quotationId,
        action: "CONFIRMED",
        metadata: { confirmedBy: customerId, confirmedByType: "CUSTOMER" },
      },
    });
  });

  broadcast(quotationId, { event: "QUOTATION_CONFIRMED", confirmedBy: customerId });
  processConfirmedOrder(quotationId);

  return { quotationId, status: "CONFIRMED" };
}

// ─── Portal: customer creates a proposal ──────────────────────────────────────

/**
 * Customer sends a message, a delivery date request and/or new terms.
 * At most one proposal per quotation is PENDING: re-sending while their own is
 * still unanswered edits it; sending while the rep's counter is open answers that
 * counter (it becomes COUNTERED) and opens a new one.
 */
export async function createProposal(
  customerId,
  quotationId,
  { lineId, proposedChanges, message, requestedDeliveryDate }
) {
  const quotation = await prisma.quotation.findUnique({
    where: { id: quotationId },
    include: { customer: { select: { tier: true } }, lines: { select: { id: true } } },
  });
  assertQuotationOwnership(quotation, customerId);
  assertQuotationNegotiable(quotation);

  if (lineId && !quotation.lines.some((l) => l.id === lineId)) {
    throw httpError(400, "That line is not part of this quotation");
  }
  // A quantity only makes sense for one line. With a single-line quotation the
  // target is obvious; otherwise the customer has to say which one.
  let targetLineId = lineId ?? null;
  if (!targetLineId && proposedChanges?.quantity !== undefined) {
    if (quotation.lines.length !== 1) throw httpError(400, "Choose which line the new quantity applies to");
    targetLineId = quotation.lines[0].id;
  }

  const data = {
    quotationId,
    lineId: targetLineId,
    proposedByType: "CUSTOMER",
    proposedByUserId: null,
    proposedByCustomerId: customerId,
    proposedChanges: proposedChanges ?? {},
    snapshotLimits: await fetchCurrentLimits(quotation.companyId, quotation.customer.tier),
    message: message?.trim() || null,
    requestedDeliveryDate: requestedDeliveryDate ? new Date(requestedDeliveryDate) : null,
    status: "PENDING",
    expiresAt: new Date(Date.now() + PROPOSAL_TTL_MS),
    respondedAt: null,
  };

  const proposal = await prisma.$transaction(async (tx) => {
    await claimQuotation(tx, quotationId, { status: "NEGOTIATING" });
    const pending = await tx.negotiationProposal.findFirst({ where: { quotationId, status: "PENDING" } });
    if (pending?.proposedByType === "CUSTOMER") {
      return tx.negotiationProposal.update({ where: { id: pending.id }, data });
    }
    if (pending) {
      await tx.negotiationProposal.update({
        where: { id: pending.id },
        data: { status: "COUNTERED", respondedAt: new Date() },
      });
    }
    return tx.negotiationProposal.create({ data });
  });

  broadcast(quotationId, { event: "PROPOSAL_CREATED", proposalId: proposal.id, proposedByType: "CUSTOMER" });

  const { snapshotLimits, ...visible } = proposal;
  return visible;
}

// ─── Rep: respond to a pending proposal ───────────────────────────────────────

/**
 * Rep accepts, rejects, or counters a customer's pending NegotiationProposal.
 * Sales reps can only answer on their own quotations.
 */
export async function respondToProposal({ userId, companyId, role }, proposalId, { action, proposedChanges, message }) {
  const proposal = await prisma.negotiationProposal.findUnique({
    where: { id: proposalId },
    include: {
      quotation: { include: { customer: { select: { tier: true } }, lines: { select: { id: true } } } },
    },
  });

  if (
    !proposal ||
    proposal.quotation.companyId !== companyId ||
    (role === "SALES_REP" && proposal.quotation.repId !== userId)
  ) {
    throw httpError(404, "Proposal not found");
  }
  if (proposal.proposedByType !== "CUSTOMER") {
    throw httpError(409, "This counter-offer is waiting for the customer's answer");
  }
  if (proposal.status !== "PENDING") {
    throw httpError(409, `Proposal is already ${proposal.status}`);
  }

  if (action === "REJECT") {
    return rejectProposal({ proposal, actorId: userId, actorType: "REP", message });
  }
  if (action === "ACCEPT") {
    return executeAcceptFlow(userId, "REP", proposal);
  }

  // COUNTER — a new row, so the customer's original request stays in the thread.
  let lineId = proposal.lineId;
  if (!lineId && proposedChanges?.quantity !== undefined) {
    if (proposal.quotation.lines.length !== 1) throw httpError(400, "Choose which line the new quantity applies to");
    lineId = proposal.quotation.lines[0].id;
  }
  const snapshotLimits = await fetchCurrentLimits(companyId, proposal.quotation.customer.tier);

  const counter = await prisma.$transaction(async (tx) => {
    await claimQuotation(tx, proposal.quotationId, { status: "NEGOTIATING" });
    await claimProposal(tx, proposalId, "COUNTERED");
    const created = await tx.negotiationProposal.create({
      data: {
        quotationId: proposal.quotationId,
        lineId,
        proposedByType: "REP",
        proposedByUserId: userId,
        proposedChanges,
        snapshotLimits,
        message: message?.trim() || null,
        // The requested date stays on the table while the price is discussed.
        requestedDeliveryDate: proposal.requestedDeliveryDate,
        expiresAt: new Date(Date.now() + PROPOSAL_TTL_MS),
      },
    });
    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "NegotiationProposal",
        entityId: created.id,
        action: "COUNTERED",
        metadata: { quotationId: proposal.quotationId, inReplyTo: proposalId, proposedChanges, message },
      },
    });
    return created;
  });

  broadcast(proposal.quotationId, { event: "PROPOSAL_COUNTERED", proposalId: counter.id, proposedByType: "REP" });
  return counter;
}

async function rejectProposal({ proposal, actorId, actorType, message }) {
  const { quotationId } = proposal;
  await prisma.$transaction(async (tx) => {
    await claimQuotation(tx, quotationId, { status: "NEGOTIATING" });
    await claimProposal(tx, proposal.id, "REJECTED");
    await tx.auditLog.create({
      data: {
        companyId: proposal.quotation.companyId,
        userId: actorType === "REP" ? actorId : null,
        entityType: "NegotiationProposal",
        entityId: proposal.id,
        action: "REJECTED",
        metadata: { respondedBy: actorId, respondedByType: actorType, message, quotationId },
      },
    });
  });
  broadcast(quotationId, { event: "PROPOSAL_REJECTED", proposalId: proposal.id, rejectedByType: actorType, message });
  return { proposalId: proposal.id, status: "REJECTED" };
}

// ─── Customer: answer a rep's counter-offer ───────────────────────────────────

async function loadCounterForCustomer(customerId, proposalId) {
  const proposal = await prisma.negotiationProposal.findUnique({
    where: { id: proposalId },
    include: { quotation: { include: { customer: { select: { tier: true } } } } },
  });
  if (!proposal || proposal.quotation.customerId !== customerId) throw httpError(404, "Proposal not found");
  if (proposal.status !== "PENDING") throw httpError(409, `Proposal is already ${proposal.status}`);
  if (proposal.proposedByType !== "REP") {
    throw httpError(409, "Only the receiving party can answer — this proposal was made by you");
  }
  return proposal;
}

/** Customer accepts a rep's counter-proposal. */
export async function customerAcceptProposal(customerId, proposalId) {
  const proposal = await loadCounterForCustomer(customerId, proposalId);
  return executeAcceptFlow(customerId, "CUSTOMER", proposal);
}

/**
 * Customer declines the rep's counter-offer, optionally with a message.
 * The quotation stays NEGOTIATING so they can still send a new request.
 */
export async function customerRejectProposal(customerId, proposalId, { message } = {}) {
  const proposal = await loadCounterForCustomer(customerId, proposalId);
  return rejectProposal({ proposal, actorId: customerId, actorType: "CUSTOMER", message });
}

// ─── Core: atomic accept-flow ─────────────────────────────────────────────────

/**
 * Accepts a pending proposal, all inside one transaction:
 *  - applies the new terms and/or the requested delivery date
 *  - if the terms changed: re-checks the discount limits, then either CONFIRMED or
 *    back to PENDING_APPROVAL
 *  - if nothing about the price or quantity changed (a message or a delivery date),
 *    the quotation stays NEGOTIATING: agreeing to a question is not an order. The
 *    customer still confirms it themselves.
 */
async function executeAcceptFlow(actorId, actorType, proposal) {
  const { quotationId } = proposal;
  const { companyId } = proposal.quotation;
  assertQuotationNegotiable(proposal.quotation);

  const changes = proposal.proposedChanges ?? {};
  const termUpdate = {};
  if (changes.discountPercent !== undefined) termUpdate.discountPercent = changes.discountPercent;
  if (changes.quantity !== undefined && proposal.lineId) termUpdate.quantity = changes.quantity;
  const termsChanged = Object.keys(termUpdate).length > 0;

  const result = await prisma.$transaction(async (tx) => {
    await claimQuotation(tx, quotationId, { status: "NEGOTIATING" });
    await claimProposal(tx, proposal.id, "ACCEPTED");

    // lineId null = the change applies to the whole order. quotationId is always
    // part of the filter so a proposal can never touch another quotation's lines.
    const lineFilter = { quotationId, ...(proposal.lineId ? { id: proposal.lineId } : {}) };
    const linesBefore = await tx.quotationLine.findMany({
      where: lineFilter,
      select: { id: true, discountPercent: true, quantity: true },
    });
    if (termsChanged) {
      const { count } = await tx.quotationLine.updateMany({ where: lineFilter, data: termUpdate });
      if (count === 0) throw httpError(409, "The line this proposal refers to no longer exists");
    }

    await tx.auditLog.create({
      data: {
        companyId,
        userId: actorType === "REP" ? actorId : null,
        entityType: "NegotiationProposal",
        entityId: proposal.id,
        action: "ACCEPTED",
        metadata: {
          acceptedBy: actorId,
          acceptedByType: actorType,
          proposedBy: proposal.proposedByUserId ?? proposal.proposedByCustomerId,
          proposedByType: proposal.proposedByType,
          oldValues: termsChanged
            ? linesBefore.map((l) => ({
                lineId: l.id,
                discountPercent: Number(l.discountPercent),
                quantity: l.quantity,
              }))
            : [],
          newValues: changes,
          requestedDeliveryDate: proposal.requestedDeliveryDate,
          quotationId,
          lineId: proposal.lineId,
        },
      },
    });

    const update = proposal.requestedDeliveryDate
      ? { promisedDeliveryDate: proposal.requestedDeliveryDate }
      : {};

    if (termsChanged) {
      const score = await computeBlendedRiskScore(companyId, quotationId, proposal.quotation.customer.tier, tx);
      const steps = await resolveApprovalSteps(companyId, score, tx);
      update.blendedRiskScore = score;

      await tx.approvalStep.deleteMany({ where: { quotationId, status: "PENDING" } });
      if (steps.length === 0) {
        update.status = "CONFIRMED";
        update.processingPending = true;
        await tx.auditLog.create({
          data: {
            companyId,
            userId: actorType === "REP" ? actorId : null,
            entityType: "Quotation",
            entityId: quotationId,
            action: "CONFIRMED",
            metadata: { confirmedBy: actorId, confirmedByType: actorType, viaProposal: proposal.id },
          },
        });
      } else {
        update.status = "PENDING_APPROVAL";
        await tx.approvalStep.createMany({ data: steps.map((s) => ({ quotationId, ...s })) });
        await tx.auditLog.create({
          data: {
            companyId,
            entityType: "Quotation",
            entityId: quotationId,
            action: "RE_APPROVAL_TRIGGERED",
            metadata: {
              reason: "Negotiated terms exceed discount limits",
              newBlendedRiskScore: score,
              stepsCreated: steps,
            },
          },
        });
      }
    }

    return tx.quotation.update({
      where: { id: quotationId },
      data: update,
      select: { status: true, blendedRiskScore: true },
    });
  });

  broadcast(quotationId, {
    event: "PROPOSAL_ACCEPTED",
    proposalId: proposal.id,
    newStatus: result.status,
    acceptedByType: actorType,
  });
  if (result.status === "CONFIRMED") processConfirmedOrder(quotationId);

  return {
    quotationId,
    proposalId: proposal.id,
    newStatus: result.status,
    ...(actorType === "REP" ? { blendedRiskScore: result.blendedRiskScore } : {}),
  };
}

// ─── Portal: orders & fulfillment tracking ────────────────────────────────────

export async function getCustomerOrders(customerId) {
  const splits = await prisma.fulfillmentSplit.findMany({
    where: {
      quotationLine: {
        quotation: {
          customerId,
        },
      },
    },
    include: {
      warehouse: { select: { id: true, name: true, shippingCostWeight: true } },
      quotationLine: {
        include: {
          product: { select: { id: true, name: true, category: true } },
          quotation: { select: { id: true, status: true, createdAt: true } },
        },
      },
    },
    orderBy: { id: "desc" },
  });

  return splits.map((s) => ({
    id: s.id,
    quotationId: s.quotationLine.quotation.id,
    quotationStatus: s.quotationLine.quotation.status,
    productName: s.quotationLine.product.name,
    category: s.quotationLine.product.category,
    quantityFulfilled: s.quantityFulfilled,
    totalQuantity: s.quotationLine.quantity,
    isBackorder: s.isBackorder,
    status: s.isBackorder ? "BACKORDERED" : "SHIPPED",
    warehouseName: s.warehouse.name,
    shippingCostWeight: Number(s.warehouse.shippingCostWeight),
    fulfilledAt: s.fulfilledAt,
    createdAt: s.quotationLine.quotation.createdAt,
  }));
}

// ─── Portal: billing & subscriptions ──────────────────────────────────────────

export async function getCustomerBilling(customerId) {
  const subscriptions = await prisma.subscription.findMany({
    where: {
      quotationLine: {
        quotation: {
          customerId,
        },
      },
    },
    include: {
      plan: true,
      quotationLine: {
        include: {
          product: { select: { name: true, category: true, taxRate: true } },
          quotation: { select: { id: true, status: true } },
        },
      },
      billingEvents: {
        include: {
          payments: true,
        },
        orderBy: { dueDate: "desc" },
      },
    },
    orderBy: { id: "desc" },
  });

  const oneTimeInvoices = [];
  const recurringSubscriptions = [];

  for (const sub of subscriptions) {
    const isOneTime = sub.plan.name === "__ONE_TIME_STUB__" || sub.quotationLine.lineType === "ONE_TIME";

    for (const ev of sub.billingEvents) {
      const invoiceData = {
        id: ev.id,
        subscriptionId: sub.id,
        quotationId: sub.quotationLine.quotation.id,
        productName: sub.quotationLine.product.name,
        type: ev.type,
        amount: Number(ev.amount),
        dueDate: ev.dueDate,
        status: billingEventStatus(ev),
        paidAt: ev.payments[0]?.paidAt ?? ev.paidAt,
      };

      if (isOneTime) oneTimeInvoices.push(invoiceData);
    }

    if (!isOneTime) {
      recurringSubscriptions.push({
        id: sub.id,
        quotationId: sub.quotationLine.quotation.id,
        productName: sub.quotationLine.product.name,
        planName: sub.plan.name,
        billingCycle: sub.plan.billingCycle,
        status: sub.status,
        currentPeriodEnd: sub.currentPeriodEnd,
        nextBillingDate: sub.nextBillingDate,
        endsAt: sub.endsAt,
        amount: computeCycleTotal(
          { ...sub.quotationLine, taxRate: sub.quotationLine.product.taxRate },
          sub.plan.billingCycle
        ),
        events: sub.billingEvents.map((ev) => ({
          id: ev.id,
          type: ev.type,
          amount: Number(ev.amount),
          dueDate: ev.dueDate,
          status: billingEventStatus(ev),
        })),
      });
    }
  }

  return {
    oneTimeInvoices,
    recurringSubscriptions,
  };
}
