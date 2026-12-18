import AuditLog from '../../shared/models/auditLog.model.js';
import PaymentOption from '../../shared/models/paymentOption.model.js';
import User from '../../shared/models/user.model.js';
import { BusinessAccess, BusinessTenant, LandBill, LandDocument, LandLease, LandParcel, LandPaymentProof, LandPermit, LandSite } from '../../shared/models/land.model.js';
import { createNotification } from '../../shared/services/notification.service.js';
import { propertyToday } from '../../shared/utils/propertyDatePolicy.js';
import { listOwnLeases } from './companyLeases.service.js';
import { formatBill, syncBills } from '../landlord/land/landBilling.service.js';
import { listDocuments, sendDocument, signAsCompany } from '../landlord/land/landDocuments.service.js';
import { LandError, requireId } from '../landlord/land/landInput.js';
import { formatPermit } from '../landlord/land/landPermits.service.js';
import { listProofs, sendReceipt, submitProof } from '../landlord/land/landProofs.service.js';
import { roundPeso } from '../landlord/land/landRent.js';
import { formatLease, readBusinessContact } from '../landlord/land/land.service.js';

const id = String;
const omit = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
const businessesOf = (userId) => BusinessAccess.distinct('business', { user: userId });

const formatOwnBusiness = (b) => ({
  id: id(b._id), lessorId: id(b.owner), legalName: b.legalName, tradeName: b.tradeName, industry: b.industry, tin: b.tin, registrationNumber: b.registrationNumber,
  contactName: b.contactName, contactEmail: b.contactEmail, contactPhone: b.contactPhone, address: b.address,
});

/** Everything a company login sees: only its own companies' leases, without the owner's private notes. */
export async function getPortal(userId, today = propertyToday()) {
  const businessIds = await businessesOf(userId);
  const owners = await BusinessTenant.distinct('owner', { _id: { $in: businessIds } });
  for (const owner of owners) await syncBills(owner, today);
  const [businesses, leaseDocs, lessors, options, ownLeases] = await Promise.all([
    BusinessTenant.find({ _id: { $in: businessIds } }).lean(),
    LandLease.find({ business: { $in: businessIds } }).sort({ startDate: -1 }).lean(),
    User.find({ _id: { $in: owners } }).select('firstName lastName company email phone').lean(),
    PaymentOption.find({ landlord: { $in: owners }, property: null, isActive: true }).lean(),
    listOwnLeases(userId, today),
  ]);
  const leaseIds = leaseDocs.map((lease) => lease._id);
  const [sites, parcels, billDocs, permits, proofs, documents] = await Promise.all([
    LandSite.find({ _id: { $in: leaseDocs.map((l) => l.site) } }).select('name address city province').lean(),
    LandParcel.find({ _id: { $in: leaseDocs.map((l) => l.parcel) } }).select('label').lean(),
    LandBill.find({ lease: { $in: leaseIds }, cancelled: false }).sort({ periodStart: -1 }).lean(),
    LandPermit.find({ lease: { $in: leaseIds } }).sort({ expiresOn: 1 }).lean(),
    listProofs({ business: { $in: businessIds } }),
    listDocuments({ lease: { $in: leaseIds }, shared: true }),
  ]);
  const find = (docs, key) => docs.find((doc) => id(doc._id) === id(key));
  const bills = billDocs.map((bill) => omit(formatBill(bill, today), 'cancelReason'));
  const sum = (list) => roundPeso(list.reduce((total, bill) => total + bill.balance, 0));
  return {
    today,
    summary: { toPay: sum(bills), overdue: sum(bills.filter((bill) => bill.status === 'overdue')) },
    businesses: businesses.map(formatOwnBusiness),
    lessors: lessors.map((u) => ({
      id: id(u._id), name: u.company || `${u.firstName} ${u.lastName}`, email: u.email, phone: u.phone,
      paymentOptions: options.filter((o) => id(o.landlord) === id(u._id)).map((o) => ({
        id: id(o._id), type: o.optionType, name: o.displayName, provider: o.providerName, accountHolder: o.accountHolder, accountNumber: o.accountNumber, branch: o.branch, qrImageUrl: o.qrImageUrl, instructions: o.instructions,
      })),
    })),
    leases: leaseDocs.map((doc) => {
      const site = find(sites, doc.site);
      const business = find(businesses, doc.business);
      return {
        ...omit(formatLease(doc, today), 'notes', 'terminationReason', 'refundPercent'),
        lessorId: id(doc.owner),
        siteName: site?.name || '',
        siteAddress: [site?.address, site?.city, site?.province].filter(Boolean).join(', '),
        parcelLabel: find(parcels, doc.parcel)?.label || '',
        businessName: business.tradeName || business.legalName,
      };
    }),
    bills,
    permits: permits.map((permit) => omit(formatPermit(permit, today), 'notes')),
    proofs,
    documents,
    ownLeases,
  };
}

export async function submitBillProof(userId, billId, body, file) {
  const bill = await LandBill.findOne({ _id: requireId(billId, 'Bill'), cancelled: false }).lean();
  const allowed = bill && await LandLease.exists({ _id: bill.lease, business: { $in: await businessesOf(userId) } });
  if (!allowed) throw new LandError('Bill not found.', 404);
  return submitProof(userId, bill, body, file);
}

export async function sendOwnReceipt(userId, proofId, res) {
  const proof = await LandPaymentProof.findOne({ _id: requireId(proofId, 'Receipt'), business: { $in: await businessesOf(userId) } }).lean();
  await sendReceipt(res, proof);
}

async function findOwnDocument(userId, documentId) {
  const doc = await LandDocument.findOne({ _id: requireId(documentId, 'Document'), shared: true, lease: { $ne: null } }).lean();
  const allowed = doc && await LandLease.exists({ _id: doc.lease, business: { $in: await businessesOf(userId) } });
  if (!allowed) throw new LandError('Document not found.', 404);
  return doc;
}

export const sendOwnDocument = async (userId, documentId, res, signedCopy) => sendDocument(res, await findOwnDocument(userId, documentId), signedCopy);

export const signOwnDocument = async (userId, documentId, body, ip) => signAsCompany(userId, await findOwnDocument(userId, documentId), body, ip);

/** The company keeps its own contact details current. The landowner is told what changed. */
export async function updateOwnBusiness(userId, businessId, body, ip = '') {
  const allowed = (await businessesOf(userId)).some((own) => id(own) === requireId(businessId, 'Company'));
  if (!allowed) throw new LandError('Company not found.', 404);
  const changes = readBusinessContact(body);
  const before = await BusinessTenant.findOneAndUpdate({ _id: businessId }, { $set: changes }).lean();
  if (!before) throw new LandError('Company not found.', 404);
  const labels = { tradeName: 'trade name', industry: 'industry', contactName: 'contact person', contactEmail: 'contact email', contactPhone: 'contact phone', address: 'address' };
  const changed = Object.keys(labels).filter((key) => (before[key] || '') !== changes[key]).map((key) => labels[key]);
  if (changed.length) {
    await AuditLog.create({ actor: userId, actorRole: 'business', action: 'BUSINESS_TENANT_UPDATED', entityKind: 'BusinessTenant', entityId: before._id, reason: `Changed ${changed.join(', ')}`, ipAddress: ip });
    await createNotification({ userId: before.owner, type: 'lease', title: 'Company details updated', body: `${before.tradeName || before.legalName} changed its ${changed.join(', ')}.` });
  }
  return formatOwnBusiness({ ...before, ...changes });
}
