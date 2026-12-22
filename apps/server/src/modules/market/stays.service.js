import QuickStay, { STAY_TYPES, STAY_AMENITIES } from '../../shared/models/quickStay.model.js';
import Unit from '../../shared/models/unit.model.js';
import Property, { stayTypeForCategory } from '../../shared/models/property.model.js';
import StayBookingRequest from '../../shared/models/stayBookingRequest.model.js';
import MarketBookmark from '../../shared/models/marketBookmark.model.js';
import User from '../../shared/models/user.model.js';
import { createNotification } from '../../shared/services/notification.service.js';
import { calendarDateAsUTCDate, propertyToday } from '../../shared/utils/propertyDatePolicy.js';
import {
  MarketError, BOOKER_ROLES, idOf, isMember, marketHostId, assertId, cleanText, escapeRegex, publicProfile, loadProfiles,
  displayName, parseJsonArray, storeListingPhotos, mergeMedia, serializeMedia, encodeCursor, decodeCursor,
  newestFirstAfter, pageLimit,
} from './market.shared.js';
import { assertVerifiedHost } from '../verification/verification.service.js';

const STAY_PAGE_SIZE = 12;
export const MAX_STAY_PHOTOS = 10;
const MAX_NIGHTS = 30;
const STAY_PHOTO_FOLDER = 'jptl_market_stays';
const MARKET_TIMEZONE = 'Asia/Manila';
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const ymd = (date) => (date ? new Date(date).toISOString().slice(0, 10) : null);

function serializeStay(stay, { host, viewerId = '', bookmarked = false } = {}) {
  return {
    _id: stay._id,
    title: stay.title,
    description: stay.description || '',
    stayType: stay.stayType,
    location: stay.location,
    pricePerNight: stay.pricePerNight,
    maxGuests: stay.maxGuests,
    bedrooms: stay.bedrooms ?? null,
    amenities: stay.amenities || [],
    checkInTime: stay.checkInTime,
    checkOutTime: stay.checkOutTime,
    houseRules: stay.houseRules || '',
    media: serializeMedia(stay.media),
    bookingMode: stay.bookingMode || 'request',
    status: stay.status,
    createdAt: stay.createdAt,
    updatedAt: stay.updatedAt,
    host: publicProfile(host),
    isBookmarked: bookmarked,
    isOwner: Boolean(viewerId) && viewerId === String(stay.hostId),
  };
}

async function decorateStays(stays, viewer, { includeInactiveHosts = false } = {}) {
  if (!stays.length) return [];
  const viewerId = marketHostId(viewer) || idOf(viewer);
  const [hosts, bookmarks] = await Promise.all([
    loadProfiles(stays.map((stay) => stay.hostId)),
    isMember(viewer)
      ? MarketBookmark.find({ userId: idOf(viewer), targetType: 'stay', targetId: { $in: stays.map((stay) => stay._id) } }).select('targetId').lean()
      : [],
  ]);
  const bookmarked = new Set(bookmarks.map((bookmark) => String(bookmark.targetId)));
  return stays
    .filter((stay) => includeInactiveHosts || hosts.get(String(stay.hostId))?.status === 'active')
    .map((stay) => serializeStay(stay, { host: hosts.get(String(stay.hostId)), viewerId, bookmarked: bookmarked.has(String(stay._id)) }));
}

/** A YYYY-MM-DD query/body value as a UTC-midnight Date, or null when absent. */
function readCalendarDate(value, label) {
  if (value == null || value === '') return null;
  const date = calendarDateAsUTCDate(String(value));
  if (!date) throw new MarketError(`${label} must be a date (YYYY-MM-DD).`, 400);
  return date;
}

function readNumber(value, label, { min = 0, max = Number.MAX_SAFE_INTEGER, integer = false } = {}) {
  if (value == null || value === '') return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
    throw new MarketError(`${label} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}.`, 400);
  }
  return number;
}

