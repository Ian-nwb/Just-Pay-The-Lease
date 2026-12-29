import { deleteListingPhotos } from '../../../shared/config/cloudinary.js';
import User from '../../../shared/models/user.model.js';
import { BILLING_FREQUENCIES, BusinessTenant, LandBill, LandDocument, LandInquiry, LandLease, LandParcel, LandPermit, LandSite, PAYMENT_METHODS, ZONING_TYPES } from '../../../shared/models/land.model.js';
import { addCalendarDays, calendarDateAsUTCDate, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import { assertBillsFit, assertNoPaidBills, listBills, previewEarlyEnd, syncBills } from './landBilling.service.js';
import { listLogins, notifyCompany } from './landCompanies.service.js';
import { LandError, choice, date, number, text } from './landInput.js';
import { formatListing } from './landListings.service.js';
import { listDocuments } from './landDocuments.service.js';
import { listInquiries } from './landInquiries.service.js';
import { listPermits } from './landPermits.service.js';
import { listProofs } from './landProofs.service.js';
import { billAmounts, billingPeriods, describeLease, leaseEndDate, roundPeso } from './landRent.js';
import { asDate, audit, findOwned, leaseTerms, todayAsDate } from './landShared.js';

const KEY_DATE_WINDOW_DAYS = 180;
const area = (value) => Math.round(value * 100) / 100;

/* ── Output ─────────────────────────────────────────────────────────────── */

export const formatLease = (lease, today) => ({
  id: String(lease._id),
  siteId: String(lease.site),
  parcelId: String(lease.parcel),
  businessId: String(lease.business),
  depositAmount: lease.depositAmount,
  permittedUse: lease.permittedUse,
  notes: lease.notes,
  terminationReason: lease.terminationReason,
  refundPercent: lease.refundPercent,
  depositReturn: lease.depositReturn ? { amount: lease.depositReturn.amount, returnedOn: asDate(lease.depositReturn.returnedOn), method: lease.depositReturn.method, reference: lease.depositReturn.reference, note: lease.depositReturn.note } : null,
  ...leaseTerms(lease),
  ...describeLease(leaseTerms(lease), today),
});

const formatSite = ({ _id, owner, __v, createdAt, updatedAt, ...site }) => ({ id: String(_id), ...site });
const formatParcel = ({ _id, site, label, areaSqm, notes, soldAt, soldPrice, buyerName, listing }) => ({
  id: String(_id), siteId: String(site), label, areaSqm, notes,
  soldAt: asDate(soldAt), soldPrice: soldPrice ?? null, buyerName: buyerName || '',
  listing: formatListing({ listing }),
});
const formatBusiness = ({ _id, owner, __v, createdAt, updatedAt, ...business }) => ({ id: String(_id), ...business });

/** What needs attention soon. Expired permits and unreturned deposits stay listed until they are handled. */
function keyDates(leases, permits, today) {
  const until = addCalendarDays(today, KEY_DATE_WINDOW_DAYS);
  const open = leases.filter((lease) => lease.state === 'active' || lease.state === 'upcoming');
  const leaseDates = open.flatMap((lease) => [
    { type: 'lease_start', date: lease.state === 'upcoming' ? lease.startDate : null },
    { type: 'rent_increase', date: lease.nextIncrease?.date, amount: lease.nextIncrease?.monthlyRent },
    { type: 'renewal_notice', date: lease.renewalNoticeBy },
    { type: 'lease_end', date: lease.occupiedUntil },
  ].filter(({ date: on }) => on && on >= today).map((entry) => ({ ...entry, leaseId: lease.id })));
  const deposits = leases
    .filter((lease) => (lease.state === 'ended' || lease.state === 'terminated') && lease.depositAmount > 0 && !lease.depositReturn)
    .map((lease) => ({ type: 'deposit_return', date: lease.occupiedUntil, amount: lease.depositAmount, leaseId: lease.id }));
  const permitDates = permits
    .filter((permit) => permit.expiresOn && open.some((lease) => lease.id === permit.leaseId))
    .map((permit) => ({ type: 'permit_expiry', date: permit.expiresOn, leaseId: permit.leaseId, permitId: permit.id, permitType: permit.type, name: permit.name }));
  return [...leaseDates, ...permitDates, ...deposits].filter((entry) => entry.date <= until).sort((a, b) => a.date.localeCompare(b.date));
}

function billSummary(bills, today) {
  const month = today.slice(0, 7);
  const sum = (list, pick) => roundPeso(list.reduce((total, item) => total + pick(item), 0));
  const overdue = bills.filter((bill) => bill.status === 'overdue');
  return {
    outstanding: sum(bills, (bill) => bill.balance),
    overdue: sum(overdue, (bill) => bill.balance),
    overdueCount: overdue.length,
    collectedThisMonth: roundPeso(sum(bills.flatMap((bill) => bill.payments).filter((p) => p.paidOn.startsWith(month)), (p) => p.amount)
      - sum(bills.filter((bill) => bill.refund?.paidOn.startsWith(month)), (bill) => bill.refund.amount)),
    refundsDue: sum(bills, (bill) => bill.refundDue),
    missingInvoices: bills.filter((bill) => bill.status !== 'cancelled' && bill.dueDate <= today && !bill.invoiceNumber).length,
    missingCertificates: bills.filter((bill) => bill.status === 'paid' && bill.paidAmount > 0 && bill.withholding > 0 && !bill.certificateReceivedOn).length,
  };
}

/** Everything the Land page shows. Archived sites and parcels stay out; their leases keep their names. */
export async function getPortfolio(owner, today = propertyToday()) {
  await syncBills(owner, today);
  const [sites, parcels, businesses, leaseDocs, allBills, allPermits, account, logins, proofs, inquiries, documents] = await Promise.all([
    LandSite.find({ owner }).sort({ name: 1 }).lean(),
    LandParcel.find({ owner }).sort({ label: 1 }).lean(),
    BusinessTenant.find({ owner }).sort({ legalName: 1 }).lean(),
    LandLease.find({ owner }).sort({ startDate: -1 }).lean(),
    listBills(owner, today),
    listPermits(owner, today),
    User.findById(owner).select('firstName lastName company email').lean(),
    listLogins(owner),
    listProofs({ owner }),
    listInquiries(owner),
    listDocuments({ owner }),
  ]);
  const siteNames = new Map(sites.map((s) => [String(s._id), s.name]));
  const parcelById = new Map(parcels.map((p) => [String(p._id), p]));
  const businessNames = new Map(businesses.map((b) => [String(b._id), b.tradeName || b.legalName]));
  const leases = leaseDocs.map((doc) => {
    const lease = formatLease(doc, today);
    return {
      ...lease,
      siteName: siteNames.get(lease.siteId) || '',
      parcelLabel: parcelById.get(lease.parcelId)?.label || '',
      businessName: businessNames.get(lease.businessId) || '',
    };
  });
  const leaseIds = new Set(leases.map((lease) => lease.id));
  const bills = allBills.filter((bill) => leaseIds.has(bill.leaseId));
  const permits = allPermits.filter((permit) => leaseIds.has(permit.leaseId));
  const active = leases.filter((lease) => lease.state === 'active');
  const leasedParcels = new Set(active.map((lease) => lease.parcelId));
  const activeSites = sites.filter((s) => s.status === 'active');

  return {
    today,
    summary: {
      totalSqm: area(activeSites.reduce((sum, s) => sum + s.areaSqm, 0)),
      leasedSqm: area([...leasedParcels].reduce((sum, id) => sum + (parcelById.get(id)?.areaSqm || 0), 0)),
      activeLeases: active.length,
      monthlyRent: roundPeso(active.reduce((sum, lease) => sum + lease.currentMonthlyRent, 0)),
      newInquiries: inquiries.filter((inquiry) => inquiry.stage === 'new').length,
      ...billSummary(bills, today),
    },
    lessor: { name: account?.company || `${account?.firstName || ''} ${account?.lastName || ''}`.trim(), email: account?.email || '' },
    keyDates: keyDates(leases, permits, today),
    sites: activeSites.map((site) => ({
      ...formatSite(site),
      parcels: parcels.filter((p) => p.status === 'active' && String(p.site) === String(site._id)).map(formatParcel),
    })),
    businesses: businesses.map(formatBusiness),
    leases,
    bills,
    permits,
    logins,
    proofs,
    documents,
    inquiries: inquiries.map((inquiry) => {
      const parcel = parcelById.get(inquiry.parcelId);
      return { ...inquiry, parcelLabel: parcel?.label || '', siteName: siteNames.get(String(parcel?.site)) || '' };
    }),
  };
}

/* ── Sites ──────────────────────────────────────────────────────────────── */

function readSite(body = {}) {
  const latitude = number(body.latitude, 'Latitude', { min: -90, max: 90, fallback: null });
  const longitude = number(body.longitude, 'Longitude', { min: -180, max: 180, fallback: null });
  if ((latitude === null) !== (longitude === null)) throw new LandError('Enter both latitude and longitude, or leave both empty.');
  return {
    name: text(body.name, 'Site name', { required: true, max: 120 }),
    address: text(body.address, 'Address', { required: true, max: 300 }),
    city: text(body.city, 'City or municipality', { required: true, max: 120 }),
    province: text(body.province, 'Province', { max: 120 }),
    areaSqm: area(number(body.areaSqm, 'Lot area', { min: 0.01, max: 1e9 })),
    titleNumber: text(body.titleNumber, 'Title number', { max: 80 }),
    taxDeclarationNumber: text(body.taxDeclarationNumber, 'Tax declaration number', { max: 80 }),
    zoning: choice(body.zoning, 'zoning', ZONING_TYPES, 'commercial'),
    roadFrontageM: number(body.roadFrontageM, 'Road frontage', { max: 1e5, fallback: null }),
    utilities: Object.fromEntries(['power', 'water', 'drainage', 'internet'].map((key) => [key, body.utilities?.[key] === true])),
    latitude,
    longitude,
    notes: text(body.notes, 'Notes', { max: 2000 }),
  };
}

export async function createSite(owner, body) {
  const site = await LandSite.create({ owner, ...readSite(body) });
  // A land-only host skips the homes setup; their first site finishes setting up hosting.
  await User.updateOne({ _id: owner, hostingPending: true }, { $set: { hostingPending: false, onboardingCompleted: true } });
  await audit(owner, 'LAND_SITE_CREATED', 'LandSite', site._id, site.name);
  return formatSite(site.toObject());
}

export async function updateSite(owner, id, body) {
  const changes = readSite(body);
  await findOwned(LandSite, owner, id, 'Site', { status: 'active' });
  const site = await LandSite.findOneAndUpdate(
    { _id: id, owner, status: 'active', allocatedSqm: { $lte: changes.areaSqm } },
    { $set: changes },
    { returnDocument: 'after' },
  ).lean();
  if (!site) throw new LandError('The lot area can’t be smaller than the parcels already on it.', 409);
  await audit(owner, 'LAND_SITE_UPDATED', 'LandSite', site._id, site.name);
  return formatSite(site);
}

/** Records with lease history are archived, so past leases stay readable. Others are deleted. */
export async function removeSite(owner, id) {
  const site = await findOwned(LandSite, owner, id, 'Site', { status: 'active' });
  if (await LandDocument.exists({ site: site._id, lease: null })) throw new LandError('This site still has documents. Delete them first.', 409);
  const parcels = await LandParcel.find({ site: site._id, status: 'active' }).select('_id').lean();
  for (const parcel of parcels) await removeParcel(owner, String(parcel._id));
  const removed = await LandSite.findOneAndUpdate({ _id: site._id, status: 'active', allocatedSqm: { $lt: 0.005 } }, { $set: { status: 'archived' } });
  if (!removed) throw new LandError('This site changed while you were removing it. Try again.', 409);
  if (!(await LandParcel.exists({ site: site._id }))) await LandSite.deleteOne({ _id: site._id });
  await audit(owner, 'LAND_SITE_REMOVED', 'LandSite', site._id, site.name);
}

/* ── Parcels ────────────────────────────────────────────────────────────── */

const readParcel = (body = {}) => ({
  label: text(body.label, 'Parcel name', { required: true, max: 80 }),
  areaSqm: area(number(body.areaSqm, 'Parcel area', { min: 0.01, max: 1e9 })),
  notes: text(body.notes, 'Notes', { max: 1000 }),
});

/** Claim (or give back) site area in one atomic step, so parcels can never add up to more than the lot. */
async function allocateArea(siteId, delta) {
  const total = { $round: [{ $add: ['$allocatedSqm', delta] }, 2] };
  const filter = { _id: siteId };
  if (delta > 0) Object.assign(filter, { status: 'active', $expr: { $lte: [total, '$areaSqm'] } });
  const site = await LandSite.findOneAndUpdate(filter, [{ $set: { allocatedSqm: total } }], { updatePipeline: true });
  if (site) return;
  const current = await LandSite.findById(siteId).lean();
  if (current?.status !== 'active') throw new LandError('Site not found.', 404);
  const free = area(current.areaSqm - current.allocatedSqm);
  throw new LandError(`Only ${free.toLocaleString('en-US')} sqm of this lot is still free to split.`, 409);
}

export async function createParcel(owner, siteId, body) {
  const site = await findOwned(LandSite, owner, siteId, 'Site', { status: 'active' });
  const data = readParcel(body);
  await allocateArea(site._id, data.areaSqm);
  try {
    const parcel = await LandParcel.create({ owner, site: site._id, ...data });
    await audit(owner, 'LAND_PARCEL_CREATED', 'LandParcel', parcel._id, `${site.name}: ${data.label}`);
    return formatParcel(parcel.toObject());
  } catch (error) {
    await allocateArea(site._id, -data.areaSqm);
    throw error;
  }
}

/** Changing the area does not change existing leases; they keep the area that was agreed. */
export async function updateParcel(owner, id, body) {
  const parcel = await findOwned(LandParcel, owner, id, 'Parcel', { status: 'active' });
  const data = readParcel(body);
  const delta = area(data.areaSqm - parcel.areaSqm);
  if (delta) await allocateArea(parcel.site, delta);
  const updated = await LandParcel.findOneAndUpdate({ _id: parcel._id, status: 'active', areaSqm: parcel.areaSqm }, { $set: data }, { returnDocument: 'after' }).lean();
  if (!updated) {
    if (delta) await allocateArea(parcel.site, -delta);
    throw new LandError('This parcel was just changed. Reload and try again.', 409);
  }
  await audit(owner, 'LAND_PARCEL_UPDATED', 'LandParcel', parcel._id, data.label);
  return formatParcel(updated);
}

export async function removeParcel(owner, id) {
  const parcel = await findOwned(LandParcel, owner, id, 'Parcel', { status: 'active' });
  if (await LandLease.exists({ parcel: parcel._id, occupiedUntil: { $gte: todayAsDate() } })) {
    throw new LandError(`${parcel.label} has a current or upcoming lease. End or cancel it first.`, 409);
  }
  const removed = await LandParcel.findOneAndUpdate(
    { _id: parcel._id, status: 'active', leaseVersion: parcel.leaseVersion, areaSqm: parcel.areaSqm },
    { $set: { status: 'archived', 'listing.published': false, 'listing.photos': [] } },
  );
  if (!removed) throw new LandError('This parcel was just changed. Reload and try again.', 409);
  await allocateArea(parcel.site, -parcel.areaSqm);
  await deleteListingPhotos(parcel.listing.photos.map((photo) => photo.publicId));
  const inUse = await LandLease.exists({ parcel: parcel._id }) || await LandInquiry.exists({ parcel: parcel._id });
  if (!inUse) await LandParcel.deleteOne({ _id: parcel._id });
  await audit(owner, 'LAND_PARCEL_REMOVED', 'LandParcel', parcel._id, parcel.label);
}

/* ── Business tenants ───────────────────────────────────────────────────── */

/** The part a company may change itself. Its legal identity stays with the landowner. */
export function readBusinessContact(body = {}) {
  const contactEmail = text(body.contactEmail, 'Contact email', { max: 254 }).toLowerCase();
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) throw new LandError('Enter a valid contact email.');
  return {
    tradeName: text(body.tradeName, 'Trade name', { max: 200 }),
    industry: text(body.industry, 'Industry', { max: 120 }),
    contactName: text(body.contactName, 'Contact person', { required: true, max: 120 }),
    contactEmail,
    contactPhone: text(body.contactPhone, 'Contact phone', { max: 40 }),
    address: text(body.address, 'Business address', { max: 300 }),
  };
}

