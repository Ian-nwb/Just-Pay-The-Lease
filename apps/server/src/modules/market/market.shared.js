import User from '../../shared/models/user.model.js';
import { uploadMarketImageToCloudinary } from '../../shared/config/cloudinary.js';

// Hosts publish feed posts and Quick Stays, approve bookings and may send photos in chat:
// landlords (condo units) and companies (e.g. hotels). Property managers act for their
// landlord (see marketHostId); technicians only browse.
export const HOST_ROLES = ['landlord', 'business'];
// Signed-in accounts that can bookmark, vote and send inquiries.
export const MEMBER_ROLES = ['tenant', ...HOST_ROLES];
// Only tenant accounts can request to book a Quick Stay.
// Who can book a Quick Stay: renters, and landlords travelling themselves (never their own stays).
export const BOOKER_ROLES = ['tenant', 'landlord'];

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export class MarketError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

const OBJECT_ID = /^[a-f\d]{24}$/i;

export const idOf = (user) => String(user?.id || user?._id || '');
export const isMember = (user) => MEMBER_ROLES.includes(user?.role);

/**
 * The host account a caller acts for on the Market: hosts act for themselves, and a property
 * manager acts for the landlord they work for (listings, bookings, inbox, auto-reply).
 * Technicians and everyone else get null (browse only).
 */
export function marketHostId(user) {
  if (HOST_ROLES.includes(user?.role)) return idOf(user);
  if (user?.role === 'staff' && (user.staffType || 'property_manager') === 'property_manager' && user.landlord) return String(user.landlord);
  return null;
}
export const isHost = (user) => Boolean(marketHostId(user));
/** Can open the inquiry inbox: members (their own threads) or hosts and their property managers. */
export const canUseChat = (user) => isMember(user) || isHost(user);

export function assertId(value, label = 'ID') {
  const id = String(value ?? '');
  if (!OBJECT_ID.test(id)) throw new MarketError(`Invalid ${label}.`, 400);
  return id;
}

/** Trimmed text with a length cap; `label` names the field in the error. */
export function cleanText(value, max, label) {
  const text = value == null ? '' : String(value).trim();
  if (text.length > max) throw new MarketError(`${label} must be ${max} characters or fewer.`, 400);
  return text;
}

export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function displayName(user) {
  if (!user) return 'JPTL member';
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || 'JPTL member';
}

/** What other Market members may see about an account. Never includes email or phone. */
export function publicProfile(user) {
  if (!user) return { _id: null, name: 'Former member', avatarUrl: '', company: '', memberSince: null, verified: false };
  return {
    _id: user._id,
    name: displayName(user),
    avatarUrl: user.avatarUrl || '',
    company: HOST_ROLES.includes(user.role) ? user.company || '' : '',
    memberSince: user.createdAt || null,
    // Passed the ID + selfie check (shown as a "Verified host" badge).
    verified: user.identity?.status === 'approved',
  };
}

export const PUBLIC_PROFILE_FIELDS = 'firstName lastName avatarUrl company role status createdAt identity.status';

/** Active accounts by id, for attaching author/host/counterpart profiles to listings. */
export async function loadProfiles(ids) {
  const unique = [...new Set(ids.filter(Boolean).map(String))];
  if (!unique.length) return new Map();
  const users = await User.find({ _id: { $in: unique } }).select(PUBLIC_PROFILE_FIELDS).lean();
  return new Map(users.map((user) => [String(user._id), user]));
}

/** Parses a JSON array sent as a multipart text field (e.g. keepMedia). */
export function parseJsonArray(value, label) {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value.map(String);
  try {
    const parsed = JSON.parse(String(value));
    if (!Array.isArray(parsed)) throw new Error('not an array');
    return parsed.map(String);
  } catch {
    throw new MarketError(`${label} must be a list.`, 400);
  }
}

/** The real image type from the file's first bytes; the browser-reported MIME type is not trusted. */
export function detectImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  const head = buffer.toString('ascii', 0, 6);
  if (head === 'GIF87a' || head === 'GIF89a') return 'image/gif';
  return null;
}

export function assertImageFile(file) {
  if (!file?.buffer) throw new MarketError('Choose a photo to upload.', 400);
  if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
    throw new MarketError('Each photo can be up to 10 MB.', 413);
  }
  if (!detectImageType(file.buffer)) throw new MarketError('Photos must be JPG, PNG, WebP or GIF images.', 400);
}

/** Validates and uploads listing photos; returns media entries for MarketPost / QuickStay. */
export async function storeListingPhotos(files = [], folder) {
  files.forEach(assertImageFile);
  const uploaded = await Promise.all(files.map((file) => uploadMarketImageToCloudinary(file.buffer, file.originalname, { folder })));
  return uploaded.map((result) => ({
    url: result.secure_url,
    publicId: result.public_id || '',
    width: Number.isFinite(result.width) ? result.width : null,
    height: Number.isFinite(result.height) ? result.height : null,
  }));
}

/**
 * Applies a photo edit: keeps the existing photos whose ids are listed in keepIds
 * (all of them when keepIds is undefined), then appends the new uploads.
 */
export function mergeMedia(existing = [], keepIds, added = []) {
  const keep = keepIds === undefined ? null : new Set(keepIds);
  const kept = existing.filter((item) => !keep || keep.has(String(item._id)));
  return [...kept, ...added];
}

export function serializeMedia(media = []) {
  return media.map((item) => ({ _id: item._id, url: item.url, width: item.width ?? null, height: item.height ?? null }));
}

export function encodeCursor(values) {
  return Buffer.from(JSON.stringify(values)).toString('base64url');
}

export function decodeCursor(cursor) {
  if (!cursor) return null;
  try {
    const value = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    if (!value || typeof value !== 'object') throw new Error('bad cursor');
    return value;
  } catch {
    throw new MarketError('Invalid page cursor.', 400);
  }
}

/** Filter for "items after this one" when sorting by { createdAt: -1, _id: -1 }. */
export function newestFirstAfter(cursor) {
  if (!cursor) return {};
  const createdAt = new Date(cursor.t);
  if (Number.isNaN(createdAt.getTime()) || !OBJECT_ID.test(String(cursor.id || ''))) throw new MarketError('Invalid page cursor.', 400);
  return { $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: cursor.id } }] };
}

export function pageLimit(value, fallback, max) {
  const limit = Number.parseInt(value, 10);
  if (!Number.isFinite(limit) || limit < 1) return fallback;
  return Math.min(limit, max);
}