/** Stays with an approved booking overlapping [checkIn, checkOut). */
async function bookedStayIds(checkIn, checkOut) {
  return StayBookingRequest.distinct('stayId', { status: 'approved', checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } });
}

/**
 * Public Quick Stays search. Filters: location (matches title or location), checkIn/checkOut,
 * guests, stayType, minPrice/maxPrice, amenities (comma-separated, all required).
 * With dates, condos, apartments and houses already approved for an overlapping booking are left out; hotels
 * list several rooms under one stay, so they stay visible and the host decides.
 */
export async function searchStays(viewer, query = {}) {
  const limit = pageLimit(query.limit, STAY_PAGE_SIZE, 36);
  const conditions = [{ status: 'active' }, newestFirstAfter(decodeCursor(query.cursor))];

  const where = cleanText(query.location ?? query.q, 100, 'Search');
  if (where) {
    const pattern = new RegExp(escapeRegex(where), 'i');
    conditions.push({ $or: [{ title: pattern }, { location: pattern }] });
  }
  if (query.stayType && query.stayType !== 'all') {
    if (!STAY_TYPES.includes(query.stayType)) throw new MarketError('Choose condo, hotel, apartment or house.', 400);
    conditions.push({ stayType: query.stayType });
  }
  const guests = readNumber(query.guests, 'Guests', { min: 1, max: 50, integer: true });
  if (guests) conditions.push({ maxGuests: { $gte: guests } });
  const minPrice = readNumber(query.minPrice, 'Minimum price');
  const maxPrice = readNumber(query.maxPrice, 'Maximum price');
  if (minPrice != null || maxPrice != null) {
    conditions.push({ pricePerNight: { ...(minPrice != null ? { $gte: minPrice } : {}), ...(maxPrice != null ? { $lte: maxPrice } : {}) } });
  }
  const amenities = String(query.amenities || '').split(',').map((item) => item.trim()).filter((item) => STAY_AMENITIES.includes(item));
  if (amenities.length) conditions.push({ amenities: { $all: amenities } });

  const checkIn = readCalendarDate(query.checkIn, 'Check-in');
  const checkOut = readCalendarDate(query.checkOut, 'Check-out');
  if (checkIn && checkOut && checkOut > checkIn) {
    const booked = await bookedStayIds(checkIn, checkOut);
    if (booked.length) conditions.push({ $or: [{ stayType: 'hotel' }, { _id: { $nin: booked } }] });
  }

  const rows = await QuickStay.find({ $and: conditions.filter((condition) => Object.keys(condition).length) })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean();
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: await decorateStays(page, viewer),
    nextCursor: rows.length > limit && last ? encodeCursor({ t: last.createdAt, id: String(last._id) }) : null,
  };
}

export async function getStay(viewer, stayId) {
  const id = assertId(stayId, 'stay ID');
  const viewerId = idOf(viewer);
  const stay = await QuickStay.findById(id).lean();
  const isOwner = Boolean(stay) && String(stay.hostId) === marketHostId(viewer);
  if (!stay || stay.status === 'archived' || (stay.status !== 'active' && !isOwner)) {
    throw new MarketError('This stay is no longer available.', 404);
  }
  const [decorated] = await decorateStays([stay], viewer, { includeInactiveHosts: isOwner });
  if (!decorated) throw new MarketError('This stay is no longer available.', 404);

  if (viewer?.role === 'tenant') {
    const mine = await StayBookingRequest.find({ stayId: id, tenantId: viewerId }).sort({ createdAt: -1 }).limit(10).lean();
    decorated.myBookings = mine.map((booking) => serializeBooking(booking, { stay }));
  }
  if (isOwner) decorated.pendingRequestCount = await StayBookingRequest.countDocuments({ stayId: id, status: 'pending' });
  return decorated;
}

