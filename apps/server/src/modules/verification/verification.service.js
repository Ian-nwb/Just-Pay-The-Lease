import mongoose from 'mongoose';
import { deletePrivateAsset, fetchCloudinaryFile, uploadPaymentAssetToCloudinary } from '../../shared/config/cloudinary.js';
import AuditLog from '../../shared/models/auditLog.model.js';
import IdentityVerification, { ID_TYPES } from '../../shared/models/identityVerification.model.js';
import User, { rolesOf } from '../../shared/models/user.model.js';
import { requireAuth } from '../../shared/middleware/auth.middleware.js';
import { createNotification, createNotificationForMany } from '../../shared/services/notification.service.js';

export class VerificationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const FOLDER = 'jptl_identity';
const HOST_ROLES = ['landlord', 'business'];
const FILE_KINDS = ['idFront', 'idBack', 'selfie'];

function requireId(value) {
  if (typeof value === 'string' && mongoose.isObjectIdOrHexString(value)) return value;
  throw new VerificationError('ID check not found.', 404);
}

/**
 * Hosts need an approved ID check before anything they list goes public. HOST_ID_VERIFICATION=off
 * turns the check off (it is off by default in automated tests, which create hosts directly).
 */
export function verificationRequired() {
  const setting = String(process.env.HOST_ID_VERIFICATION || '').toLowerCase();
  if (setting === 'off') return false;
  if (setting === 'required') return true;
  return process.env.NODE_ENV !== 'test';
}

function blockedMessage(identity = {}) {
  if (identity.status === 'pending') return 'Your ID check is still being reviewed. You can publish as soon as JPTL approves it.';
  if (identity.status === 'rejected') {
    return `Your ID check wasn’t approved${identity.rejectReason ? `: ${identity.rejectReason}` : '.'} Send it again in your account settings, under Identity verification.`;
  }
  return 'Verify your identity before you publish: add a photo of a government ID and a selfie in your account settings, under Identity verification.';
}

/** Why hosting is locked, in words for the host (the lock screen shows the form itself). */
function hostingLockMessage(identity = {}) {
  if (identity.status === 'pending') return 'Your ID check is still being reviewed. Hosting opens as soon as JPTL approves it.';
  if (identity.status === 'rejected') return `Your ID check wasn’t approved${identity.rejectReason ? `: ${identity.rejectReason}` : '.'} Send new photos to start hosting.`;
  return 'Verify your identity before you start hosting: send a photo of a government ID and a selfie.';
}

/** Throws 403 unless the host (the account that owns the listing) has an approved ID check. */
export async function assertVerifiedHost(hostId) {
  if (!verificationRequired()) return;
  const host = hostId ? await User.findById(hostId).select('identity').lean() : null;
  if (host?.identity?.status === 'approved') return;
  throw new VerificationError(blockedMessage(host?.identity), 403);
}

/**
 * Express middleware for /api/landlord: while the ID check isn't approved, a signed-in landlord
 * can't use hosting at all (property managers and other roles pass; their routes check roles).
 */
export function requireVerifiedLandlord(req, res, next) {
  if (!verificationRequired()) return next();
  return requireAuth(req, res, async (error) => {
    if (error) return next(error);
    if (req.user?.role !== 'landlord') return next();
    try {
      const host = await User.findById(req.user._id || req.user.id).select('identity').lean();
      if (host?.identity?.status === 'approved') return next();
      return res.status(403).json({ success: false, code: 'IDENTITY_REQUIRED', message: hostingLockMessage(host?.identity) });
    } catch (err) {
      return next(err);
    }
  });
}

const formatSubmission = (doc) => doc && ({
  id: String(doc._id),
  idType: doc.idType,
  idTypeLabel: ID_TYPES[doc.idType] || doc.idType,
  legalName: doc.legalName,
  hasIdBack: Boolean(doc.idBack),
  status: doc.status,
  rejectReason: doc.rejectReason || '',
  submittedAt: doc.createdAt,
  reviewedAt: doc.reviewedAt,
});

/** The signed-in person's status, for the Settings card. */
export async function getMine(userId) {
  const user = await User.findById(userId).select('identity role roles').lean();
  if (!user) throw new VerificationError('Account not found.', 404);
  const latest = await IdentityVerification.findOne({ user: userId }).sort({ createdAt: -1 }).lean();
  return {
    status: user.identity?.status || 'none',
    verifiedAt: user.identity?.verifiedAt || null,
    rejectReason: user.identity?.rejectReason || '',
    required: verificationRequired(),
    canSubmit: rolesOf(user).some((role) => HOST_ROLES.includes(role)),
    latest: formatSubmission(latest),
    idTypes: Object.entries(ID_TYPES).map(([value, label]) => ({ value, label })),
  };
}

