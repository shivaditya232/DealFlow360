import prisma from "../config/prisma.js";
import { httpError } from "../utils/httpError.js";
import { logAction } from "./audit.service.js";
import { computeCycleTotal, computeLineTotal, roundMoney } from "../utils/pricing.util.js";
import { addCycle, addDays, addMonths } from "../utils/billingPeriod.util.js";

const ONE_TIME_PLAN = "__ONE_TIME_STUB__";
const ONE_TIME_DUE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

// ── First invoice ─────────────────────────────────────────────────────────────

/**
 * Creates the subscription and first invoice for every line of a CONFIRMED order.
 * Each line is one transaction and lines that already have a subscription are
 * skipped, so this can be called again after a failure.
 */
export async function triggerBilling(companyId, quotationId) {
  const lines = await prisma.quotationLine.findMany({
    where: { quotationId, subscription: null },
    include: { product: { select: { id: true, name: true, taxRate: true } } },
  });

  for (const line of lines) {
    const plan = await resolvePlan(companyId, line);
    if (!plan) {
      await logAction({
        companyId,
        entityType: "QuotationLine",
        entityId: line.id,
        action: "BILLING_SKIPPED",
        metadata: { reason: "No SubscriptionPlan found for recurring line", quotationId },
      });
      continue;
    }

    const now = new Date();
    const oneTime = line.lineType === "ONE_TIME";
    const priced = { ...line, taxRate: line.product.taxRate };
    const amount = oneTime ? roundMoney(computeLineTotal(priced)) : computeCycleTotal(priced, plan.billingCycle);
    const dueDate = oneTime ? addDays(now, ONE_TIME_DUE_DAYS) : addCycle(now, plan.billingCycle);

    try {
      await prisma.$transaction(async (tx) => {
        const sub = await tx.subscription.create({
          data: {
            quotationLineId: line.id,
            planId: plan.id,
            status: "ACTIVE",
            currentPeriodEnd: dueDate,
            nextBillingDate: dueDate,
            endsAt: !oneTime && line.customTenureMonths ? addMonths(now, line.customTenureMonths) : null,
          },
        });
        await createInvoice(tx, { companyId, subscriptionId: sub.id, amount, dueDate, quotationId, lineId: line.id });
      });
    } catch (err) {
      if (err.code === "P2002") continue; // another run billed this line first
      throw err;
    }
  }
}

async function createInvoice(tx, { companyId, subscriptionId, amount, dueDate, quotationId, lineId }) {
  const event = await tx.billingEvent.create({
    data: { subscriptionId, type: "INVOICE", amount, dueDate },
  });
  await tx.auditLog.create({
    data: {
      companyId,
      entityType: "BillingEvent",
      entityId: event.id,
      action: "INVOICE_CREATED",
      metadata: { quotationId, lineId, subscriptionId, amount },
    },
  });
  return event;
}

/** Finds or creates the plan matching the cycle the rep chose for this line. */
async function resolvePlan(companyId, line) {
  if (line.lineType === "ONE_TIME") {
    // BillingEvent requires a subscription, so one-time lines share a stub plan.
    const stub = await prisma.subscriptionPlan.findFirst({ where: { companyId, name: ONE_TIME_PLAN } });
    return stub ?? prisma.subscriptionPlan.create({
      data: {
        companyId,
        productId: line.productId,
        name: ONE_TIME_PLAN,
        billingCycle: "MONTHLY",
        prorationRule: "NO_PRORATION",
        cancellationRefundRule: "NO_REFUND",
      },
    });
  }

  const plans = await prisma.subscriptionPlan.findMany({
    where: { companyId, productId: line.productId, name: { not: ONE_TIME_PLAN } },
  });
  const standard = plans.filter((p) => !p.name.startsWith("Custom ("));

  let name;
  let billingCycle;
  if (line.customTenureMonths) {
    // A contract of N months is billed monthly and ends after N months.
    name = `Custom (${line.customTenureMonths} mo)`;
    billingCycle = "MONTHLY";
    const existing = plans.find((p) => p.name === name);
    if (existing) return existing;
  } else if (line.billingCycle) {
    name = `${line.product.name} — ${line.billingCycle}`;
    billingCycle = line.billingCycle;
    const existing = standard.find((p) => p.billingCycle === billingCycle);
    if (existing) return existing;
  } else {
    // Older recurring lines without a cycle use the product's first plan.
    return standard[0] ?? null;
  }

  return prisma.subscriptionPlan.create({
    data: {
      companyId,
      productId: line.productId,
      name,
      billingCycle,
      prorationRule: "DAILY_RATE",
      cancellationRefundRule: "PRORATED",
    },
  });
}

// ── Renewals (called by the job runner) ───────────────────────────────────────

/** Invoices the next period of every recurring subscription that has come due. */
export async function renewSubscriptions(now = new Date()) {
  const due = await prisma.subscription.findMany({
    where: { status: "ACTIVE", nextBillingDate: { lte: now }, quotationLine: { lineType: "RECURRING" } },
    include: {
      plan: true,
      quotationLine: {
        include: { product: { select: { taxRate: true } }, quotation: { select: { id: true, companyId: true } } },
      },
    },
  });

  for (const sub of due) {
    try {
      await renewOne(sub, now);
    } catch (err) {
      console.error(`[billing] renewal of subscription ${sub.id}:`, err);
    }
  }
}