export async function listMyStays(user) {
  const stays = await QuickStay.find({ hostId: marketHostId(user), status: { $in: ['active', 'paused'] } }).sort({ createdAt: -1 }).limit(100).lean();
  if (!stays.length) return [];
  const decorated = await decorateStays(stays, user, { includeInactiveHosts: true });
  const pending = await StayBookingRequest.aggregate([
    { $match: { stayId: { $in: stays.map((stay) => stay._id) }, status: 'pending' } },
    { $group: { _id: '$stayId', count: { $sum: 1 } } },
  ]);
  const pendingByStay = new Map(pending.map((row) => [String(row._id), row.count]));
  return decorated.map((stay) => ({ ...stay, pendingRequestCount: pendingByStay.get(String(stay._id)) || 0 }));
}

function readStayFields(body = {}, { partial = false } = {}) {
  const fields = {};
  const has = (key) => !partial || body[key] !== undefined;
  if (has('title')) {
    fields.title = cleanText(body.title, 200, 'Title');
    if (!fields.title) throw new MarketError('Add a title.', 400);
  }
  if (has('description')) fields.description = cleanText(body.description, 3000, 'Description');
  if (has('stayType')) {
    if (!STAY_TYPES.includes(body.stayType)) throw new MarketError('Choose Condo or Hotel.', 400);
    fields.stayType = body.stayType;
  }
  if (has('location')) {
    fields.location = cleanText(body.location, 160, 'Location');
    if (!fields.location) throw new MarketError('Add the location.', 400);
  }
  if (has('pricePerNight')) {
    const price = readNumber(body.pricePerNight, 'Price per night', { min: 1, max: 1000000 });
    if (price == null) throw new MarketError('Add the price per night.', 400);
    fields.pricePerNight = Math.round(price * 100) / 100;
  }
  if (has('maxGuests')) {
    const maxGuests = readNumber(body.maxGuests, 'Maximum guests', { min: 1, max: 50, integer: true });
    if (maxGuests == null) throw new MarketError('Add the maximum number of guests.', 400);
    fields.maxGuests = maxGuests;
  }
  if (has('bedrooms')) fields.bedrooms = readNumber(body.bedrooms, 'Bedrooms', { min: 0, max: 20, integer: true });
  if (has('amenities')) {
    const amenities = parseJsonArray(body.amenities ?? '[]', 'Amenities');
    const unknown = amenities.filter((item) => !STAY_AMENITIES.includes(item));
    if (unknown.length) throw new MarketError(`Unknown amenities: ${unknown.join(', ')}.`, 400);
    fields.amenities = [...new Set(amenities)];
  }
  for (const [key, label, fallback] of [['checkInTime', 'Check-in time', '14:00'], ['checkOutTime', 'Check-out time', '12:00']]) {
    if (!has(key)) continue;
    const value = body[key] == null || body[key] === '' ? fallback : String(body[key]).trim();
    if (!TIME_OF_DAY.test(value)) throw new MarketError(`${label} must use 24-hour time (HH:MM).`, 400);
    fields[key] = value;
  }
  if (has('houseRules')) fields.houseRules = cleanText(body.houseRules, 1000, 'House rules');
  if (body.bookingMode !== undefined && body.bookingMode !== 'request') {
    throw new MarketError('Instant Book is not available yet. Stays use Request to Book.', 400);
  }
  return fields;
}

export async function createStay(user, body, files = []) {
  const fields = readStayFields(body);
  if (!files.length) throw new MarketError('Add at least one photo.', 400);
  if (files.length > MAX_STAY_PHOTOS) throw new MarketError(`Add up to ${MAX_STAY_PHOTOS} photos.`, 400);
  // Optionally listed from one of the host's vacant units.
  let unitId = null;
  if (body.unitId) {
    const unit = await Unit.findById(assertId(body.unitId, 'unit ID')).select('property tenant status').lean();
    const property = unit && await Property.findOne({ _id: unit.property, landlord: marketHostId(user) }).select('category').lean();
    if (!property) throw new MarketError('Choose one of your own units.', 400);
    if (unit.tenant || unit.status === 'occupied') throw new MarketError('That unit has a tenant. Choose a vacant unit.', 409);
    // The stay type follows what the building is: a unit in a hotel is a hotel room, and so on.
    const stayType = stayTypeForCategory(property.category);
    if (!stayType) throw new MarketError('Units in a commercial property can’t be listed as a Quick Stay.', 400);
    fields.stayType = stayType;
    unitId = unit._id;
  }
  await assertVerifiedHost(marketHostId(user));
  const media = await storeListingPhotos(files, STAY_PHOTO_FOLDER);
  const stay = await QuickStay.create({ ...fields, media, unitId, bookingMode: 'request', hostId: marketHostId(user), createdBy: idOf(user) });
  return getStay(user, stay._id);
}

