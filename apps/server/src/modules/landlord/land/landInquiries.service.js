import User from '../../../shared/models/user.model.js';
import { BusinessTenant, INQUIRY_INTENTS, INQUIRY_STAGES, LandInquiry, LandParcel } from '../../../shared/models/land.model.js';
import { createNotification } from '../../../shared/services/notification.service.js';
import { calendarDateAsUTCDate } from '../../../shared/utils/propertyDatePolicy.js';
import { sendLandInquiryEmail } from '../../../shared/utils/mailer.js';
import { LandError, choice, date, number, text } from './landInput.js';
import { asDate, audit, findOwned } from './landShared.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const formatInquiry = (inquiry) => ({
  id: String(inquiry._id),
  parcelId: String(inquiry.parcel),
  businessId: inquiry.business ? String(inquiry.business) : null,
  leaseId: inquiry.lease ? String(inquiry.lease) : null,
  source: inquiry.source,
  intent: inquiry.intent || 'rent',
  companyName: inquiry.companyName,
  contactName: inquiry.contactName,
  email: inquiry.email,
  phone: inquiry.phone,
  intendedUse: inquiry.intendedUse,
  message: inquiry.message,
  stage: inquiry.stage,
  visitOn: asDate(inquiry.visitOn),
  offer: inquiry.offer ? { ...inquiry.offer, startDate: asDate(inquiry.offer.startDate) } : null,
  lostReason: inquiry.lostReason,
  notes: inquiry.notes.map((note) => ({ id: String(note._id), text: note.text, createdAt: note.createdAt })),
  createdAt: inquiry.createdAt,
});

export const listInquiries = async (owner) => (await LandInquiry.find({ owner }).sort({ createdAt: -1 }).lean()).map(formatInquiry);

function readInquiry(body, { emailRequired, defaultIntent = 'rent' }) {
  const email = text(body.email, 'Email', { required: emailRequired, max: 254 }).toLowerCase();
  if (email && !EMAIL.test(email)) throw new LandError('Enter a valid email.');
  const phone = text(body.phone, 'Phone', { max: 40 });
  if (!email && !phone) throw new LandError('Enter an email or a phone number.');
  const intent = choice(body.intent, 'inquiry type', INQUIRY_INTENTS, defaultIntent);
  const contactName = text(body.contactName, 'Contact person', { required: true, max: 120 });
  const rawCompany = text(body.companyName, 'Company or brand', { required: intent === 'rent', max: 200 });
  return {
    intent,
    companyName: rawCompany || contactName,
    contactName,
    email,
    phone,
    intendedUse: text(body.intendedUse, 'Planned use', { max: 300 }),
    message: text(body.message, 'Message', { max: 2000 }),
  };
}

/** Sent from a public listing by someone without an account. */
export async function receiveInquiry(parcel, body = {}) {
  const listingType = parcel.listing?.listingType || 'rent';
  const defaultIntent = listingType === 'sale' ? 'buy' : 'rent';
  const parsed = readInquiry(body, { emailRequired: true, defaultIntent });
  if (listingType === 'rent' && parsed.intent === 'buy') throw new LandError('This land is listed for rent only.');
  if (listingType === 'sale' && parsed.intent === 'rent') throw new LandError('This land is listed for sale only.');
  const inquiry = await LandInquiry.create({ owner: parcel.owner, parcel: parcel._id, source: 'listing', ...parsed });
  await createNotification({
    userId: parcel.owner, type: 'lease', refModel: 'LandInquiry', refId: inquiry._id,
    title: inquiry.intent === 'buy' ? 'New land purchase inquiry' : 'New land inquiry',
    body: `${inquiry.companyName} wants to ${inquiry.intent === 'buy' ? 'buy' : 'lease'} ${parcel.label}.`,
  });
  // The inquiry is already saved, so a failed email must not look like a failed inquiry.
  const owner = await User.findById(parcel.owner).select('email firstName').lean();
  const { companyName, contactName, email, phone, intendedUse, message, intent } = inquiry;
  const delivery = await sendLandInquiryEmail({ to: owner.email, name: owner.firstName, parcelLabel: parcel.label, companyName, contactName, email, phone, intendedUse, message, intent });
  if (!delivery.success) console.warn('Land inquiry email not sent:', delivery.error);
}

/** Written down by the owner, for example after a phone call. */
export async function createInquiry(owner, body = {}) {
  const parcel = await findOwned(LandParcel, owner, body.parcelId, 'Parcel', { status: 'active' });
  const defaultIntent = parcel.listing?.listingType === 'sale' ? 'buy' : 'rent';
  const inquiry = await LandInquiry.create({ owner, parcel: parcel._id, source: 'manual', ...readInquiry(body, { emailRequired: false, defaultIntent }) });
  await audit(owner, 'LAND_INQUIRY_CREATED', 'LandInquiry', inquiry._id, inquiry.companyName);
  return formatInquiry(inquiry.toObject());
}