async function renewOne(sub, now) {
  const { quotationLine: line, plan } = sub;
  const amount = computeCycleTotal({ ...line, taxRate: line.product.taxRate }, plan.billingCycle);
  let from = sub.nextBillingDate;

  // More than one turn only if the server was down past a whole period.
  while (from <= now) {
    const to = addCycle(from, plan.billingCycle);
    // A fixed-tenure contract is over once a full period no longer fits in it.
    const ended = sub.endsAt && to > sub.endsAt;
    const claimed = await prisma.$transaction(async (tx) => {
      // Matching on the old date means a period can only be invoiced once.
      const { count } = await tx.subscription.updateMany({
        where: { id: sub.id, status: "ACTIVE", nextBillingDate: from },
        data: ended ? { status: "EXPIRED" } : { nextBillingDate: to, currentPeriodEnd: to },
      });
      if (count === 0) return false;
      if (!ended) {
        await createInvoice(tx, {
          companyId: line.quotation.companyId,
          subscriptionId: sub.id,
          amount,
          dueDate: to,
          quotationId: line.quotation.id,
          lineId: line.id,
        });
      }
      return true;
    });
    if (!claimed || ended) return;
    from = to;
  }
}

// ── Finance screen ────────────────────────────────────────────────────────────

const isPaid = (event) => event.payments.length > 0 || event.paidAt !== null;

/** One status vocabulary for the Finance screen and the customer portal. */
export function billingEventStatus(event) {
  if (["REFUND", "CREDIT_NOTE"].includes(event.type)) return "CREDITED";
  if (isPaid(event)) return "PAID";
  return new Date(event.dueDate) < new Date() ? "OVERDUE" : "PENDING";
}

export async function listBilling(companyId) {
  const subscriptions = await prisma.subscription.findMany({
    where: { quotationLine: { quotation: { companyId } } },
    include: {
      plan: true,
      billingEvents: { include: { payments: true } },
      quotationLine: {
        include: {
          product: { select: { name: true, taxRate: true } },
          quotation: { select: { id: true, customer: { select: { name: true } } } },
        },
      },
    },
  });

  const invoices = subscriptions
    .flatMap((sub) =>
      sub.billingEvents.map((ev) => ({
        id: ev.id,
        quotationId: sub.quotationLine.quotation.id,
        customerName: sub.quotationLine.quotation.customer.name,
        productName: sub.quotationLine.product.name,
        type: ev.type,
        amount: Number(ev.amount),
        dueDate: ev.dueDate,
        paidAt: ev.payments[0]?.paidAt ?? ev.paidAt,
        status: billingEventStatus(ev),
      }))
    )
    .sort((a, b) => a.dueDate - b.dueDate);

  return {
    invoices,
    subscriptions: subscriptions
      .filter((sub) => sub.quotationLine.lineType === "RECURRING")
      .map((sub) => ({
        id: sub.id,
        quotationId: sub.quotationLine.quotation.id,
        customerName: sub.quotationLine.quotation.customer.name,
        productName: sub.quotationLine.product.name,
        planName: sub.plan.name,
        billingCycle: sub.plan.billingCycle,
        status: sub.status,
        nextBillingDate: sub.nextBillingDate,
        endsAt: sub.endsAt,
        amount: computeCycleTotal(
          { ...sub.quotationLine, taxRate: sub.quotationLine.product.taxRate },
          sub.plan.billingCycle
        ),
      })),
  };
}

// ── Payments ──────────────────────────────────────────────────────────────────

/** Records a full payment of an invoice and updates the customer's reliability score. */
export async function recordPayment(companyId, userId, billingEventId, { method, paidAt }) {
  const event = await prisma.billingEvent.findFirst({
    where: { id: billingEventId, subscription: { quotationLine: { quotation: { companyId } } } },
    include: {
      payments: true,
      subscription: {
        include: { quotationLine: { include: { quotation: { select: { id: true, customerId: true } } } } },
      },
    },
  });
  if (!event) throw httpError(404, "Invoice not found");
  if (["REFUND", "CREDIT_NOTE"].includes(event.type)) throw httpError(400, "A credit can't be paid");
  if (isPaid(event)) throw httpError(409, "This invoice is already paid");

  const when = paidAt ? new Date(paidAt) : new Date();
  if (when > new Date()) throw httpError(400, "The payment date can't be in the future");
  // Whole calendar days, so paying at any time on the due date counts as on time.
  const day = (d) => Math.floor(new Date(d).getTime() / DAY_MS);
  const daysLate = day(when) - day(event.dueDate);
  const { id: quotationId, customerId } = event.subscription.quotationLine.quotation;

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.billingEvent.updateMany({
      where: { id: event.id, paidAt: null },
      data: { paidAt: when },
    });
    if (count === 0) throw httpError(409, "This invoice is already paid");

    const payment = await tx.payment.create({
      data: { billingEventId: event.id, customerId, amount: event.amount, method, paidAt: when, daysLate },
    });
    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "BillingEvent",
        entityId: event.id,
        action: "PAID",
        metadata: { quotationId, amount: Number(event.amount), method, daysLate },
      },
    });
    await scorePayment(tx, { companyId, userId, customerId, quotationId, billingEventId: event.id, daysLate });
    return payment;
  });
}