function readBusiness(body = {}) {
  const tin = text(body.tin, 'TIN', { max: 30 }).replace(/[\s-]/g, '');
  if (tin && !/^(\d{9}|\d{12}|\d{14})$/.test(tin)) throw new LandError('Enter a TIN with 9 digits, or 12 or 14 with the branch code.');
  return {
    ...readBusinessContact(body),
    legalName: text(body.legalName, 'Registered company name', { required: true, max: 200 }),
    tin,
    registrationNumber: text(body.registrationNumber, 'Registration number', { max: 80 }),
  };
}

const rejectDuplicateTin = (error) => {
  if (error?.code === 11000) throw new LandError('You already have a company with this TIN.', 409);
  throw error;
};

export async function createBusiness(owner, body) {
  const data = readBusiness(body);
  const business = await BusinessTenant.create({ owner, ...data }).catch(rejectDuplicateTin);
  await audit(owner, 'BUSINESS_TENANT_CREATED', 'BusinessTenant', business._id, data.legalName);
  return formatBusiness(business.toObject());
}

export async function updateBusiness(owner, id, body) {
  const business = await findOwned(BusinessTenant, owner, id, 'Company');
  business.set(readBusiness(body));
  await business.save().catch(rejectDuplicateTin);
  await audit(owner, 'BUSINESS_TENANT_UPDATED', 'BusinessTenant', business._id, business.legalName);
  return formatBusiness(business.toObject());
}

