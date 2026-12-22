import ParkingSpace, { PARKING_VEHICLES } from '../../shared/models/parkingSpace.model.js';
import Property from '../../shared/models/property.model.js';
import MarketBookmark from '../../shared/models/marketBookmark.model.js';
import {
  MarketError, idOf, isMember, marketHostId, assertId, cleanText, escapeRegex, publicProfile, loadProfiles,
  parseJsonArray, storeListingPhotos, mergeMedia, serializeMedia, encodeCursor, decodeCursor, newestFirstAfter, pageLimit,
} from './market.shared.js';
import { assertVerifiedHost } from '../verification/verification.service.js';

const PAGE_SIZE = 12;
export const MAX_PARKING_PHOTOS = 6;
const PHOTO_FOLDER = 'jptl_market_parking';

function serializeParking(space, { host, viewer, bookmarked = false, property = null }) {
  return {
    _id: space._id,
    title: space.title,
    label: space.label || '',
    location: space.location,
    vehicle: space.vehicle,
    covered: space.covered,
    monthlyRate: space.monthlyRate,
    description: space.description || '',
    media: serializeMedia(space.media),
    status: space.status,
    property: property ? { _id: property._id, name: property.name } : null,
    host: publicProfile(host),
    isBookmarked: bookmarked,
    isOwner: Boolean(marketHostId(viewer)) && marketHostId(viewer) === String(space.hostId),
    createdAt: space.createdAt,
  };
}

async function decorate(spaces, viewer, { includeInactiveHosts = false } = {}) {
  if (!spaces.length) return [];
  const [hosts, bookmarks, properties] = await Promise.all([
    loadProfiles(spaces.map((space) => space.hostId)),
    isMember(viewer) ? MarketBookmark.find({ userId: idOf(viewer), targetType: 'parking', targetId: { $in: spaces.map((space) => space._id) } }).select('targetId').lean() : [],
    Property.find({ _id: { $in: spaces.map((space) => space.property).filter(Boolean) } }).select('name').lean(),
  ]);
  const saved = new Set(bookmarks.map((row) => String(row.targetId)));
  const propertyById = new Map(properties.map((property) => [String(property._id), property]));
  return spaces
    .filter((space) => includeInactiveHosts || hosts.get(String(space.hostId))?.status === 'active')
    .map((space) => serializeParking(space, { host: hosts.get(String(space.hostId)), viewer, bookmarked: saved.has(String(space._id)), property: propertyById.get(String(space.property)) }));
}

/** Public: available slots, newest first. Filters: q (title, location, slot), vehicle, covered, maxRate. */
export async function searchParking(viewer, query = {}) {
  const conditions = [{ status: 'available' }, newestFirstAfter(decodeCursor(query.cursor))];
  const q = cleanText(query.q, 100, 'Search');
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    conditions.push({ $or: [{ title: pattern }, { location: pattern }, { label: pattern }] });
  }
  if (query.vehicle) {
    if (!PARKING_VEHICLES.includes(query.vehicle)) throw new MarketError('Unknown vehicle type.', 400);
    conditions.push({ vehicle: query.vehicle });
  }
  if (query.covered === 'true' || query.covered === 'false') conditions.push({ covered: query.covered === 'true' });
  const maxRate = Number(query.maxRate);
  if (query.maxRate && Number.isFinite(maxRate)) conditions.push({ monthlyRate: { $lte: maxRate } });
  const limit = pageLimit(query.limit, PAGE_SIZE, 36);
  const rows = await ParkingSpace.find({ $and: conditions.filter((c) => Object.keys(c).length) }).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return { items: await decorate(page, viewer), nextCursor: rows.length > limit && last ? encodeCursor({ t: last.createdAt, id: String(last._id) }) : null };
}

export async function getParking(viewer, id) {
  const space = await ParkingSpace.findById(assertId(id, 'parking ID')).lean();
  const isOwner = Boolean(space) && marketHostId(viewer) === String(space.hostId);
  if (!space || space.status === 'archived' || (space.status !== 'available' && !isOwner)) throw new MarketError('This parking space is no longer available.', 404);
  const [decorated] = await decorate([space], viewer, { includeInactiveHosts: isOwner });
  if (!decorated) throw new MarketError('This parking space is no longer available.', 404);
  return decorated;
}

