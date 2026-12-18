import { addCalendarDays, addCalendarMonths, calendarDaysBetween } from '../../../shared/utils/propertyDatePolicy.js';
import { BILLING_FREQUENCIES } from '../../../shared/models/land.model.js';

/*
 * Rent maths for land leases. Dates here are 'YYYY-MM-DD' strings. A lease runs for whole
 * months, so nothing is prorated. Increases compound from the lease start and keep
 * counting through the rent-free months.
 */

export const roundPeso = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export const leaseEndDate = (startDate, termMonths) => addCalendarDays(addCalendarMonths(startDate, termMonths), -1);

function scheduledRent(terms, month) {
  const base = roundPeso(terms.rentBasis === 'per_sqm' ? terms.rentRate * terms.billedAreaSqm : terms.rentRate);
  const increases = terms.escalationPercent > 0 ? Math.floor(month / terms.escalationEveryMonths) : 0;
  return roundPeso(base * (1 + terms.escalationPercent / 100) ** increases);
}

/** Rent for one month of the lease, counted from 0. */
export const rentForMonth = (terms, month) => (month < terms.rentFreeMonths ? 0 : scheduledRent(terms, month));

/** Stretches of the lease with the same monthly rent. */
export function buildSchedule(terms) {
  const steps = [];
  for (let month = 0; month < terms.termMonths; month += 1) {
    const monthlyRent = rentForMonth(terms, month);
    const last = steps.at(-1);
    if (last?.monthlyRent === monthlyRent) last.months += 1;
    else steps.push({ startMonth: month, months: 1, monthlyRent });
  }
  return steps.map(({ startMonth, months, monthlyRent }) => ({
    from: addCalendarMonths(terms.startDate, startMonth),
    to: leaseEndDate(terms.startDate, startMonth + months),
    months,
    monthlyRent,
    total: roundPeso(monthlyRent * months),
  }));
}

/** Every billing period of the lease. Rent is due on the first day of each one. */
export function billingPeriods(terms) {
  const size = BILLING_FREQUENCIES[terms.billingFrequency];
  const periods = [];
  for (let month = 0; month < terms.termMonths; month += size) {
    const next = Math.min(month + size, terms.termMonths);
    let rent = 0;
    for (let i = month; i < next; i += 1) rent += rentForMonth(terms, i);
    periods.push({ start: addCalendarMonths(terms.startDate, month), end: leaseEndDate(terms.startDate, next), rent: roundPeso(rent) });
  }
  return periods;
}

/** VAT is added to the rent. Withholding tax is worked out on the rent before VAT and kept back. */
export function billAmounts({ vatPercent = 0, withholdingPercent = 0 }, rent) {
  const vat = roundPeso((rent * vatPercent) / 100);
  const withholding = roundPeso((rent * withholdingPercent) / 100);
  return { rent, vatPercent, vat, withholdingPercent, withholding, amountDue: roundPeso(rent + vat - withholding) };
}

/** The next amount the company pays. Fully rent-free periods have no bill. */
export function nextBill(terms, today) {
  const period = billingPeriods(terms).find(({ start, rent }) => rent > 0 && start >= today && start >= (terms.billingFrom || '') && start <= terms.occupiedUntil);
  return period ? { date: period.start, amount: billAmounts(terms, period.rent).amountDue } : null;
}

export function leaseState({ startDate, occupiedUntil, terminatedOn }, today) {
  if (today < startDate) return 'upcoming';
  if (today > occupiedUntil) return terminatedOn ? 'terminated' : 'ended';
  return 'active';
}

/** Everything about a lease that depends on today's date. */
export function describeLease(terms, today) {
  const state = leaseState(terms, today);
  const open = state === 'active' || state === 'upcoming';
  const schedule = buildSchedule(terms);
  const current = schedule.find((step) => step.from <= today && today <= step.to);
  const increase = open ? schedule.find((step, i) => i > 0 && step.from > today && step.from <= terms.occupiedUntil) : null;
  return {
    state,
    schedule,
    totalRent: roundPeso(schedule.reduce((sum, step) => sum + step.total, 0)),
    currentMonthlyRent: state === 'active' ? current?.monthlyRent ?? 0 : 0,
    daysRemaining: open ? calendarDaysBetween(today, terms.occupiedUntil) : 0,
    nextBill: open ? nextBill(terms, today) : null,
    nextIncrease: increase ? { date: increase.from, monthlyRent: increase.monthlyRent } : null,
    renewalNoticeBy: open && !terms.terminatedOn && terms.renewalYears > 0 ? addCalendarDays(terms.endDate, -terms.renewalNoticeDays) : null,
  };
}

/**
 * What comes off a bill when the lease ends on lastDay, before the bill's period does. `percent`
 * is the share of unused rent the owner gives back. For a period that never started, the company
 * owes nothing more, and gets that share of what it already paid.
 */
export function earlyEndCredit(bill, lastDay, percent, paid) {
  if (bill.end <= lastDay) return 0;
  if (bill.start > lastDay) return roundPeso(bill.amountDue - paid + (paid * percent) / 100);
  const unused = calendarDaysBetween(lastDay, bill.end) / (calendarDaysBetween(bill.start, bill.end) + 1);
  const rent = roundPeso(bill.rent * (1 - (unused * percent) / 100));
  return roundPeso(bill.amountDue - billAmounts(bill, rent).amountDue);
}