/* ── Leases ─────────────────────────────────────────────────────────────── */

/** Without a billing date, bills start today, so an old lease doesn't create years of overdue rent. */
function readTerms(body = {}, billedAreaSqm, currentBillingFrom) {
  const start = date(body.startDate, 'lease start date');
  const billingFrom = body.billingFrom ? date(body.billingFrom, 'billing start date') : currentBillingFrom || (start > propertyToday() ? start : propertyToday());
  const termMonths = number(body.termMonths, 'Lease term', { min: 1, max: 1188, integer: true });
  const rentFreeMonths = number(body.rentFreeMonths, 'Rent-free months', { max: 1188, integer: true, fallback: 0 });
  if (rentFreeMonths >= termMonths) throw new LandError('The rent-free period must be shorter than the lease.');
  const rentBasis = choice(body.rentBasis, 'rent type', ['fixed', 'per_sqm']);
  const end = leaseEndDate(start, termMonths);
  return {
    startDate: calendarDateAsUTCDate(start),
    termMonths,
    endDate: calendarDateAsUTCDate(end),
    occupiedUntil: calendarDateAsUTCDate(end),
    rentBasis,
    rentRate: roundPeso(number(body.rentRate, rentBasis === 'per_sqm' ? 'Rent per sqm' : 'Monthly rent', { min: 0.01, max: 1e9 })),
    billedAreaSqm,
    billingFrequency: choice(body.billingFrequency, 'billing schedule', Object.keys(BILLING_FREQUENCIES), 'monthly'),
    billingFrom: calendarDateAsUTCDate(billingFrom),
    vatPercent: number(body.vatPercent, 'VAT', { max: 30, fallback: 0 }),
    withholdingPercent: number(body.withholdingPercent, 'Withholding tax', { max: 32, fallback: 0 }),
    escalationPercent: number(body.escalationPercent, 'Rent increase', { max: 50, fallback: 0 }),
    escalationEveryMonths: number(body.escalationEveryMonths, 'Months between increases', { min: 1, max: 120, integer: true, fallback: 12 }),
    rentFreeMonths,
    depositAmount: roundPeso(number(body.depositAmount, 'Deposit', { fallback: 0 })),
    renewalYears: number(body.renewalYears, 'Renewal option', { max: 99, integer: true, fallback: 0 }),
    renewalNoticeDays: number(body.renewalNoticeDays, 'Renewal notice', { max: 1825, integer: true, fallback: 180 }),
    permittedUse: text(body.permittedUse, 'Permitted use', { max: 300 }),
    notes: text(body.notes, 'Notes', { max: 2000 }),
  };
}

