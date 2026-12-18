import { parseCalendarDate, propertyToday } from './propertyDatePolicy.js';

/** Invoices that still expect money. Drafts and failed attempts don't. */
export const UNPAID_STATUSES = ['pending', 'partially_paid', 'overdue'];

export const isUnpaid = (payment) => UNPAID_STATUSES.includes(payment.status);

export function getPaidAmount(payment) {
  return Number(payment.paidAmount || (payment.status === 'paid' ? payment.amount : 0));
}

export function getOutstandingBalance(payment) {
  return Math.max(0, Number(payment.amount || 0) - getPaidAmount(payment));
}

/**
 * Overdue is worked out from the due date, because the stored status can still say
 * 'pending' or 'partially_paid' after that date. An invoice is not overdue on its due date.
 */
export function isPaymentOverdue(payment, timezone = 'Asia/Manila', now = new Date()) {
  if (payment.status === 'overdue') return true;
  if (!isUnpaid(payment)) return false;
  const due = parseCalendarDate(payment.dueDate, timezone);
  const today = propertyToday(now, timezone);
  return Boolean(due && today && due < today);
}