/** PNG, JPG or WebP, checked by the first bytes rather than the file name. */
function isPhoto(file) {
  const b = file?.buffer;
  if (!b) return false;
  const png = b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
  return png || jpeg || webp;
}

async function storePrivate(file, label) {
  try {
    const stored = await uploadPaymentAssetToCloudinary(file.buffer, file.originalname || `${label}.jpg`, { privateAsset: true, folder: FOLDER });
    return { url: stored.secure_url, publicId: stored.public_id, resourceType: stored.resource_type || 'image' };
  } catch (error) {
    console.error('Identity photo not stored:', error.message);
    throw new VerificationError('The photos could not be saved right now. Please try again in a few minutes.', 502);
  }
}

const removeFiles = (doc) => Promise.all(FILE_KINDS.map((kind) => doc?.[kind] && deletePrivateAsset(doc[kind].publicId, doc[kind].resourceType)));

/** Send an ID photo (front, optional back) and a selfie holding that ID, for a superadmin to review. */
export async function submit(userId, body = {}, files = {}) {
  const user = await User.findById(userId).select('identity role roles firstName lastName').lean();
  if (!user) throw new VerificationError('Account not found.', 404);
  if (!rolesOf(user).some((role) => HOST_ROLES.includes(role))) throw new VerificationError('Only hosts need to verify their identity.', 403);
  if (user.identity?.status === 'approved') throw new VerificationError('Your identity is already verified.', 409);
  if (user.identity?.status === 'pending') throw new VerificationError('Your ID check is already being reviewed.', 409);

  const idType = String(body.idType || '');
  if (!ID_TYPES[idType]) throw new VerificationError('Choose the type of ID.');
  const legalName = String(body.legalName || '').trim().replace(/\s+/g, ' ');
  if (legalName.length < 3 || legalName.length > 160) throw new VerificationError('Enter your full name exactly as it appears on the ID.');
  if (body.consent !== 'true' && body.consent !== true) throw new VerificationError('Agree to let JPTL check your ID before sending it.');

  const picked = { idFront: files.idFront?.[0], idBack: files.idBack?.[0], selfie: files.selfie?.[0] };
  if (!picked.idFront) throw new VerificationError('Add a photo of the front of your ID.');
  if (!picked.selfie) throw new VerificationError('Add a selfie holding your ID.');
  for (const [kind, file] of Object.entries(picked)) {
    if (file && !isPhoto(file)) throw new VerificationError(`The ${kind === 'selfie' ? 'selfie' : 'ID photo'} must be a JPG, PNG or WebP picture.`);
  }

  const stored = {};
  try {
    for (const kind of FILE_KINDS) if (picked[kind]) stored[kind] = await storePrivate(picked[kind], kind);
    const doc = await IdentityVerification.create({ user: userId, idType, legalName, ...stored });
    await User.updateOne({ _id: userId }, { $set: { 'identity.status': 'pending', 'identity.rejectReason': '' } });
    await AuditLog.create({ actor: userId, actorRole: user.role, action: 'IDENTITY_SUBMITTED', entityKind: 'IdentityVerification', entityId: doc._id, reason: ID_TYPES[idType] }).catch(() => {});
    const superadmins = await User.find({ role: 'superadmin', status: 'active' }).select('_id').lean();
    if (superadmins.length) {
      await createNotificationForMany(superadmins.map((s) => s._id), {
        title: 'ID check to review',
        body: `${[user.firstName, user.lastName].filter(Boolean).join(' ')} sent an ID and selfie for host verification.`,
      }).catch(() => {});
    }
    return getMine(userId);
  } catch (error) {
    await removeFiles(stored);
    if (error?.code === 11000) throw new VerificationError('Your ID check is already being reviewed.', 409);
    throw error;
  }
}

// ─── Superadmin review ───

const STATUSES = ['pending', 'approved', 'rejected'];

