import { LandBill, LandLease, LandParcel, LandSite, BusinessTenant, PAYMENT_METHODS } from '../../../shared/models/land.model.js';
import { addCalendarDays, calendarDateAsUTCDate, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import { toCsv } from '../reports/reports.service.js';
import { LandError, choice, date, number, requireId, text } from './landInput.js';
import { billAmounts, billingPeriods, earlyEndCredit, roundPeso } from './landRent.js';
import { asDate, audit, findOwned, leaseTerms } from './landShared.js';

export const BILL_LEAD_DAYS = 14;

function newBill(lease, terms, period) {
  const amounts = billAmounts(terms, period.rent);
  const cutShort = terms.terminatedOn && period.end > terms.terminatedOn;
  return {
    owner: lease.owner,
    lease: lease._id,
    periodStart: calendarDateAsUTCDate(period.start),
    periodEnd: calendarDateAsUTCDate(period.end),
    ...amounts,
    creditAmount: cutShort ? earlyEndCredit({ ...period, ...amounts }, terms.terminatedOn, lease.refundPercent, 0) : 0,
    creditedOn: cutShort ? lease.terminatedOn : null,
  };
}

const billPeriod = (bill) => ({ start: asDate(bill.periodStart), end: asDate(bill.periodEnd), rent: bill.rent, vatPercent: bill.vatPercent, withholdingPercent: bill.withholdingPercent, amountDue: bill.amountDue });

/** Bring an ended lease's bills in line with its last day. Each bill is credited once. */
async function settleEndedLease(lease) {
  await LandBill.updateMany(
    { lease: lease._id, cancelled: false, paidAmount: { $lt: 0.005 }, periodStart: { $gt: lease.terminatedOn } },
    { $set: { cancelled: true, cancelReason: 'Lease ended early' } },
  );
  const open = { lease: lease._id, cancelled: false, creditedOn: null, periodEnd: { $gt: lease.terminatedOn } };
  // A payment saved in between changes paidAmount, so that bill is read and worked out again.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const bills = await LandBill.find(open).lean();
    if (!bills.length) return;
    for (const bill of bills) {
      await LandBill.updateOne(
        { ...open, _id: bill._id, paidAmount: bill.paidAmount },
        { $set: { creditAmount: earlyEndCredit(billPeriod(bill), asDate(lease.terminatedOn), lease.refundPercent, bill.paidAmount), creditedOn: lease.terminatedOn } },
      );
    }
  }
}

/**
 * Create every bill that is due within BILL_LEAD_DAYS and not created yet. Safe to run at any
 * time and from several workers: the unique index allows one bill per lease and period.
 */
export async function syncBills(owner, today = propertyToday()) {
  const issueUntil = addCalendarDays(today, BILL_LEAD_DAYS);
  const [leases, existing] = await Promise.all([
    LandLease.find({ owner, startDate: { $lte: calendarDateAsUTCDate(issueUntil) } }).lean(),
    LandBill.find({ owner }).select('lease periodStart').lean(),
  ]);
  const key = (lease, start) => `${lease}:${start}`;
  const known = new Set(existing.map((bill) => key(bill.lease, asDate(bill.periodStart))));
  const missing = leases.flatMap((lease) => {
    const terms = leaseTerms(lease);
    return billingPeriods(terms)
      .filter(({ start, rent }) => rent > 0 && start >= terms.billingFrom && start <= issueUntil && start <= terms.occupiedUntil)
      .filter(({ start }) => !known.has(key(lease._id, start)))
      .map((period) => newBill(lease, terms, period));
  });
  if (missing.length) {
    await LandBill.insertMany(missing, { ordered: false }).catch((error) => {
      if (error.code !== 11000) throw error; // another worker created the same bill first
    });
  }
  for (const lease of leases.filter((l) => l.terminatedOn)) await settleEndedLease(lease);
}

function billStatus(bill, dueDate, balance, today) {
  if (bill.cancelled) return 'cancelled';
  if (balance <= 0) return 'paid';
  if (dueDate < today) return 'overdue';
  return bill.paidAmount >= 0.005 ? 'partially_paid' : 'open';
}