async function findOwnStay(user, stayId) {
  const id = assertId(stayId, 'stay ID');
  const stay = await QuickStay.findOne({ _id: id, status: { $ne: 'archived' } });
  if (!stay) throw new MarketError('This stay is no longer available.', 404);
  if (String(stay.hostId) !== marketHostId(user)) throw new MarketError('You can only change your own stays.', 403);
  return stay;
}

export async function updateStay(user, stayId, body = {}, files = []) {
  const stay = await findOwnStay(user, stayId);
  const fields = readStayFields(body, { partial: true });
  if (body.status !== undefined) {
    if (!['active', 'paused'].includes(body.status)) throw new MarketError('Status must be active or paused.', 400);
    fields.status = body.status;
  }
  const keepIds = parseJsonArray(body.keepMedia, 'keepMedia');
  const keptCount = mergeMedia(stay.media, keepIds).length;
  if (keptCount + files.length === 0) throw new MarketError('A stay needs at least one photo.', 400);
  if (keptCount + files.length > MAX_STAY_PHOTOS) throw new MarketError(`A stay can have up to ${MAX_STAY_PHOTOS} photos.`, 400);
  const added = await storeListingPhotos(files, STAY_PHOTO_FOLDER);
  Object.assign(stay, fields);
  stay.media = mergeMedia(stay.media, keepIds, added);
  await stay.save();
  return getStay(user, stay._id);
}

/** Removes a stay from the Market. Pending requests are declined and their tenants told; approved bookings are kept. */
export async function archiveStay(user, stayId) {
  const stay = await findOwnStay(user, stayId);
  stay.status = 'archived';
  await stay.save();
  const pending = await StayBookingRequest.find({ stayId: stay._id, status: 'pending' }).select('tenantId').lean();
  if (pending.length) {
    await StayBookingRequest.updateMany({ stayId: stay._id, status: 'pending' }, { $set: { status: 'declined', respondedAt: new Date() } });
    await Promise.all(pending.map((booking) => createNotification({
      userId: booking.tenantId,
      title: 'Booking request declined',
      body: `"${stay.title}" is no longer listed, so your booking request was declined.`,
      refModel: 'StayBookingRequest',
      refId: booking._id,
    })));
  }
  return { _id: stay._id, status: stay.status, declinedRequests: pending.length };
}

function serializeBooking(booking, { stay = null, tenant = null } = {}) {
  return {
    _id: booking._id,
    stay: stay ? {
      _id: stay._id,
      title: stay.title,
      location: stay.location,
      stayType: stay.stayType,
      thumbnailUrl: stay.media?.[0]?.url || '',
      available: stay.status === 'active',
    } : null,
    tenant: tenant ? publicProfile(tenant) : undefined,
    checkIn: ymd(booking.checkIn),
    checkOut: ymd(booking.checkOut),
    nights: booking.nights,
    guests: booking.guests,
    pricePerNight: booking.pricePerNight,
    totalPrice: booking.totalPrice,
    note: booking.note || '',
    status: booking.status,
    createdAt: booking.createdAt,
    respondedAt: booking.respondedAt,
    cancelledAt: booking.cancelledAt,
  };
}

const formatRange = (booking) => `${ymd(booking.checkIn)} to ${ymd(booking.checkOut)}`;

