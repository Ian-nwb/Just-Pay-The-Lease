import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import PDFDocument from 'pdfkit';
import { nextInSeries } from '../models/counter.model.js';
import Payment from '../models/payment.model.js';
import Property from '../models/property.model.js';
import Unit from '../models/unit.model.js';
import User from '../models/user.model.js';
import { sendEmail } from './email.service.js';

/*
 * Acknowledgement receipts for rent and utility payments. Every amount a landlord confirms
 * (one entry in paymentAllocations) gets its own receipt number from the landlord's yearly
 * series, e.g. AR-2026-00012, and a PDF anyone on the bill can download. It is not an
 * official receipt (OR) for BIR purposes; the PDF says so.
 */

export class ReceiptError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../assets/fonts');
const FONT = path.join(FONT_DIR, 'LiberationSans-Regular.ttf');
const FONT_BOLD = path.join(FONT_DIR, 'LiberationSans-Bold.ttf');
const TZ = 'Asia/Manila';

const CHANNELS = {
  qr_transfer: 'QR transfer',
  bank_transfer: 'Bank transfer',
  ewallet_transfer: 'E-wallet transfer',
  onsite: 'Cash / paid onsite',
  paymongo_qrph: 'QR Ph (PayMongo)',
};

const peso = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const longDate = (value) => (value ? new Date(value).toLocaleDateString('en-PH', { timeZone: TZ, year: 'numeric', month: 'long', day: 'numeric' }) : '');
const fullName = (user) => [user?.firstName, user?.middleName, user?.lastName].filter(Boolean).join(' ');

/** A new receipt number in the landlord's series for this year (Manila time). */
export async function nextReceiptNumber(landlordId, when = new Date()) {
  const year = new Date(when).toLocaleDateString('en-PH', { timeZone: TZ, year: 'numeric' });
  const seq = await nextInSeries(`receipt:${landlordId}:${year}`);
  return `AR-${year}-${String(seq).padStart(5, '0')}`;
}

