import { BusinessTenant, LandLease, LandPaymentProof, PAYMENT_METHODS } from '../../../shared/models/land.model.js';
import { createNotification } from '../../../shared/services/notification.service.js';
import { calendarDateAsUTCDate, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import { addPayment, formatBill } from './landBilling.service.js';
import { notifyCompany } from './landCompanies.service.js';
import { readFile, sendFile, storeFile } from './landFiles.js';
import { LandError, choice, date, number, text } from './landInput.js';
import { roundPeso } from './landRent.js';
import { asDate, audit, findOwned } from './landShared.js';

const peso = (value) => `₱${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`;

export const formatProof = (proof) => ({
  id: String(proof._id),
  billId: String(proof.bill),
  amount: proof.amount,
  paidOn: asDate(proof.paidOn),
  method: proof.method,
  reference: proof.reference,
  hasReceipt: Boolean(proof.receipt?.publicId),
  status: proof.status,
  rejectReason: proof.rejectReason,
  submittedAt: proof.createdAt,
});

export const listProofs = async (filter) => (await LandPaymentProof.find(filter).sort({ createdAt: -1 }).lean()).map(formatProof);

/** A company says it paid. Nothing counts as paid until the owner accepts it. */
export async function submitProof(userId, billDoc, body = {}, file) {
  const bill = formatBill(billDoc);
  if (bill.balance <= 0) throw new LandError('This bill has nothing left to pay.', 409);
  const amount = roundPeso(number(body.amount, 'Amount', { min: 0.01 }));
  if (amount > bill.balance) throw new LandError(`Only ${peso(bill.balance)} is left to pay on this bill.`);
  const paidOn = date(body.paidOn, 'payment date');
  if (paidOn > propertyToday()) throw new LandError('The payment date can’t be in the future.');
  const method = choice(body.method, 'payment method', PAYMENT_METHODS, 'bank_transfer');
  const reference = text(body.reference, 'Reference', { max: 120 });
  if (!file && !reference) throw new LandError('Attach a receipt or enter the reference number.');
  if (await LandPaymentProof.exists({ bill: billDoc._id, status: 'pending' })) throw new LandError('A payment for this bill is already waiting for review.', 409);

  const lease = await LandLease.findById(billDoc.lease).select('business').lean();
  const receipt = file ? await storeFile(file, 'jptl_land_receipts', 'receipt') : undefined;
  let proof;
  try {
    proof = await LandPaymentProof.create({ owner: billDoc.owner, bill: billDoc._id, business: lease.business, submittedBy: userId, amount, paidOn: calendarDateAsUTCDate(paidOn), method, reference, receipt });
  } catch (error) {
    if (error.code === 11000) throw new LandError('A payment for this bill is already waiting for review.', 409);
    throw error;
  }
  const business = await BusinessTenant.findById(lease.business).select('legalName tradeName').lean();
  await createNotification({
    userId: billDoc.owner, type: 'payment', refModel: 'LandBill', refId: billDoc._id, title: 'Payment to review',
    body: `${business.tradeName || business.legalName} sent proof of ${peso(amount)} for bill ${bill.number}.`,
  });
  return formatProof(proof);
}

/** Accepting records the payment; rejecting tells the company why. */
export async function reviewProof(owner, id, body = {}) {
  const proof = await findOwned(LandPaymentProof, owner, id, 'Payment proof');
  const accept = body.accept === true;
  const rejectReason = accept ? '' : text(body.reason, 'Reason', { required: true, max: 300 });
  // Claimed first, so two clicks can't record the same payment twice.
  const claimed = await LandPaymentProof.findOneAndUpdate(
    { _id: proof._id, status: 'pending' },
    { $set: { status: accept ? 'accepted' : 'rejected', rejectReason } },
    { returnDocument: 'after' },
  ).lean();
  if (!claimed) throw new LandError('This payment was already reviewed.', 409);
  if (accept) {
    try {
      await addPayment(owner, String(proof.bill), { amount: proof.amount, paidOn: asDate(proof.paidOn), method: proof.method, reference: proof.reference });
    } catch (error) {
      await LandPaymentProof.updateOne({ _id: proof._id }, { $set: { status: 'pending' } });
      throw error;
    }
  } else {
    await audit(owner, 'LAND_PAYMENT_PROOF_REJECTED', 'LandBill', proof.bill, rejectReason);
  }
  await notifyCompany(proof.business, {
    type: 'payment', refModel: 'LandBill', refId: proof.bill,
    title: accept ? 'Payment accepted' : 'Payment not accepted',
    body: accept ? `Your payment of ${peso(proof.amount)} was recorded.` : `Your payment of ${peso(proof.amount)} was not accepted: ${rejectReason}`,
  });
  return formatProof(claimed);
}

export async function sendReceipt(res, proof) {
  if (!proof?.receipt?.publicId) throw new LandError('Receipt not found.', 404);
  sendFile(res, await readFile(proof.receipt), proof.receipt.format, proof.receipt.name);
}
