import prisma from "../config/prisma.js";
import { broadcast } from "../sockets/index.js";
import { processConfirmedOrder } from "../services/orderProcessing.service.js";
import { renewSubscriptions } from "../services/billing.service.js";

const INTERVAL_MS = 60 * 1000;
const RETRY_AFTER_MS = 30 * 1000;

/** Closes offers nobody answered within their 72 hours. */
async function expireProposals() {
  const expired = await prisma.negotiationProposal.findMany({
    where: { status: "PENDING", expiresAt: { lt: new Date() } },
    include: { quotation: { select: { companyId: true } } },
  });
  for (const proposal of expired) {
    const { count } = await prisma.negotiationProposal.updateMany({
      where: { id: proposal.id, status: "PENDING", expiresAt: { lt: new Date() } },
      data: { status: "REJECTED", respondedAt: new Date() },
    });
    if (count === 0) continue; // answered in the meantime
    await prisma.auditLog.create({
      data: {
        companyId: proposal.quotation.companyId,
        entityType: "NegotiationProposal",
        entityId: proposal.id,
        action: "EXPIRED",
        metadata: { actor: "SYSTEM:PROPOSAL_EXPIRY", quotationId: proposal.quotationId },
      },
    });
    broadcast(proposal.quotationId, { event: "PROPOSAL_EXPIRED", proposalId: proposal.id });
  }
}

/** Retries confirmed orders whose fulfillment or billing didn't finish. */
async function retryOrders() {
  const stuck = await prisma.quotation.findMany({
    where: { processingPending: true, lastActivityAt: { lt: new Date(Date.now() - RETRY_AFTER_MS) } },
    select: { id: true },
  });
  for (const { id } of stuck) await processConfirmedOrder(id);
}

export async function runJobs() {
  for (const job of [expireProposals, retryOrders, renewSubscriptions]) {
    try {
      await job();
    } catch (err) {
      console.error(`[jobs] ${job.name}:`, err);
    }
  }
}

/** Runs once now, then every minute after the previous run has finished. */
export function startJobs() {
  const tick = async () => {
    await runJobs();
    setTimeout(tick, INTERVAL_MS).unref();
  };
  tick();
}