// ─── Amount in words, as written on Philippine receipts ───
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function under1000(n) {
  const parts = [];
  if (n >= 100) { parts.push(`${ONES[Math.floor(n / 100)]} hundred`); n %= 100; }
  if (n >= 20) { parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')); } else if (n > 0) parts.push(ONES[n]);
  return parts.join(' ');
}
export function amountInWords(value) {
  const cents = Math.round(Number(value || 0) * 100);
  let whole = Math.floor(cents / 100);
  const centavos = cents % 100;
  if (whole === 0) return `zero pesos and ${String(centavos).padStart(2, '0')}/100`;
  const scales = ['', 'thousand', 'million', 'billion'];
  const words = [];
  for (let i = 0; whole > 0 && i < scales.length; i += 1) {
    const chunk = whole % 1000;
    if (chunk) words.unshift([under1000(chunk), scales[i]].filter(Boolean).join(' '));
    whole = Math.floor(whole / 1000);
  }
  const text = words.join(' ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} pesos and ${String(centavos).padStart(2, '0')}/100`;
}

/** The landlord who owns the bill's unit or property. */
async function landlordOf(payment) {
  let propertyId = payment.property;
  if (!propertyId && payment.unit) propertyId = (await Unit.findById(payment.unit).select('property').lean())?.property;
  const property = propertyId ? await Property.findById(propertyId).select('name address city province landlord').lean() : null;
  const landlord = property?.landlord ? await User.findById(property.landlord).select('firstName middleName lastName company email phone officePhone').lean() : null;
  return { property, landlord };
}

/**
 * Receipts for a bill: one per confirmed amount. Allocations confirmed before receipt numbers
 * existed get one now. A paid bill from before allocations existed counts as one payment.
 */
export async function receiptsFor(payment) {
  const allocations = payment.paymentAllocations || [];
  const missing = allocations.filter((a) => !a.receiptNumber);
  if (missing.length) {
    const { landlord } = await landlordOf(payment);
    const owner = landlord?._id || allocations[0]?.confirmedBy;
    for (const allocation of missing) {
      const number = await nextReceiptNumber(owner, allocation.confirmedAt);
      // Only fills an empty slot, so two requests at once can't give one payment two numbers.
      const res = await Payment.updateOne(
        { _id: payment._id, paymentAllocations: { $elemMatch: { _id: allocation._id, receiptNumber: null } } },
        { $set: { 'paymentAllocations.$.receiptNumber': number } },
      );
      if (res.modifiedCount) allocation.receiptNumber = number;
      else allocation.receiptNumber = (await Payment.findById(payment._id).select('paymentAllocations').lean())
        ?.paymentAllocations.find((a) => String(a._id) === String(allocation._id))?.receiptNumber || null;
    }
  }
  const list = allocations.map((a) => ({
    id: String(a._id),
    receiptNumber: a.receiptNumber,
    amount: Number(a.amount),
    channel: a.channel,
    reference: a.reference || '',
    confirmedAt: a.confirmedAt,
    voided: Boolean(a.reversedAt),
    reversedAt: a.reversedAt || null,
    reversalReason: a.reversalReason || '',
  }));
  if (!list.length && payment.status === 'paid') {
    list.push({
      id: 'payment',
      receiptNumber: payment.receiptNumber || `RCP-${String(payment._id).slice(-8).toUpperCase()}`,
      amount: Number(payment.paidAmount || payment.amount),
      channel: payment.paymentChannel,
      reference: payment.transferReference || '',
      confirmedAt: payment.paidAt || payment.updatedAt,
      voided: false,
    });
  }
  return list;
}

/** Receipts on a bill for lists (no database writes): confirmed amounts, plus legacy paid bills. */
export function listReceipts(payment) {
  const list = (payment.paymentAllocations || []).map((a) => ({
    id: String(a._id), receiptNumber: a.receiptNumber || null, amount: Number(a.amount), confirmedAt: a.confirmedAt, voided: Boolean(a.reversedAt),
  }));
  if (!list.length && payment.status === 'paid') {
    list.push({ id: 'payment', receiptNumber: payment.receiptNumber || null, amount: Number(payment.paidAmount || payment.amount), confirmedAt: payment.paidAt || null, voided: false });
  }
  return list;
}

/** Everything the PDF needs for one receipt. `receiptId` is an allocation id; default: the latest. */
async function receiptData(payment, receiptId) {
  const receipts = await receiptsFor(payment);
  if (!receipts.length) throw new ReceiptError('There’s no receipt yet: it’s issued once the landlord confirms a payment.', 409);
  const receipt = receiptId ? receipts.find((r) => r.id === String(receiptId)) : receipts.filter((r) => !r.voided).at(-1) || receipts.at(-1);
  if (!receipt) throw new ReceiptError('Receipt not found.', 404);
  const [{ property, landlord }, tenant, unit] = await Promise.all([
    landlordOf(payment),
    User.findById(payment.tenant).select('firstName middleName lastName email phone').lean(),
    payment.unit ? Unit.findById(payment.unit).select('label').lean() : null,
  ]);
  const paidToDate = receipts.filter((r) => !r.voided && new Date(r.confirmedAt) <= new Date(receipt.confirmedAt)).reduce((sum, r) => sum + r.amount, 0);
  return {
    receipt,
    payment: {
      id: String(payment._id),
      period: payment.period || (payment.chargeType === 'utility' ? 'Utilities' : 'Rent'),
      billed: Number(payment.amount),
      dueDate: payment.dueDate,
      paidToDate,
      balance: Math.max(0, Number(payment.amount) - paidToDate),
    },
    tenant: { name: fullName(tenant) || 'Tenant', email: tenant?.email || '' },
    place: [property?.name, unit?.label].filter(Boolean).join(' · '),
    address: [property?.address, property?.city, property?.province].filter(Boolean).join(', '),
    landlord: {
      name: fullName(landlord) || 'Landlord',
      company: landlord?.company || '',
      contact: [landlord?.email, landlord?.phone || landlord?.officePhone].filter(Boolean).join(' · '),
    },
  };
}

/** Draws the receipt into a PDF document. */
function draw(doc, data) {
  const { receipt, payment, tenant, landlord } = data;
  const ink = '#1A1A17';
  const muted = '#5F5E55';
  const brand = '#2A3488';
  const left = 56;
  const width = doc.page.width - left * 2;

  doc.registerFont('body', FONT);
  doc.registerFont('bold', FONT_BOLD);

  // Header band
  doc.rect(0, 0, doc.page.width, 8).fill(brand);
  doc.fillColor(brand).font('bold').fontSize(11).text(landlord.company || landlord.name, left, 40);
  if (landlord.company) doc.fillColor(muted).font('body').fontSize(9).text(landlord.name);
  if (landlord.contact) doc.fillColor(muted).font('body').fontSize(9).text(landlord.contact);

  doc.fillColor(ink).font('bold').fontSize(18).text('ACKNOWLEDGEMENT RECEIPT', left, 40, { width, align: 'right' });
  doc.fillColor(muted).font('body').fontSize(10).text(`No. ${receipt.receiptNumber}`, { width, align: 'right' });
  doc.text(`Date: ${longDate(receipt.confirmedAt)}`, { width, align: 'right' });

  let y = 120;
  doc.moveTo(left, y).lineTo(left + width, y).lineWidth(0.5).strokeColor('#C5C4B9').stroke();
  y += 18;

  // Received from … the sum of …
  doc.fillColor(muted).font('body').fontSize(9).text('RECEIVED FROM', left, y);
  doc.fillColor(ink).font('bold').fontSize(13).text(tenant.name, left, y + 12);
  if (data.place) doc.fillColor(muted).font('body').fontSize(10).text(data.place, left, doc.y + 2);
  if (data.address) doc.fillColor(muted).font('body').fontSize(9).text(data.address, left, doc.y + 1, { width: width * 0.6 });

  doc.fillColor(muted).font('body').fontSize(9).text('AMOUNT RECEIVED', left, y, { width, align: 'right' });
  doc.fillColor(ink).font('bold').fontSize(22).text(peso(receipt.amount), left, y + 12, { width, align: 'right' });

  y = Math.max(doc.y, y + 70) + 16;
  doc.roundedRect(left, y, width, 30, 4).fill('#F2F2F0');
  doc.fillColor(ink).font('body').fontSize(10).text(`The sum of ${amountInWords(receipt.amount)}`, left + 12, y + 10, { width: width - 24 });
  y += 46;

  // Details table
  const rows = [
    ['For', payment.period],
    ['Payment method', CHANNELS[receipt.channel] || 'Payment'],
    receipt.reference ? ['Reference no.', receipt.reference] : null,
    ['Amount billed', peso(payment.billed)],
    ['Paid to date', peso(payment.paidToDate)],
    ['Balance remaining', peso(payment.balance)],
  ].filter(Boolean);
  for (const [label, value] of rows) {
    doc.fillColor(muted).font('body').fontSize(10).text(label, left, y, { width: width / 2 });
    doc.fillColor(ink).font(label === 'Balance remaining' ? 'bold' : 'body').fontSize(10).text(value, left + width / 2, y, { width: width / 2, align: 'right' });
    y += 20;
    doc.moveTo(left, y - 5).lineTo(left + width, y - 5).lineWidth(0.3).strokeColor('#EFEFED').stroke();
  }

  // A reversed payment: say so plainly before the signature block.
  if (receipt.voided) {
    doc.fillColor('#B91C1C').font('bold').fontSize(10)
      .text(`Voided on ${longDate(receipt.reversedAt)}: the landlord reversed this payment${receipt.reversalReason ? ` (${receipt.reversalReason})` : ''}.`, left, y + 10, { width });
    y = doc.y;
  }

  // Received by
  y += 24;
  doc.fillColor(muted).font('body').fontSize(9).text('RECEIVED BY', left, y);
  doc.fillColor(ink).font('bold').fontSize(11).text(landlord.name, left, y + 12);
  doc.fillColor(muted).font('body').fontSize(9).text(`Confirmed in JPTL on ${longDate(receipt.confirmedAt)}`, left, doc.y + 2);

  // Voided after a reversal: a stamp across the page
  if (receipt.voided) {
    doc.save();
    doc.rotate(-20, { origin: [doc.page.width / 2, 330] });
    doc.fillColor('#B91C1C').opacity(0.18).font('bold').fontSize(90).text('VOID', 0, 280, { width: doc.page.width, align: 'center' });
    doc.restore();
    doc.opacity(1);
  }

  // Footer
  const footY = doc.page.height - 90;
  doc.moveTo(left, footY).lineTo(left + width, footY).lineWidth(0.5).strokeColor('#C5C4B9').stroke();
  doc.fillColor(muted).font('body').fontSize(8)
    .text('This acknowledgement receipt confirms that the landlord received the amount above. It is not an official receipt (OR) for BIR purposes.', left, footY + 10, { width })
    .text(`Generated by JPTL · Bill ${payment.id} · Receipt ${receipt.receiptNumber}`, left, doc.y + 4, { width });
}

/** Renders the PDF into a Buffer. */
export function render(data) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Receipt ${data.receipt.receiptNumber}`, Author: 'JPTL' } });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    draw(doc, data);
    doc.end();
  });
}

/** The PDF of one receipt on a bill: { buffer, filename }. Callers check who may see the bill. */
export async function receiptPdf(paymentDoc, receiptId) {
  const data = await receiptData(paymentDoc, receiptId);
  return { buffer: await render(data), filename: `${data.receipt.receiptNumber}.pdf` };
}

/** Emails the newest receipt on a bill to the tenant. Best effort: never fails the caller. */
export async function emailLatestReceipt(paymentId) {
  try {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return;
    const payment = await Payment.findById(paymentId).lean();
    if (!payment) return;
    const data = await receiptData(payment);
    if (!data.tenant.email || data.receipt.voided) return;
    const buffer = await render(data);
    await sendEmail({
      to: data.tenant.email,
      subject: `Receipt ${data.receipt.receiptNumber}: ${peso(data.receipt.amount)} for ${data.payment.period}`,
      html: `<p>Hi ${data.tenant.name.split(' ')[0]},</p>
<p>${data.landlord.company || data.landlord.name} confirmed your payment of <strong>${peso(data.receipt.amount)}</strong> for ${data.payment.period}.${data.payment.balance > 0 ? ` Remaining balance: ${peso(data.payment.balance)}.` : ''}</p>
<p>Your receipt is attached. You can also download it any time from Rent &amp; Payments in JPTL.</p>`,
      attachments: [{ filename: `${data.receipt.receiptNumber}.pdf`, content: buffer, contentType: 'application/pdf' }],
    });
  } catch (error) {
    console.error('Receipt email not sent:', error.message);
  }
}

export const isObjectId = (value) => typeof value === 'string' && mongoose.isObjectIdOrHexString(value);
