import { deletePrivateAsset } from '../../../shared/config/cloudinary.js';
import User from '../../../shared/models/user.model.js';
import { BusinessTenant, DOCUMENT_KINDS, LandDocument, LandLease, LandSite } from '../../../shared/models/land.model.js';
import { createNotification } from '../../../shared/services/notification.service.js';
import { storeSignatureImage } from '../../../shared/services/signedPdf.service.js';
import { notifyCompany } from './landCompanies.service.js';
import { readFile, sendFile, storeFile } from './landFiles.js';
import { LandError, choice, text } from './landInput.js';
import { audit, findOwned } from './landShared.js';
import { buildSignedPdf, openPdf } from './landSignedPdf.js';

const isSigned = (doc) => doc.signatures.length === 2;

export const formatDocument = (doc) => ({
  id: String(doc._id),
  siteId: String(doc.site),
  leaseId: doc.lease ? String(doc.lease) : null,
  kind: doc.kind,
  name: doc.name,
  isPdf: doc.file.format === 'pdf',
  size: doc.file.size,
  shared: doc.shared,
  signing: !doc.signingRequestedAt ? 'none' : isSigned(doc) ? 'signed' : 'waiting',
  signatures: doc.signatures.map(({ party, name, title, signedAt }) => ({ party, name, title, signedAt })),
  createdAt: doc.createdAt,
});

export const listDocuments = async (filter) => (await LandDocument.find(filter).sort({ createdAt: -1 }).lean()).map(formatDocument);

const readDetails = (body) => ({
  name: text(body.name, 'Document name', { required: true, max: 200 }),
  kind: choice(body.kind, 'document type', DOCUMENT_KINDS, 'other'),
});

/** Kept with a lease, or with the site when no lease is given (for example a title). */
export async function uploadDocument(owner, body = {}, file) {
  const lease = body.leaseId ? await findOwned(LandLease, owner, body.leaseId, 'Lease') : null;
  const site = lease ? lease.site : (await findOwned(LandSite, owner, body.siteId, 'Site', { status: 'active' }))._id;
  const details = readDetails(body);
  if (!file) throw new LandError('Choose a file.');
  const stored = await storeFile(file, 'jptl_land_documents', 'document');
  const doc = await LandDocument.create({ owner, site, lease: lease?._id || null, ...details, shared: Boolean(lease) && body.shared === 'true', file: stored });
  await audit(owner, 'LAND_DOCUMENT_ADDED', 'LandDocument', doc._id, doc.name);
  if (doc.shared) await tellCompany(doc, 'New document', `${doc.name} was added to your land lease.`);
  return formatDocument(doc.toObject());
}

async function tellCompany(doc, title, body) {
  const lease = await LandLease.findById(doc.lease).select('business').lean();
  if (lease) await notifyCompany(lease.business, { type: 'lease', refModel: 'LandDocument', refId: doc._id, title, body });
}

