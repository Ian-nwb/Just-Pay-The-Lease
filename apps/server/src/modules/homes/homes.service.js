import { deleteListingPhotos, uploadListingPhotoToCloudinary } from '../../shared/config/cloudinary.js';
import AuditLog from '../../shared/models/auditLog.model.js';
import Property from '../../shared/models/property.model.js';
import Unit, { HOME_TYPES } from '../../shared/models/unit.model.js';
import User from '../../shared/models/user.model.js';
import { isReceiptFile } from '../../shared/utils/receiptFile.js';
import { LandError as RequestError, choice, number, requireId, text } from '../landlord/land/landInput.js';
import { assertVerifiedEmail } from '../../shared/middleware/auth.middleware.js';
import { assertVerifiedHost } from '../verification/verification.service.js';

const PAGE_SIZE = 24;
const MAX_PHOTOS = 8;
const FREE = { status: 'vacant', tenant: null, isActive: { $ne: false } };
const LIVE = { ...FREE, 'listing.published': true };

/* ---------- Public ---------- */

/** The only fields the public sees. Unit number, access codes and contact details stay private. */
function publicHome(unit, property, owner) {
  const { listing } = unit;
  return {
    id: String(unit._id),
    headline: listing.headline,
    description: listing.description,
    homeType: listing.homeType,
    monthlyRent: unit.monthlyRent,
    bedrooms: unit.bedrooms,
    bathrooms: unit.bathrooms,
    areaSqm: listing.areaSqm ?? null,
    petsAllowed: unit.petsAllowed ?? property.petsAllowed ?? false,
    hasParking: Boolean(unit.hasParking),
    parkingFee: unit.hasParking ? unit.parkingFee || 0 : 0,
    city: property.city,
    ...(listing.showAddress ? { address: property.address } : {}),
    photos: (listing.photos || []).map((photo) => photo.url),
    listedBy: owner.company || `${owner.firstName} ${owner.lastName}`.trim(),
    publishedAt: listing.publishedAt,
  };
}