export async function listMyParking(user) {
  const spaces = await ParkingSpace.find({ hostId: marketHostId(user), status: { $ne: 'archived' } }).sort({ createdAt: -1 }).limit(200).lean();
  return decorate(spaces, user, { includeInactiveHosts: true });
}

/** The host's buildings, for the composer's "Building" choice. */
export async function listMyBuildings(user) {
  const properties = await Property.find({ landlord: marketHostId(user), status: { $ne: 'inactive' } }).select('name address city').sort({ name: 1 }).lean();
  return properties.map((property) => ({ _id: property._id, name: property.name, location: [property.address, property.city].filter(Boolean).join(', ') }));
}

async function readFields(user, body = {}, { partial = false } = {}) {
  const fields = {};
  const has = (key) => !partial || body[key] !== undefined;
  if (has('title')) {
    fields.title = cleanText(body.title, 200, 'Title');
    if (!fields.title) throw new MarketError('Add a title.', 400);
  }
  if (has('location')) {
    fields.location = cleanText(body.location, 160, 'Location');
    if (!fields.location) throw new MarketError('Add the location.', 400);
  }
  if (has('label')) fields.label = cleanText(body.label, 40, 'Slot number');
  if (has('description')) fields.description = cleanText(body.description, 2000, 'Description');
  if (has('vehicle')) {
    if (!PARKING_VEHICLES.includes(body.vehicle)) throw new MarketError('Choose car, motorcycle or SUV / van.', 400);
    fields.vehicle = body.vehicle;
  }
  if (has('covered')) fields.covered = body.covered === true || body.covered === 'true';
  if (has('monthlyRate')) {
    const rate = Number(body.monthlyRate);
    if (!Number.isFinite(rate) || rate < 1 || rate > 1000000) throw new MarketError('Enter the monthly rate in pesos.', 400);
    fields.monthlyRate = Math.round(rate * 100) / 100;
  }
  if (body.property !== undefined) {
    if (!body.property) fields.property = null;
    else {
      const property = await Property.findOne({ _id: assertId(body.property, 'building ID'), landlord: marketHostId(user) }).select('_id').lean();
      if (!property) throw new MarketError('Choose one of your buildings.', 400);
      fields.property = property._id;
    }
  }
  return fields;
}

export async function createParking(user, body, files = []) {
  const fields = await readFields(user, body);
  if (files.length > MAX_PARKING_PHOTOS) throw new MarketError(`Add up to ${MAX_PARKING_PHOTOS} photos.`, 400);
  await assertVerifiedHost(marketHostId(user));
  const media = await storeListingPhotos(files, PHOTO_FOLDER);
  const space = await ParkingSpace.create({ ...fields, media, hostId: marketHostId(user), createdBy: idOf(user) });
  return getParking(user, space._id);
}

async function findOwn(user, id) {
  const space = await ParkingSpace.findOne({ _id: assertId(id, 'parking ID'), status: { $ne: 'archived' } });
  if (!space) throw new MarketError('This parking space is no longer available.', 404);
  if (String(space.hostId) !== marketHostId(user)) throw new MarketError('You can only change your own parking spaces.', 403);
  return space;
}

export async function updateParking(user, id, body = {}, files = []) {
  const space = await findOwn(user, id);
  const fields = await readFields(user, body, { partial: true });
  if (body.status !== undefined) {
    if (!['available', 'rented'].includes(body.status)) throw new MarketError('Status must be available or rented.', 400);
    fields.status = body.status;
  }
  const keepIds = parseJsonArray(body.keepMedia, 'keepMedia');
  if (mergeMedia(space.media, keepIds).length + files.length > MAX_PARKING_PHOTOS) throw new MarketError(`A parking space can have up to ${MAX_PARKING_PHOTOS} photos.`, 400);
  const added = await storeListingPhotos(files, PHOTO_FOLDER);
  Object.assign(space, fields);
  space.media = mergeMedia(space.media, keepIds, added);
  await space.save();
  return getParking(user, space._id);
}

export async function archiveParking(user, id) {
  const space = await findOwn(user, id);
  space.status = 'archived';
  await space.save();
  return { _id: space._id, status: space.status };
}
