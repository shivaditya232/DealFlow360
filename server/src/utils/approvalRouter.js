import prisma from "../config/prisma.js";

/**
 * Resolves which ApprovalStep rows need to be created for a given blendedRiskScore.
 *
 * Fails safe: a score above zero is only waved through when a configured rule says
 * so, or when it is below the lowest configured rule.
 *  - no rules configured at all  -> Manager approval
 *  - score in a gap between bands -> the next stricter band above it
 *  - score above every band       -> everything any rule requires
 *
 * @param {string} companyId
 * @param {number} blendedRiskScore
 * @param {object} [db] pass a transaction client when calling inside one
 * @returns {Promise<Array<{ approverRole: string, stepOrder: number }>>}
 *   Empty array = within limits, no approval needed.
 */
export async function resolveApprovalSteps(companyId, blendedRiskScore, db = prisma) {
  const score = Number(blendedRiskScore);
  if (score <= 0) return [];

  const rules = (await db.approvalChainRule.findMany({ where: { companyId } })).map((r) => ({
    min: Number(r.minDiscountPercent),
    max: Number(r.maxDiscountPercent),
    requiresManager: r.requiresManager,
    requiresFinance: r.requiresFinance,
  }));
  if (!rules.length) return [{ approverRole: "MANAGER", stepOrder: 1 }];

  let effective = rules.filter((r) => r.min <= score && r.max >= score);
  if (!effective.length) {
    if (score < Math.min(...rules.map((r) => r.min))) return [];
    const above = rules.filter((r) => r.min > score);
    const nextMin = Math.min(...above.map((r) => r.min));
    effective = above.length ? above.filter((r) => r.min === nextMin) : rules;
  }

  const steps = [];
  if (effective.some((r) => r.requiresManager)) steps.push({ approverRole: "MANAGER", stepOrder: 1 });
  if (effective.some((r) => r.requiresFinance)) steps.push({ approverRole: "FINANCE", stepOrder: 2 });
  return steps;
}
