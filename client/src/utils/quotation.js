// Shared labels and formatting for quotations and their negotiation thread, so
// the rep screens and the customer portal describe the same thing the same way.

export const STATUS_META = {
  DRAFT: { label: 'Draft', variant: 'neutral', color: 'var(--chart-track)' },
  PENDING_APPROVAL: { label: 'Pending Approval', variant: 'warning', color: 'var(--chart-series-4)' },
  APPROVED: { label: 'Approved', variant: 'success', color: 'var(--chart-series-3)' },
  NEGOTIATING: { label: 'Negotiating', variant: 'violet', color: 'var(--chart-series-2)' },
  CONFIRMED: { label: 'Confirmed', variant: 'primary', color: 'var(--chart-series-1)' },
  FULFILLED: { label: 'Fulfilled', variant: 'success', color: 'var(--color-success-500)' },
  REJECTED: { label: 'Rejected', variant: 'danger', color: 'var(--chart-series-5)' },
  CANCELLED: { label: 'Cancelled', variant: 'neutral', color: 'var(--text-muted)' },
};

export const statusLabel = (status) => STATUS_META[status]?.label ?? status;
export const statusVariant = (status) => STATUS_META[status]?.variant ?? 'neutral';

export const formatMoney = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(Number(n)) ? Number(n) : 0);

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : null;

// Recurring prices are monthly; the server bills this many months per cycle.
const MONTHS_PER_CYCLE = { WEEKLY: 12 / 52, MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };
const CYCLE_UNIT = { WEEKLY: 'week', MONTHLY: 'month', QUARTERLY: 'quarter', YEARLY: 'year' };

export const cycleUnit = (cycle) => CYCLE_UNIT[cycle] ?? 'month';

/** "Billed $88.50 every month" for a recurring line; null for a one-time line. */
export function describeBilling({ lineType, billingCycle, customTenureMonths }, monthlyTotal) {
  if (lineType !== 'RECURRING') return null;
  if (customTenureMonths) {
    return `Billed ${formatMoney(monthlyTotal)} every month for ${customTenureMonths} month${customTenureMonths === 1 ? '' : 's'}`;
  }
  const amount = Number(monthlyTotal) * (MONTHS_PER_CYCLE[billingCycle] ?? 1);
  return `Billed ${formatMoney(amount)} every ${cycleUnit(billingCycle)}`;
}

/** What a proposal asks for, in words. `lines` lets a line-level one name its product. */
export function describeProposal(proposal, lines = []) {
  const parts = [];
  const { discountPercent, quantity } = proposal.proposedChanges ?? {};
  if (discountPercent != null) parts.push(`${discountPercent}% discount`);
  if (quantity != null) parts.push(`quantity ${quantity}`);
  let text = parts.join(' and ');
  const line = proposal.lineId ? lines.find((l) => l.id === proposal.lineId) : null;
  if (text && line) text += ` on ${line.product.name}`;
  if (proposal.requestedDeliveryDate) {
    text += `${text ? ', ' : ''}delivery by ${formatDate(proposal.requestedDeliveryDate)}`;
  }
  return text;
}

export const PROPOSAL_STATUS = {
  PENDING: 'Waiting for an answer',
  ACCEPTED: 'Accepted',
  REJECTED: 'Declined',
  COUNTERED: 'Answered with a counter-offer',
  EXPIRED: 'Expired',
};

export const isExpired = (q) =>
  [q?.expiresAt, q?.confirmationDeadline].some((d) => d && new Date(d) < new Date());