export function formatBill(bill, today = propertyToday()) {
  const dueDate = asDate(bill.periodStart);
  const paidAmount = roundPeso(bill.paidAmount);
  const netDue = roundPeso(bill.amountDue - bill.creditAmount);
  const balance = bill.cancelled ? 0 : Math.max(0, roundPeso(netDue - paidAmount));
  const refund = bill.refund && { amount: bill.refund.amount, paidOn: asDate(bill.refund.paidOn), method: bill.refund.method, reference: bill.refund.reference };
  return {
    id: String(bill._id),
    number: `${dueDate.slice(0, 7).replace('-', '')}-${String(bill._id).slice(-6).toUpperCase()}`,
    leaseId: String(bill.lease),
    periodStart: dueDate,
    periodEnd: asDate(bill.periodEnd),
    dueDate, // rent is paid in advance, on the first day of the period
    rent: bill.rent,
    vatPercent: bill.vatPercent,
    vat: bill.vat,
    withholdingPercent: bill.withholdingPercent,
    withholding: bill.withholding,
    amountDue: bill.amountDue,
    creditAmount: bill.creditAmount,
    netDue,
    refund: refund || null,
    refundDue: bill.cancelled || refund ? 0 : Math.max(0, roundPeso(paidAmount - netDue)),
    invoiceNumber: bill.invoiceNumber,
    invoiceDate: asDate(bill.invoiceDate),
    paidAmount,
    balance,
    status: billStatus(bill, dueDate, balance, today),
    cancelReason: bill.cancelReason,
    certificateReceivedOn: asDate(bill.certificateReceivedOn),
    payments: bill.payments.map((p) => ({ id: String(p._id), amount: p.amount, paidOn: asDate(p.paidOn), method: p.method, reference: p.reference })),
  };
}

export const listBills = async (owner, today) =>
  (await LandBill.find({ owner }).sort({ periodStart: -1, _id: 1 }).lean()).map((bill) => formatBill(bill, today));