/** Submissions by status, oldest first for the queue. No file links: those go through getFile. */
export async function list(status = 'pending') {
  const picked = STATUSES.includes(status) ? status : 'pending';
  const docs = await IdentityVerification.find({ status: picked })
    .sort(picked === 'pending' ? { createdAt: 1 } : { reviewedAt: -1 })
    .limit(200)
    .populate('user', 'firstName lastName email phone role roles company createdAt')
    .populate('reviewedBy', 'firstName lastName')
    .lean();
  return docs.map((doc) => ({
    ...formatSubmission(doc),
    user: doc.user ? {
      id: String(doc.user._id),
      name: [doc.user.firstName, doc.user.lastName].filter(Boolean).join(' '),
      email: doc.user.email,
      phone: doc.user.phone || '',
      company: doc.user.company || '',
      roles: rolesOf(doc.user),
      memberSince: doc.user.createdAt,
    } : null,
    reviewedBy: doc.reviewedBy ? [doc.reviewedBy.firstName, doc.reviewedBy.lastName].filter(Boolean).join(' ') : '',
  }));
}

/** Streams one private photo to a superadmin. */
export async function getFile(submissionId, kind) {
  if (!FILE_KINDS.includes(kind)) throw new VerificationError('File not found.', 404);
  const doc = await IdentityVerification.findById(requireId(submissionId)).select(kind).lean();
  const file = doc?.[kind];
  if (!file) throw new VerificationError('File not found.', 404);
  const fetched = await fetchCloudinaryFile(file.url);
  if (!fetched) throw new VerificationError('The photo could not be loaded.', 502);
  return fetched;
}

/** Approve or reject. Rejecting deletes the photos and tells the host why. */
export async function review(actorId, submissionId, body = {}, ip = '') {
  const approve = body.decision === 'approve';
  if (!approve && body.decision !== 'reject') throw new VerificationError('Choose approve or reject.');
  const reason = String(body.reason || '').trim();
  if (!approve && !reason) throw new VerificationError('Say why, so the host knows what to fix.');
  if (reason.length > 250) throw new VerificationError('Keep the reason to 250 characters or fewer.');

  const doc = await IdentityVerification.findOneAndUpdate(
    { _id: requireId(submissionId), status: 'pending' },
    { $set: { status: approve ? 'approved' : 'rejected', rejectReason: approve ? '' : reason, reviewedBy: actorId, reviewedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!doc) throw new VerificationError('This ID check was already reviewed, or no longer exists.', 409);

  await User.updateOne({ _id: doc.user }, {
    $set: approve
      ? { 'identity.status': 'approved', 'identity.verifiedAt': new Date(), 'identity.rejectReason': '' }
      : { 'identity.status': 'rejected', 'identity.verifiedAt': null, 'identity.rejectReason': reason },
  });
  if (!approve) {
    await removeFiles(doc);
    await IdentityVerification.updateOne({ _id: doc._id }, { $unset: { idFront: 1, idBack: 1, selfie: 1 } });
  }
  await AuditLog.create({
    actor: actorId, actorRole: 'superadmin', action: approve ? 'IDENTITY_APPROVED' : 'IDENTITY_REJECTED',
    entityKind: 'IdentityVerification', entityId: doc._id, reason: (reason || doc.legalName).slice(0, 250), ipAddress: ip,
  }).catch(() => {});
  await createNotification({
    userId: doc.user,
    title: approve ? 'You’re verified' : 'ID check not approved',
    body: approve
      ? 'JPTL checked your ID. You can now publish listings, and they show a Verified host badge.'
      : `JPTL couldn’t approve your ID check: ${reason} You can send new photos in Settings.`,
  }).catch(() => {});
  return { id: String(doc._id), status: doc.status };
}

/** Deletes every ID check and its photos, when the account itself is deleted. */
export async function removeAllFor(userId) {
  const docs = await IdentityVerification.find({ user: userId }).lean();
  await Promise.all(docs.map(removeFiles));
  await IdentityVerification.deleteMany({ user: userId });
}

/**
 * Express middleware for the Market's host tools (my stays, guests, parking, posts, auto-reply):
 * the account that owns the listings must have an approved ID check. Runs after requireAuth.
 */
export function requireVerifiedHostFor(hostIdOf) {
  return async (req, res, next) => {
    if (!verificationRequired()) return next();
    try {
      const hostId = hostIdOf(req.user);
      const host = hostId ? await User.findById(hostId).select('identity').lean() : null;
      if (host?.identity?.status === 'approved') return next();
      return res.status(403).json({
        success: false,
        code: 'IDENTITY_REQUIRED',
        message: hostingLockMessage(host?.identity),
      });
    } catch (error) {
      return next(error);
    }
  };
}