/** Request to Book. Tenant and landlord accounts; nobody can book their own stay. */
export async function requestBooking(user, stayId, body = {}) {
  if (!BOOKER_ROLES.includes(user?.role)) {
    throw new MarketError('Booking a stay needs a renter or landlord account.', 403);
  }
  const id = assertId(stayId, 'stay ID');
  const stay = await QuickStay.findById(id).lean();
  if (!stay || stay.status === 'archived') throw new MarketError('This stay is no longer available.', 404);
  if (stay.status !== 'active') throw new MarketError('This stay is not taking booking requests right now.', 409);
  if ([idOf(user), marketHostId(user)].filter(Boolean).map(String).includes(String(stay.hostId))) throw new MarketError('You can’t book your own stay.', 409);
  const host = await User.findById(stay.hostId).select('status firstName lastName').lean();
  if (host?.status !== 'active') throw new MarketError('This stay is no longer available.', 404);

  const checkIn = readCalendarDate(body.checkIn, 'Check-in');
  const checkOut = readCalendarDate(body.checkOut, 'Check-out');
  if (!checkIn || !checkOut) throw new MarketError('Choose check-in and check-out dates.', 400);
  const today = calendarDateAsUTCDate(propertyToday(new Date(), MARKET_TIMEZONE));
  if (checkIn < today) throw new MarketError('Check-in cannot be in the past.', 400);
  const nights = Math.round((checkOut - checkIn) / DAY_MS);
  if (nights < 1) throw new MarketError('Check-out must be after check-in.', 400);
  if (nights > MAX_NIGHTS) throw new MarketError(`Quick Stays can be booked for up to ${MAX_NIGHTS} nights.`, 400);
  const guests = readNumber(body.guests, 'Guests', { min: 1, max: stay.maxGuests, integer: true }) ?? 1;
  const note = cleanText(body.note, 500, 'Message to the host');

  const tenantId = idOf(user);
  const overlapping = { checkIn: { $lt: checkOut }, checkOut: { $gt: checkIn } };
  if (await StayBookingRequest.exists({ stayId: id, tenantId, status: { $in: ['pending', 'approved'] }, ...overlapping })) {
    throw new MarketError('You already have a request for these dates.', 409);
  }
  if (stay.stayType !== 'hotel' && await StayBookingRequest.exists({ stayId: id, status: 'approved', ...overlapping })) {
    throw new MarketError('These dates are already booked. Choose other dates.', 409);
  }

  const booking = await StayBookingRequest.create({
    stayId: id,
    tenantId,
    hostId: stay.hostId,
    checkIn,
    checkOut,
    nights,
    guests,
    pricePerNight: stay.pricePerNight,
    totalPrice: Math.round(stay.pricePerNight * nights * 100) / 100,
    note,
  });
  const tenant = await User.findById(tenantId).select('firstName lastName').lean();
  await createNotification({
    userId: stay.hostId,
    title: 'New booking request',
    body: `${displayName(tenant)} asked to book "${stay.title}" from ${formatRange(booking)} (${guests} guest${guests === 1 ? '' : 's'}).`,
    refModel: 'StayBookingRequest',
    refId: booking._id,
  });
  return serializeBooking(booking.toObject(), { stay });
}

async function attachStays(bookings) {
  const stays = await QuickStay.find({ _id: { $in: [...new Set(bookings.map((booking) => String(booking.stayId)))] } })
    .select('title location stayType media status').lean();
  return new Map(stays.map((stay) => [String(stay._id), stay]));
}

export async function listMyBookings(user) {
  const bookings = await StayBookingRequest.find({ tenantId: idOf(user) }).sort({ createdAt: -1 }).limit(100).lean();
  const stays = await attachStays(bookings);
  return bookings.map((booking) => serializeBooking(booking, { stay: stays.get(String(booking.stayId)) }));
}