export async function searchHomes(query = {}) {
  const search = text(query.q, 'Search', { max: 100 });
  const page = number(query.page, 'Page', { min: 1, max: 1000, integer: true, fallback: 1 });
  const maxRent = number(query.maxRent, 'Highest rent', { fallback: null });
  const bedrooms = number(query.bedrooms, 'Bedrooms', { max: 50, integer: true, fallback: null });
  const match = { ...LIVE };
  if (query.homeType) match['listing.homeType'] = choice(query.homeType, 'home type', Object.keys(HOME_TYPES));
  if (maxRent !== null) match.monthlyRent = { $lte: maxRent };
  if (bedrooms !== null) match.bedrooms = { $gte: bedrooms };
  const pattern = { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };

  const [result] = await Unit.aggregate([
    { $match: match },
    { $lookup: { from: Property.collection.name, localField: 'property', foreignField: '_id', as: 'property' } },
    { $unwind: '$property' },
    { $match: { 'property.status': { $ne: 'inactive' }, ...(search && { $or: [{ 'property.city': pattern }, { 'listing.headline': pattern }] }) } },
    { $lookup: { from: User.collection.name, localField: 'property.landlord', foreignField: '_id', as: 'owner', pipeline: [{ $match: { status: 'active' } }, { $project: { firstName: 1, lastName: 1, company: 1 } }] } },
    { $unwind: '$owner' },
    { $sort: { 'listing.publishedAt': -1, _id: -1 } },
    { $facet: { items: [{ $skip: (page - 1) * PAGE_SIZE }, { $limit: PAGE_SIZE }], count: [{ $count: 'total' }] } },
  ]);
  const total = result.count[0]?.total || 0;
  return { items: result.items.map((unit) => publicHome(unit, unit.property, unit.owner)), total, page, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function findLiveHome(id) {
  const unit = await Unit.findOne({ _id: requireId(id, 'Home'), ...LIVE }).lean();
  const property = unit && await Property.findOne({ _id: unit.property, status: { $ne: 'inactive' } }).lean();
  const owner = property && await User.findOne({ _id: property.landlord, status: 'active' }).select('firstName lastName company email').lean();
  if (!owner) throw new RequestError('This home is no longer listed.', 404);
  return { unit, property, owner };
}

export async function getHome(id) {
  const { unit, property, owner } = await findLiveHome(id);
  return publicHome(unit, property, owner);
}

/* ---------- Landlord ---------- */

export const formatHomeListing = ({ listing = {} }) => ({
  published: listing.published || false,
  blockedReason: listing.blockedReason || '',
  headline: listing.headline || '',
  description: listing.description || '',
  homeType: listing.homeType || 'apartment',
  areaSqm: listing.areaSqm ?? null,
  showAddress: listing.showAddress ?? false,
  photos: (listing.photos || []).map((photo) => ({ id: String(photo._id), url: photo.url })),
});

async function findOwnedUnit(owner, unitId) {
  const unit = await Unit.findById(requireId(unitId, 'Unit')).lean();
  const property = unit && await Property.findOne({ _id: unit.property, landlord: owner, status: { $ne: 'inactive' } }).lean();
  if (!property) throw new RequestError('Unit not found.', 404);
  return unit;
}

export const getHomeListing = async (owner, unitId) => formatHomeListing(await findOwnedUnit(owner, unitId));

export async function saveHomeListing(owner, unitId, body = {}) {
  const unit = await findOwnedUnit(owner, unitId);
  const published = body.published === true;
  const blockedReason = unit.listing?.blockedReason;
  if (published && blockedReason) throw new RequestError(`JPTL took this listing down: ${blockedReason} Contact us to publish it again.`, 409);
  if (published && !unit.listing?.published) {
    await assertVerifiedEmail(owner);
    await assertVerifiedHost(owner);
  }
  const changes = {
    'listing.published': published,
    'listing.headline': text(body.headline, 'Headline', { required: published, max: 120 }),
    'listing.description': text(body.description, 'Description', { max: 3000 }),
    'listing.homeType': choice(body.homeType, 'home type', Object.keys(HOME_TYPES), 'apartment'),
    'listing.areaSqm': number(body.areaSqm, 'Size', { min: 1, max: 100000, fallback: null }),
    'listing.showAddress': body.showAddress === true,
  };
  if (published && !unit.listing?.published) changes['listing.publishedAt'] = new Date();
  // The filter repeats the checks, so a tenant added or a takedown made meanwhile wins.
  const updated = await Unit.findOneAndUpdate(
    { _id: unit._id, ...(published && { ...FREE, 'listing.blockedReason': { $in: ['', null] } }) },
    { $set: changes },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new RequestError('Only a vacant unit can be listed.', 409);
  if (published !== Boolean(unit.listing?.published)) {
    await AuditLog.create({ actor: owner, actorRole: 'landlord', action: published ? 'HOME_LISTING_PUBLISHED' : 'HOME_LISTING_UNPUBLISHED', entityKind: 'Unit', entityId: unit._id, reason: unit.label });
  }
  return formatHomeListing(updated);
}

export async function addHomePhoto(owner, unitId, file) {
  const unit = await findOwnedUnit(owner, unitId);
  if (!isReceiptFile(file) || file.buffer.toString('ascii', 0, 5) === '%PDF-') throw new RequestError('Photos must be PNG, JPG or WebP files.');
  const full = new RequestError(`A listing can have up to ${MAX_PHOTOS} photos.`, 409);
  if ((unit.listing?.photos || []).length >= MAX_PHOTOS) throw full;
  const stored = await uploadListingPhotoToCloudinary(file.buffer, 'jptl_home_listings').catch((error) => {
    console.error('Home photo upload failed:', error.message);
    throw new RequestError('The photo could not be uploaded. Please try again later.', 502);
  });
  const updated = await Unit.findOneAndUpdate(
    { _id: unit._id, [`listing.photos.${MAX_PHOTOS - 1}`]: { $exists: false } },
    { $push: { 'listing.photos': { url: stored.secure_url, publicId: stored.public_id } } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) {
    await deleteListingPhotos([stored.public_id]);
    throw full;
  }
  return formatHomeListing(updated);
}

export async function removeHomePhoto(owner, unitId, photoId) {
  const unit = await findOwnedUnit(owner, unitId);
  const photo = (unit.listing?.photos || []).find(({ _id }) => String(_id) === photoId);
  if (!photo) throw new RequestError('Photo not found.', 404);
  const updated = await Unit.findOneAndUpdate({ _id: unit._id }, { $pull: { 'listing.photos': { _id: photo._id } } }, { returnDocument: 'after' }).lean();
  await deleteListingPhotos([photo.publicId]);
  return formatHomeListing(updated);
}