function readOffer(body = {}, intent = 'rent') {
  if (intent === 'buy') {
    return {
      salePrice: number(body.salePrice, 'Purchase price offered', { min: 1, max: 1e12 }),
      paymentTerms: text(body.paymentTerms, 'Payment terms', { max: 300 }),
    };
  }
  const optional = (key, label, limits) => number(body[key], label, { ...limits, fallback: null });
  return {
    rentBasis: choice(body.rentBasis, 'rent type', ['fixed', 'per_sqm'], 'per_sqm'),
    rentRate: number(body.rentRate, 'Rent offered', { min: 0.01, max: 1e9 }),
    termMonths: optional('termMonths', 'Lease term', { min: 1, max: 1188, integer: true }),
    startDate: body.startDate ? calendarDateAsUTCDate(date(body.startDate, 'start date')) : null,
    escalationPercent: optional('escalationPercent', 'Rent increase', { max: 50 }),
    rentFreeMonths: optional('rentFreeMonths', 'Rent-free months', { max: 1188, integer: true }),
    depositAmount: optional('depositAmount', 'Deposit', {}),
  };
}

/** Move an inquiry along. "Won" is set only by creating its lease or marking the parcel sold. */
export async function updateInquiry(owner, id, body = {}) {
  const inquiry = await findOwned(LandInquiry, owner, id, 'Inquiry');
  const stage = choice(body.stage, 'stage', INQUIRY_STAGES.filter((value) => value !== 'won'));
  const intent = inquiry.intent || 'rent';
  const changes = {
    stage,
    visitOn: body.visitOn ? calendarDateAsUTCDate(date(body.visitOn, 'visit date')) : null,
    lostReason: stage === 'lost' ? text(body.lostReason, 'Reason', { required: true, max: 300 }) : '',
  };
  if (stage === 'visit' && !changes.visitOn) throw new LandError('Enter the visit date.');
  if (stage === 'offer' || (intent === 'buy' ? body.offer?.salePrice : body.offer?.rentRate)) changes.offer = readOffer(body.offer, intent);
  const updated = await LandInquiry.findOneAndUpdate({ _id: inquiry._id, lease: null }, { $set: changes }, { returnDocument: 'after' }).lean();
  if (!updated) throw new LandError('This inquiry already became a lease.', 409);
  await audit(owner, 'LAND_INQUIRY_UPDATED', 'LandInquiry', inquiry._id, stage);
  return formatInquiry(updated);
}

export async function addNote(owner, id, body = {}) {
  const inquiry = await findOwned(LandInquiry, owner, id, 'Inquiry');
  const note = text(body.text, 'Note', { required: true, max: 1000 });
  const updated = await LandInquiry.findOneAndUpdate(
    { _id: inquiry._id, 'notes.199': { $exists: false } },
    { $push: { notes: { text: note } } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('This inquiry has too many notes.', 409);
  return formatInquiry(updated);
}

/** Deletes the person's details for good. A lease made from the inquiry stays. */
export async function removeInquiry(owner, id) {
  const inquiry = await findOwned(LandInquiry, owner, id, 'Inquiry');
  await inquiry.deleteOne();
  await audit(owner, 'LAND_INQUIRY_DELETED', 'LandInquiry', inquiry._id);
}

/** Get the company record to lease to, adding it from the inquiry the first time. */
export async function companyFromInquiry(owner, id) {
  const inquiry = await findOwned(LandInquiry, owner, id, 'Inquiry');
  if (inquiry.lease) throw new LandError('This inquiry already became a lease.', 409);
  if (inquiry.business) return { businessId: String(inquiry.business) };
  const { companyName, contactName, email, phone, intendedUse } = inquiry;
  const sameName = { $expr: { $or: ['$legalName', '$tradeName'].map((field) => ({ $eq: [{ $toLower: field }, companyName.toLowerCase()] })) } };
  let business = await BusinessTenant.findOne({ owner, ...sameName });
  const isNew = !business;
  if (isNew) business = await BusinessTenant.create({ owner, legalName: companyName, contactName, contactEmail: email, contactPhone: phone, industry: intendedUse.slice(0, 120) });
  const linked = await LandInquiry.updateOne({ _id: inquiry._id, business: null }, { $set: { business: business._id } });
  if (!linked.modifiedCount) { // a second click got there first
    if (isNew) await business.deleteOne();
    return { businessId: String((await findOwned(LandInquiry, owner, id, 'Inquiry')).business) };
  }
  if (isNew) await audit(owner, 'BUSINESS_TENANT_CREATED', 'BusinessTenant', business._id, companyName);
  return { businessId: String(business._id) };
}