export async function addPayment(owner, id, body = {}) {
  const bill = await findOwned(LandBill, owner, id, 'Bill');
  const amount = roundPeso(number(body.amount, 'Amount', { min: 0.01 }));
  const paidOn = date(body.paidOn, 'payment date');
  if (paidOn > propertyToday()) throw new LandError('The payment date can’t be in the future.');
  const payment = {
    amount,
    paidOn: calendarDateAsUTCDate(paidOn),
    method: choice(body.method, 'payment method', PAYMENT_METHODS, 'bank_transfer'),
    reference: text(body.reference, 'Reference', { max: 120 }),
  };
  // Checked inside the update, so two payments saved together can't overpay the bill.
  const updated = await LandBill.findOneAndUpdate(
    { _id: bill._id, cancelled: false, $expr: { $lte: [{ $round: [{ $add: ['$paidAmount', amount] }, 2] }, { $round: [{ $subtract: ['$amountDue', '$creditAmount'] }, 2] }] } },
    { $push: { payments: payment }, $inc: { paidAmount: amount } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) {
    const current = formatBill(await LandBill.findById(bill._id).lean());
    throw new LandError(current.status === 'cancelled' ? 'This bill is cancelled.' : `Only ₱${current.balance.toLocaleString('en-US', { minimumFractionDigits: 2 })} is left to pay on this bill.`, 409);
  }
  await audit(owner, 'LAND_PAYMENT_RECORDED', 'LandBill', bill._id, `${amount} on ${paidOn}`);
  return formatBill(updated);
}

export async function removePayment(owner, id, paymentId) {
  const bill = await findOwned(LandBill, owner, id, 'Bill');
  const payment = bill.payments.id(requireId(paymentId, 'Payment'));
  if (!payment) throw new LandError('Payment not found.', 404);
  if (bill.refund) throw new LandError('Part of this bill was refunded. Undo the refund first.', 409);
  const updated = await LandBill.findOneAndUpdate(
    { _id: bill._id, refund: null, 'payments._id': payment._id },
    { $pull: { payments: { _id: payment._id } }, $inc: { paidAmount: -payment.amount } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('Payment not found.', 404);
  await audit(owner, 'LAND_PAYMENT_REMOVED', 'LandBill', bill._id, `${payment.amount} on ${asDate(payment.paidOn)}`);
  return formatBill(updated);
}

/** Record that the owner paid back what an early end left over. */
export async function recordRefund(owner, id, body = {}) {
  const bill = await findOwned(LandBill, owner, id, 'Bill');
  const { refundDue } = formatBill(bill.toObject());
  if (refundDue <= 0) throw new LandError('There is nothing to refund on this bill.', 409);
  const paidOn = date(body.paidOn, 'refund date');
  if (paidOn > propertyToday()) throw new LandError('The refund date can’t be in the future.');
  const refund = {
    amount: refundDue,
    paidOn: calendarDateAsUTCDate(paidOn),
    method: choice(body.method, 'payment method', PAYMENT_METHODS, 'bank_transfer'),
    reference: text(body.reference, 'Reference', { max: 120 }),
  };
  const updated = await LandBill.findOneAndUpdate({ _id: bill._id, refund: null, paidAmount: bill.paidAmount }, { $set: { refund } }, { returnDocument: 'after' }).lean();
  if (!updated) throw new LandError('This bill was just changed. Reload and try again.', 409);
  await audit(owner, 'LAND_REFUND_RECORDED', 'LandBill', bill._id, `${refundDue} on ${paidOn}`);
  return formatBill(updated);
}

export async function undoRefund(owner, id) {
  const bill = await findOwned(LandBill, owner, id, 'Bill');
  if (!bill.refund) throw new LandError('This bill has no refund.', 409);
  bill.refund = null;
  await bill.save();
  await audit(owner, 'LAND_REFUND_UNDONE', 'LandBill', bill._id);
  return formatBill(bill.toObject());
}

/** What ending a lease on lastDay does to the bills that exist today. */
export async function previewEarlyEnd(lease, lastDay, percent) {
  const bills = await LandBill.find({ lease: lease._id, cancelled: false, periodEnd: { $gt: calendarDateAsUTCDate(lastDay) } }).lean();
  const after = bills.filter((bill) => bill.paidAmount >= 0.005 || asDate(bill.periodStart) <= lastDay)
    .map((bill) => formatBill({ ...bill, creditAmount: earlyEndCredit(billPeriod(bill), lastDay, percent, bill.paidAmount) }));
  return {
    refund: roundPeso(after.reduce((sum, bill) => sum + bill.refundDue, 0)),
    stillOwed: roundPeso(after.reduce((sum, bill) => sum + bill.balance, 0)),
    cancelledBills: bills.length - after.length,
  };
}

/** Note the owner's own BIR invoice for this bill. Empty values clear it. */
export async function setInvoice(owner, id, body = {}) {
  const bill = await findOwned(LandBill, owner, id, 'Bill', { cancelled: false });
  const invoiceNumber = text(body.number, 'Invoice number', { max: 60 });
  bill.invoiceNumber = invoiceNumber;
  bill.invoiceDate = invoiceNumber ? calendarDateAsUTCDate(date(body.date, 'invoice date')) : null;
  await bill.save();
  await audit(owner, 'LAND_BILL_INVOICE_SET', 'LandBill', bill._id, invoiceNumber);
  return formatBill(bill.toObject());
}

/** Track whether the company handed over its BIR Form 2307 for the tax it withheld. */
export async function setCertificate(owner, id, body = {}) {
  const bill = await findOwned(LandBill, owner, id, 'Bill', { cancelled: false });
  if (!bill.withholding) throw new LandError('This bill has no withholding tax.');
  bill.certificateReceivedOn = body.received === true ? calendarDateAsUTCDate(propertyToday()) : null;
  await bill.save();
  return formatBill(bill.toObject());
}

export async function cancelBill(owner, id, body = {}) {
  const bill = await findOwned(LandBill, owner, id, 'Bill');
  const reason = text(body.reason, 'Reason', { required: true, max: 300 });
  const updated = await LandBill.findOneAndUpdate(
    { _id: bill._id, cancelled: false, paidAmount: { $lt: 0.005 } },
    { $set: { cancelled: true, cancelReason: reason, certificateReceivedOn: null } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError(bill.cancelled ? 'This bill is already cancelled.' : 'Remove the payments on this bill before cancelling it.', 409);
  await audit(owner, 'LAND_BILL_CANCELLED', 'LandBill', bill._id, reason);
  return formatBill(updated);
}

/** Bring a cancelled bill back, worked out again from the lease as it is now. */
export async function reissueBill(owner, id) {
  const bill = await findOwned(LandBill, owner, id, 'Bill', { cancelled: true });
  const lease = await findOwned(LandLease, owner, String(bill.lease), 'Lease');
  const terms = leaseTerms(lease);
  const start = asDate(bill.periodStart);
  const period = billingPeriods(terms).find((p) => p.start === start && p.rent > 0 && p.start <= terms.occupiedUntil);
  if (!period) throw new LandError('The lease no longer has rent due on this date.', 409);
  const updated = await LandBill.findOneAndUpdate(
    { _id: bill._id, cancelled: true },
    { $set: { ...newBill(lease, terms, period), cancelled: false, cancelReason: '' } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('This bill was just changed. Reload and try again.', 409);
  await audit(owner, 'LAND_BILL_REISSUED', 'LandBill', bill._id);
  return formatBill(updated);
}

/** Issued bills must keep their exact periods when a lease's dates or billing schedule change. */
export async function assertBillsFit(lease, terms) {
  const ends = new Map(billingPeriods(terms).map((p) => [p.start, p.end]));
  const bills = await LandBill.find({ lease: lease._id, cancelled: false }).select('periodStart periodEnd').lean();
  if (bills.some((bill) => ends.get(asDate(bill.periodStart)) !== asDate(bill.periodEnd))) {
    throw new LandError('Bills were already created for these dates. Cancel them before changing the start date, term or billing schedule.', 409);
  }
}

export async function assertNoPaidBills(leaseId) {
  if (await LandBill.exists({ lease: leaseId, cancelled: false, paidAmount: { $gte: 0.005 } })) throw new LandError('A bill for this lease already has a payment. Remove the payment first.', 409);
}

export async function exportBills(owner) {
  await syncBills(owner);
  const [bills, leases, sites, parcels, businesses] = await Promise.all([
    listBills(owner),
    ...[LandLease, LandSite, LandParcel, BusinessTenant].map((Model) => Model.find({ owner }).lean()),
  ]);
  const byId = (docs) => new Map(docs.map((doc) => [String(doc._id), doc]));
  const [leaseMap, siteMap, parcelMap, businessMap] = [leases, sites, parcels, businesses].map(byId);
  const rows = bills.map((bill) => {
    const lease = leaseMap.get(bill.leaseId);
    const business = businessMap.get(String(lease?.business));
    return [bill.number, business?.legalName, business?.tin, siteMap.get(String(lease?.site))?.name, parcelMap.get(String(lease?.parcel))?.label,
      bill.periodStart, bill.periodEnd, bill.dueDate, bill.rent, bill.vat, bill.withholding, bill.amountDue, bill.creditAmount, bill.paidAmount, bill.refund?.amount || 0, bill.balance, bill.status.replace('_', ' '), bill.certificateReceivedOn, bill.invoiceNumber, bill.invoiceDate];
  });
  return {
    filename: `jptl-land-bills-${propertyToday()}.csv`,
    csv: toCsv(['Bill', 'Company', 'TIN', 'Site', 'Parcel', 'Period start', 'Period end', 'Due date', 'Rent', 'VAT', 'Withholding tax', 'Amount due', 'Credit', 'Paid', 'Refunded', 'Balance', 'Status', 'Form 2307 received', 'BIR invoice number', 'BIR invoice date'], rows),
  };
}