/**
 * Check the parcel is free, take its booking lock and take down its advert. Bumping leaseVersion only from the value
 * read before the check means a lease saved in between makes this one fail instead of overlapping.
 */
async function reserveParcel(parcel, terms, ignoreLeaseId) {
  const clash = await LandLease.findOne({
    parcel: parcel._id,
    ...(ignoreLeaseId ? { _id: { $ne: ignoreLeaseId } } : {}),
    startDate: { $lte: terms.occupiedUntil },
    occupiedUntil: { $gte: terms.startDate },
  }).sort({ startDate: 1 }).lean();
  if (clash) throw new LandError(`${parcel.label} is already leased from ${asDate(clash.startDate)} to ${asDate(clash.occupiedUntil)}.`, 409);
  const locked = await LandParcel.updateOne({ _id: parcel._id, status: 'active', leaseVersion: parcel.leaseVersion }, {
    $inc: { leaseVersion: 1 },
    ...(terms.occupiedUntil >= todayAsDate() ? { $set: { 'listing.published': false } } : {}),
  });
  if (!locked.modifiedCount) throw new LandError('This parcel was just changed. Reload and try again.', 409);
}

export async function previewLease(owner, body) {
  const parcel = await findOwned(LandParcel, owner, body?.parcelId, 'Parcel', { status: 'active' });
  const terms = leaseTerms(readTerms(body, parcel.areaSqm));
  const { schedule, totalRent } = describeLease(terms, terms.startDate);
  const firstRent = billingPeriods(terms).find((period) => period.rent > 0)?.rent || 0;
  return { endDate: terms.endDate, schedule, totalRent, firstBill: billAmounts(terms, firstRent) };
}

