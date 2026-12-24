// Labels a stored blended risk score using the company's approval rules.
// Must stay in step with server/src/utils/approvalRouter.js, which decides who
// actually has to approve: bands include both ends, every matching rule counts,
// a score in a gap goes to the next stricter band, one above every band needs
// everything any rule requires, and no rules at all means Manager approval.

const LOW = { label: 'LOW', rule: null };

export function resolveRiskLabel(blendedRiskScore, approvalChainRules = []) {
  const score = Number(blendedRiskScore ?? 0);
  if (score <= 0) return LOW;
  if (!approvalChainRules.length) return { label: 'MEDIUM', rule: null };

  const rules = approvalChainRules.map((r) => ({
    ...r,
    min: Number(r.minDiscountPercent),
    max: Number(r.maxDiscountPercent),
  }));
  let effective = rules.filter((r) => r.min <= score && r.max >= score);
  if (!effective.length) {
    if (score < Math.min(...rules.map((r) => r.min))) return LOW;
    const above = rules.filter((r) => r.min > score);
    const nextMin = Math.min(...above.map((r) => r.min));
    effective = above.length ? above.filter((r) => r.min === nextMin) : rules;
  }

  const finance = effective.find((r) => r.requiresFinance);
  if (finance) return { label: 'HIGH', rule: finance };
  const manager = effective.find((r) => r.requiresManager);
  if (manager) return { label: 'MEDIUM', rule: manager };
  return LOW;
}

export const RISK_COLORS = {
  LOW: 'var(--risk-low)',
  MEDIUM: 'var(--risk-medium)',
  HIGH: 'var(--risk-high)',
};