// Used to create a company's score reasons the first time each is needed.
const DEFAULT_SCORE_REASONS = {
  VERY_LATE_PAYMENT: { label: "Payment overdue by more than 10 days", defaultDelta: -15, isPenalty: true },
  LATE_PAYMENT_SHORT: { label: "Payment overdue by 1 to 10 days", defaultDelta: -5, isPenalty: true },
  EARLY_PAYMENT: { label: "Invoice settled before due date", defaultDelta: 3, isPenalty: false },
  CONSECUTIVE_ON_TIME_STREAK: { label: "Achieved 5+ consecutive on-time payments", defaultDelta: 5, isPenalty: false },
};
const STREAK_LENGTH = 5;

async function scorePayment(tx, { companyId, userId, customerId, quotationId, billingEventId, daysLate }) {
  const late = daysLate > 0;
  const { consecutiveOnTimeCount: streak } = await tx.customer.update({
    where: { id: customerId },
    data: { consecutiveOnTimeCount: late ? 0 : { increment: 1 } },
  });

  const codes = [];
  if (daysLate > 10) codes.push("VERY_LATE_PAYMENT");
  else if (late) codes.push("LATE_PAYMENT_SHORT");
  else if (daysLate < 0) codes.push("EARLY_PAYMENT");
  if (!late && streak % STREAK_LENGTH === 0) codes.push("CONSECUTIVE_ON_TIME_STREAK");

  for (const code of codes) {
    const reason = await tx.scoreReason.upsert({
      where: { companyId_code: { companyId, code } },
      create: { companyId, code, ...DEFAULT_SCORE_REASONS[code] },
      update: {},
    });
    if (!reason.isActive) continue;

    const { reliabilityScore: scoreBefore } = await tx.customer.findUnique({ where: { id: customerId } });
    const scoreAfter = Math.max(0, Math.min(100, scoreBefore + reason.defaultDelta));
    await tx.customer.update({ where: { id: customerId }, data: { reliabilityScore: scoreAfter } });
    await tx.scoreEvent.create({
      data: {
        customerId,
        companyId,
        scoreReasonId: reason.id,
        delta: reason.defaultDelta,
        scoreBefore,
        scoreAfter,
        triggeredBy: userId,
        relatedBillingEventId: billingEventId,
        relatedQuotationId: quotationId,
      },
    });
  }
}

// ── Cancellation ──────────────────────────────────────────────────────────────

/**
 * Cancels a recurring subscription mid-period, applying the plan's
 * cancellationRefundRule. The refund is a share of what was actually invoiced for
 * the current period; if that invoice is still unpaid it is a credit note instead.
 */
export async function cancelSubscription(companyId, userId, subscriptionId) {
  const sub = await prisma.subscription.findFirst({
    where: { id: subscriptionId, quotationLine: { lineType: "RECURRING", quotation: { companyId } } },
    include: {
      plan: true,
      billingEvents: { where: { type: "INVOICE" }, include: { payments: true }, orderBy: { dueDate: "desc" }, take: 1 },
    },
  });
  if (!sub) throw httpError(404, "Subscription not found");
  if (sub.status !== "ACTIVE") throw httpError(409, `Subscription is already ${sub.status.toLowerCase()}`);

  const now = new Date();
  const invoice = sub.billingEvents[0];
  const rule = sub.plan.cancellationRefundRule;
  let refundAmount = 0;
  if (invoice && rule === "FULL_PERIOD_REFUND") refundAmount = Number(invoice.amount);
  if (invoice && rule === "PRORATED") {
    const periodMs = sub.currentPeriodEnd - addCycle(sub.currentPeriodEnd, sub.plan.billingCycle, -1);
    const unused = Math.min(1, Math.max(0, (sub.currentPeriodEnd - now) / periodMs));
    refundAmount = roundMoney(Number(invoice.amount) * unused);
  }

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.subscription.updateMany({
      where: { id: sub.id, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: now },
    });
    if (count === 0) throw httpError(409, "Subscription is already cancelled");

    if (refundAmount > 0) {
      await tx.billingEvent.create({
        data: {
          subscriptionId: sub.id,
          type: isPaid(invoice) ? "REFUND" : "CREDIT_NOTE",
          amount: refundAmount,
          dueDate: now,
        },
      });
    }
    await tx.auditLog.create({
      data: {
        companyId,
        userId,
        entityType: "Subscription",
        entityId: sub.id,
        action: "SUBSCRIPTION_CANCELLED",
        metadata: { rule, refundAmount },
      },
    });
    return { id: sub.id, status: "CANCELLED", refundAmount };
  });
}