export async function createLease(owner, body) {
  const [parcel, business] = await Promise.all([
    findOwned(LandParcel, owner, body?.parcelId, 'Parcel', { status: 'active' }),
    findOwned(BusinessTenant, owner, body?.businessId, 'Company'),
  ]);
  if (parcel.soldAt) throw new LandError(`${parcel.label} is marked as sold, so it can’t be leased.`, 409);
  const inquiry = body.inquiryId ? await findOwned(LandInquiry, owner, body.inquiryId, 'Inquiry', { lease: null }) : null;
  const terms = readTerms(body, parcel.areaSqm);
  await reserveParcel(parcel, terms);
  const lease = await LandLease.create({ owner, site: parcel.site, parcel: parcel._id, business: business._id, ...terms });
  if (inquiry) await LandInquiry.updateOne({ _id: inquiry._id }, { $set: { stage: 'won', lease: lease._id, business: business._id, lostReason: '' } });
  await audit(owner, 'LAND_LEASE_CREATED', 'LandLease', lease._id, `${business.legalName}: ${parcel.label}`);
  return formatLease(lease.toObject(), propertyToday());
}

/** Correct a lease's terms. The parcel and its agreed area stay the same. */
export async function updateLease(owner, id, body) {
  const lease = await findOwned(LandLease, owner, id, 'Lease');
  if (lease.terminatedOn) throw new LandError('This lease was ended early and can’t be changed.', 409);
  const [parcel, business] = await Promise.all([
    findOwned(LandParcel, owner, String(lease.parcel), 'Parcel', { status: 'active' }),
    findOwned(BusinessTenant, owner, body?.businessId, 'Company'),
  ]);
  const terms = readTerms(body, lease.billedAreaSqm, asDate(lease.billingFrom));
  await assertBillsFit(lease, leaseTerms(terms));
  await reserveParcel(parcel, terms, lease._id);
  const updated = await LandLease.findOneAndUpdate({ _id: lease._id, terminatedOn: null }, { $set: { business: business._id, ...terms } }, { returnDocument: 'after' }).lean();
  if (!updated) throw new LandError('This lease was just changed. Reload and try again.', 409);
  await audit(owner, 'LAND_LEASE_UPDATED', 'LandLease', lease._id, `${business.legalName}: ${parcel.label}`);
  return formatLease(updated, propertyToday());
}

