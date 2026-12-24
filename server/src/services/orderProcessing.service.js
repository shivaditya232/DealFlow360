import prisma from "../config/prisma.js";
import { triggerFulfillment } from "./fulfillment.service.js";
import { triggerBilling } from "./billing.service.js";

/**
 * Runs everything that follows a confirmed order: shipping and invoicing.
 *
 * The confirming transaction sets Quotation.processingPending, and it is only
 * cleared here once both succeeded. If the server crashes or a step fails, the job
 * runner calls this again; both steps skip whatever is already done.
 *
 * Never throws, so callers can fire and forget.
 */
export async function processConfirmedOrder(quotationId) {
  try {
    const quotation = await prisma.quotation.findUnique({
      where: { id: quotationId },
      select: { companyId: true },
    });
    if (!quotation) return;

    // Independent of each other: a stock problem shouldn't hold back the invoice.
    const [fulfillment, billing] = await Promise.allSettled([
      triggerFulfillment(quotation.companyId, quotationId),
      triggerBilling(quotation.companyId, quotationId),
    ]);
    for (const [name, r] of [["fulfillment", fulfillment], ["billing", billing]]) {
      if (r.status === "rejected") console.error(`[${name}] quotation ${quotationId}:`, r.reason);
    }

    // triggerFulfillment returns false while there is no warehouse to ship from.
    if (fulfillment.value === true && billing.status === "fulfilled") {
      await prisma.quotation.update({ where: { id: quotationId }, data: { processingPending: false } });
    }
  } catch (err) {
    console.error(`[order-processing] quotation ${quotationId}:`, err);
  }
}
