/**
 * Shared display formatters for DealFlow360.
 * Standardizes Indian Rupee (₹) formatting, quotation references,
 * human-readable status labels, and null-safe date formatting across
 * both the internal workspace and the customer portal.
 */

const inrFormatter2 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrFormatter0 = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats a numeric value in Indian Rupees (e.g. ₹4,82,000.00).
 * Falls back safely to ₹0.00 when the input is null, undefined, or NaN.
 */
export function formatINR(amount, { decimals = 2 } = {}) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  return decimals === 0 ? inrFormatter0.format(safe) : inrFormatter2.format(safe);
}

/**
 * Single quotation reference format shared between staff and customers
 * so both sides see the exact same short ID (e.g. #4829A1F2).
 */
export function formatQuoteRef(id) {
  if (!id) return '—';
  return `#${String(id).slice(-8).toUpperCase()}`;
}

const STATUS_LABELS = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Pending Approval',
  APPROVED: 'Approved',
  NEGOTIATING: 'Negotiating',
  CONFIRMED: 'Confirmed',
  FULFILLED: 'Fulfilled',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
  PENDING: 'Pending',
  PAID: 'Paid',
  OVERDUE: 'Overdue',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  ALLOCATED: 'Allocated',
  BACKORDERED: 'Backordered',
  DISPATCHED: 'Dispatched',
  DELIVERED: 'Delivered',
};

export function formatStatus(status) {
  if (!status) return '—';
  const key = String(status).toUpperCase();
  if (STATUS_LABELS[key]) return STATUS_LABELS[key];
  return key
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