export async function updateDocument(owner, id, body = {}) {
  const doc = await findOwned(LandDocument, owner, id, 'Document');
  const shared = Boolean(doc.lease) && body.shared === true;
  const updated = await LandDocument.findOneAndUpdate(
    { _id: doc._id, ...(shared ? {} : { signingRequestedAt: null }) },
    { $set: { ...readDetails(body), shared } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new LandError('The company needs to see this document because it’s up for signing.', 409);
  await audit(owner, 'LAND_DOCUMENT_UPDATED', 'LandDocument', doc._id, updated.name);
  if (shared && !doc.shared) await tellCompany(updated, 'New document', `${updated.name} was added to your land lease.`);
  return formatDocument(updated);
}

export async function removeDocument(owner, id) {
  const doc = await findOwned(LandDocument, owner, id, 'Document');
  const removed = await LandDocument.findOneAndDelete({ _id: doc._id, 'signatures.1': { $exists: false } }).lean();
  if (!removed) throw new LandError('A document signed by both sides can’t be deleted.', 409);
  await Promise.all([deletePrivateAsset(removed.file.publicId, removed.file.resourceType), ...removed.signatures.map((s) => deletePrivateAsset(s.imagePublicId))]);
  await audit(owner, 'LAND_DOCUMENT_REMOVED', 'LandDocument', doc._id, doc.name);
}

export async function requestSigning(owner, id) {
  const doc = await findOwned(LandDocument, owner, id, 'Document');
  if (!doc.lease) throw new LandError('Only a document that belongs to a lease can be signed.', 409);
  if (doc.file.format !== 'pdf') throw new LandError('Only PDF files can be signed.');
  await openPdf(await readFile(doc.file)); // find out now, not after both have signed
  const updated = await LandDocument.findOneAndUpdate({ _id: doc._id, signingRequestedAt: null }, { $set: { signingRequestedAt: new Date(), shared: true } }, { returnDocument: 'after' }).lean();
  if (!updated) throw new LandError('This document is already up for signing.', 409);
  await audit(owner, 'LAND_SIGNING_REQUESTED', 'LandDocument', doc._id, doc.name);
  await tellCompany(doc, 'Document to sign', `Please read and sign ${doc.name}.`);
  return formatDocument(updated);
}

/** Stops the signing and drops a signature already given. Not possible once both have signed. */
export async function withdrawSigning(owner, id) {
  const doc = await findOwned(LandDocument, owner, id, 'Document');
  const before = await LandDocument.findOneAndUpdate(
    { _id: doc._id, signingRequestedAt: { $ne: null }, 'signatures.1': { $exists: false } },
    { $set: { signingRequestedAt: null, signatures: [] } },
  ).lean();
  if (!before) throw new LandError('This document isn’t waiting for signatures.', 409);
  await Promise.all(before.signatures.map((signature) => deletePrivateAsset(signature.imagePublicId)));
  await audit(owner, 'LAND_SIGNING_WITHDRAWN', 'LandDocument', doc._id, doc.name);
  await tellCompany(doc, 'Signing cancelled', `${doc.name} no longer needs your signature.`);
  return formatDocument({ ...before, signingRequestedAt: null, signatures: [] });
}

/** Sign for one side. `doc` was already checked to belong to this user's land or company. */
async function sign(doc, party, userId, body = {}, ip = '') {
  const name = text(body.name, 'Full name', { required: true, max: 120 });
  const title = text(body.title, 'Position', { required: true, max: 120 });
  if (body.agree !== true) throw new LandError('Confirm that you read the document and agree to sign it electronically.');
  const open = { _id: doc._id, signingRequestedAt: { $ne: null }, 'signatures.party': { $ne: party } };
  if (!await LandDocument.exists(open)) throw new LandError('This document isn’t waiting for your signature.', 409);
  const imagePublicId = await storeSignatureImage(body.signatureImage, `land-${doc._id}-${party}`).catch((error) => {
    if (error.statusCode) throw error;
    console.error('Land signature upload failed:', error.message);
    throw new LandError('Your signature could not be saved. Please try again later.', 502);
  });
  const { email } = await User.findById(userId).select('email').lean();
  const updated = await LandDocument.findOneAndUpdate(open, { $push: { signatures: { party, user: userId, name, title, email, ip, imagePublicId, signedAt: new Date() } } }, { returnDocument: 'after' }).lean();
  if (!updated) {
    await deletePrivateAsset(imagePublicId);
    throw new LandError('This document isn’t waiting for your signature.', 409);
  }
  return updated;
}

export async function signAsOwner(owner, id, body, ip) {
  const doc = await findOwned(LandDocument, owner, id, 'Document');
  const updated = await sign(doc, 'owner', owner, body, ip);
  await audit(owner, 'LAND_DOCUMENT_SIGNED', 'LandDocument', doc._id, doc.name);
  await tellCompany(doc, isSigned(updated) ? 'Document signed by both' : 'The landowner signed', isSigned(updated) ? `The signed copy of ${doc.name} is ready.` : `${doc.name} still needs your signature.`);
  return formatDocument(updated);
}

export async function signAsCompany(userId, doc, body, ip) {
  const updated = await sign(doc, 'company', userId, body, ip);
  const lease = await LandLease.findById(doc.lease).select('business').lean();
  const business = await BusinessTenant.findById(lease.business).select('legalName tradeName').lean();
  await createNotification({
    userId: doc.owner, type: 'lease', refModel: 'LandDocument', refId: doc._id,
    title: isSigned(updated) ? 'Document signed by both' : 'The company signed',
    body: `${business.tradeName || business.legalName} signed ${doc.name}.${isSigned(updated) ? '' : ' It still needs your signature.'}`,
  });
  return formatDocument(updated);
}

export async function sendDocument(res, doc, signedCopy) {
  const bytes = await readFile(doc.file);
  if (!signedCopy) return sendFile(res, bytes, doc.file.format, `${doc.name}.${doc.file.format}`);
  if (!isSigned(doc)) throw new LandError('This document isn’t signed by both sides yet.', 409);
  return sendFile(res, await buildSignedPdf(bytes, doc), 'pdf', `${doc.name} (signed).pdf`);
}
