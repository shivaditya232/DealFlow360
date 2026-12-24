// Calendar-based billing periods. Months are clamped to the last day, so a
// subscription started on Jan 31 is next billed on Feb 28, not Mar 3.

const CYCLE_MONTHS = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

export function addDays(date, days) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

export function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/** Moves a date by `count` billing cycles (negative = backwards). */
export function addCycle(date, billingCycle, count = 1) {
  if (billingCycle === "WEEKLY") return addDays(date, 7 * count);
  return addMonths(date, (CYCLE_MONTHS[billingCycle] ?? 1) * count);
}