function readEarlyEnd(lease, body) {
  if (lease.terminatedOn) throw new LandError('This lease was already ended early.', 409);
  const start = asDate(lease.startDate);
  const end = asDate(lease.endDate);
  if (start > propertyToday()) throw new LandError('This lease hasn’t started. Cancel it instead.', 409);
  const lastDay = date(body?.lastDay, 'last day');
  if (lastDay < start || lastDay >= end) throw new LandError(`The last day must be from ${start} up to the day before ${end}.`);
  return { lastDay, refundPercent: number(body.refundPercent, 'Refund', { max: 100, fallback: 0 }) };
}

export async function previewTermination(owner, id, body) {
  const lease = await findOwned(LandLease, owner, id, 'Lease');
  const { lastDay, refundPercent } = readEarlyEnd(lease, body);
  await syncBills(owner);
  return previewEarlyEnd(lease, lastDay, refundPercent);
}

/** End a lease early. The owner decides what share of the unused rent, if any, is given back. */
export async function terminateLease(owner, id, body = {}) {
  const lease = await findOwned(LandLease, owner, id, 'Lease');
  const { lastDay, refundPercent } = readEarlyEnd(lease, body);
  const reason = text(body.reason, 'Reason', { required: true, max: 500 });
  const lastDate = calendarDateAsUTCDate(lastDay);
  const updated = await LandLease.findOneAndUpdate(
    { _id: lease._id, terminatedOn: null, startDate: lease.startDate, endDate: lease.endDate },
    { $set: { terminatedOn: lastDate, occupiedUntil: lastDate, terminationReason: reason, refundPercent } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('This lease was just changed. Reload and try again.', 409);
  await syncBills(owner); // cancels or credits the bills after the last day
  await audit(owner, 'LAND_LEASE_TERMINATED', 'LandLease', lease._id, `${refundPercent}% refund. ${reason}`);
  await notifyCompany(lease.business, { type: 'lease', refModel: 'LandLease', refId: lease._id, title: 'Your land lease ends early', body: `The last day is ${lastDay}. Open the lease for details.` });
  return formatLease(updated, propertyToday());
}

export async function returnDeposit(owner, id, body = {}) {
  const lease = await findOwned(LandLease, owner, id, 'Lease');
  if (!lease.depositAmount) throw new LandError('This lease has no deposit.', 409);
  if (propertyToday() <= asDate(lease.occupiedUntil)) throw new LandError('The deposit can be settled after the lease ends.', 409);
  const amount = roundPeso(number(body.amount, 'Amount returned', { max: lease.depositAmount }));
  const returnedOn = date(body.returnedOn, 'return date');
  if (returnedOn > propertyToday()) throw new LandError('The return date can’t be in the future.');
  const depositReturn = {
    amount,
    returnedOn: calendarDateAsUTCDate(returnedOn),
    method: choice(body.method, 'payment method', PAYMENT_METHODS, 'bank_transfer'),
    reference: text(body.reference, 'Reference', { max: 120 }),
    note: text(body.note, 'Reason for what you kept', { required: amount < lease.depositAmount, max: 500 }),
  };
  const updated = await LandLease.findOneAndUpdate({ _id: lease._id, depositReturn: null }, { $set: { depositReturn } }, { returnDocument: 'after' }).lean();
  if (!updated) throw new LandError('The deposit was already settled.', 409);
  await audit(owner, 'LAND_DEPOSIT_RETURNED', 'LandLease', lease._id, `${amount} of ${lease.depositAmount}. ${depositReturn.note}`);
  return formatLease(updated, propertyToday());
}

export async function undoDepositReturn(owner, id) {
  const lease = await findOwned(LandLease, owner, id, 'Lease');
  if (!lease.depositReturn) throw new LandError('The deposit was not settled yet.', 409);
  lease.depositReturn = null;
  await lease.save();
  await audit(owner, 'LAND_DEPOSIT_RETURN_UNDONE', 'LandLease', lease._id);
  return formatLease(lease.toObject(), propertyToday());
}

export async function cancelLease(owner, id) {
  const lease = await findOwned(LandLease, owner, id, 'Lease');
  await assertNoPaidBills(lease._id);
  const removed = await LandLease.deleteOne({ _id: lease._id, startDate: { $gt: todayAsDate() } });
  if (!removed.deletedCount) throw new LandError('Only a lease that hasn’t started can be cancelled. End this one early instead.', 409);
  await Promise.all([LandBill.deleteMany({ lease: lease._id }), LandPermit.deleteMany({ lease: lease._id }), LandInquiry.updateMany({ lease: lease._id }, { $set: { lease: null, stage: 'offer' } }),
    LandDocument.updateMany({ lease: lease._id }, { $set: { lease: null, shared: false } })]); // kept with the site
  await audit(owner, 'LAND_LEASE_CANCELLED', 'LandLease', lease._id);
}