export async function listIncomingBookings(user, query = {}) {
  const filter = { hostId: marketHostId(user) };
  if (query.status) {
    if (!['pending', 'approved', 'declined', 'cancelled'].includes(query.status)) throw new MarketError('Unknown booking status.', 400);
    filter.status = query.status;
  }
  if (query.stayId) filter.stayId = assertId(query.stayId, 'stay ID');
  const bookings = await StayBookingRequest.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  const [stays, tenants] = await Promise.all([attachStays(bookings), loadProfiles(bookings.map((booking) => booking.tenantId))]);
  return bookings.map((booking) => serializeBooking(booking, { stay: stays.get(String(booking.stayId)), tenant: tenants.get(String(booking.tenantId)) }));
}

/** The host approves or declines a pending request. A condo, apartment or house can't be approved twice for overlapping nights. */
export async function respondToBooking(user, bookingId, status) {
  const id = assertId(bookingId, 'booking ID');
  if (!['approved', 'declined'].includes(status)) throw new MarketError('Status must be approved or declined.', 400);
  const booking = await StayBookingRequest.findOne({ _id: id, hostId: marketHostId(user) }).lean();
  if (!booking) throw new MarketError('Booking request not found.', 404);
  if (booking.status !== 'pending') throw new MarketError(`This request is already ${booking.status}.`, 409);
  const stay = await QuickStay.findById(booking.stayId).select('title location stayType media status').lean();

  if (status === 'approved' && stay?.stayType !== 'hotel') {
    const clash = await StayBookingRequest.exists({
      stayId: booking.stayId,
      status: 'approved',
      _id: { $ne: booking._id },
      checkIn: { $lt: booking.checkOut },
      checkOut: { $gt: booking.checkIn },
    });
    if (clash) throw new MarketError('You already approved a booking that overlaps these dates.', 409);
  }

  const updated = await StayBookingRequest.findOneAndUpdate(
    { _id: id, hostId: marketHostId(user), status: 'pending' },
    { $set: { status, respondedAt: new Date() } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new MarketError('This request was already answered or cancelled.', 409);

  await createNotification({
    userId: booking.tenantId,
    title: status === 'approved' ? 'Booking approved' : 'Booking request declined',
    body: `${stay?.title ? `"${stay.title}"` : 'Your stay'}, ${formatRange(booking)}: the host ${status === 'approved' ? 'approved your booking' : 'declined your request'}.`,
    refModel: 'StayBookingRequest',
    refId: booking._id,
  });
  const tenant = await User.findById(booking.tenantId).select('firstName lastName avatarUrl role createdAt').lean();
  return serializeBooking(updated, { stay, tenant });
}

/** The tenant cancels a pending request, or an approved booking that hasn't started. */
export async function cancelBooking(user, bookingId) {
  const id = assertId(bookingId, 'booking ID');
  const booking = await StayBookingRequest.findOne({ _id: id, tenantId: idOf(user) }).lean();
  if (!booking) throw new MarketError('Booking request not found.', 404);
  if (!['pending', 'approved'].includes(booking.status)) throw new MarketError(`This request is already ${booking.status}.`, 409);
  const today = calendarDateAsUTCDate(propertyToday(new Date(), MARKET_TIMEZONE));
  if (booking.status === 'approved' && booking.checkIn <= today) {
    throw new MarketError('This stay has started. Message the host to change it.', 409);
  }
  const updated = await StayBookingRequest.findOneAndUpdate(
    { _id: id, tenantId: idOf(user), status: booking.status },
    { $set: { status: 'cancelled', cancelledAt: new Date() } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw new MarketError('This request changed while you were cancelling it. Refresh and try again.', 409);
  const stay = await QuickStay.findById(booking.stayId).select('title location stayType media status').lean();
  const tenant = await User.findById(booking.tenantId).select('firstName lastName').lean();
  await createNotification({
    userId: booking.hostId,
    title: 'Booking cancelled',
    body: `${displayName(tenant)} cancelled ${booking.status === 'approved' ? 'their booking' : 'their request'} for "${stay?.title || 'your stay'}", ${formatRange(booking)}.`,
    refModel: 'StayBookingRequest',
    refId: booking._id,
  });
  return serializeBooking(updated, { stay });
}
