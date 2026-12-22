import MarketPost, { LISTING_TYPES } from '../../shared/models/marketPost.model.js';
import MarketVote from '../../shared/models/marketVote.model.js';
import MarketBookmark from '../../shared/models/marketBookmark.model.js';
import QuickStay from '../../shared/models/quickStay.model.js';
import Unit from '../../shared/models/unit.model.js';
import Property from '../../shared/models/property.model.js';
import { LandParcel } from '../../shared/models/land.model.js';
import ParkingSpace from '../../shared/models/parkingSpace.model.js';
import {
  MarketError, idOf, isMember, marketHostId, assertId, cleanText, publicProfile, loadProfiles, displayName,
  parseJsonArray, storeListingPhotos, mergeMedia, serializeMedia, encodeCursor, decodeCursor,
  newestFirstAfter, pageLimit, escapeRegex,
} from './market.shared.js';
import { forYouPage, recordActivity } from './forYou.service.js';
import { assertVerifiedHost } from '../verification/verification.service.js';

const FEED_PAGE_SIZE = 10;
export const MAX_POST_PHOTOS = 6;

// Rentals and land as the public pages show them: published, and (for homes) still vacant.
export const LIVE_HOME = { status: 'vacant', tenant: null, isActive: { $ne: false }, 'listing.published': true };
export const LIVE_LAND = { status: 'active', 'listing.published': true };
const TARGET_LABEL = { post: 'post', stay: 'stay', home: 'home', land: 'land listing', parking: 'parking space' };
const POST_PHOTO_FOLDER = 'jptl_market_posts';

function serializePost(post, { author, viewerId = '', vote = 0, bookmarked = false }) {
  return {
    _id: post._id,
    title: post.title,
    body: post.body || '',
    media: serializeMedia(post.media),
    location: post.location || '',
    listingType: post.listingType || null,
    size: post.size || '',
    contactPerson: post.contactPerson || '',
    upvoteCount: post.upvoteCount || 0,
    downvoteCount: post.downvoteCount || 0,
    score: post.score || 0,
    status: post.status,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    author: publicProfile(author),
    userVote: vote,
    isBookmarked: bookmarked,
    isOwner: Boolean(viewerId) && viewerId === String(post.authorId),
  };
}

/** Adds author profiles and the viewer's vote/bookmark state; drops posts whose author is no longer active. */
async function decoratePosts(posts, viewer) {
  if (!posts.length) return [];
  const viewerId = idOf(viewer);
  const ownerId = marketHostId(viewer) || viewerId;
  const postIds = posts.map((post) => post._id);
  const [authors, votes, bookmarks] = await Promise.all([
    loadProfiles(posts.map((post) => post.authorId)),
    isMember(viewer) ? MarketVote.find({ userId: viewerId, postId: { $in: postIds } }).select('postId value').lean() : [],
    isMember(viewer) ? MarketBookmark.find({ userId: viewerId, targetType: 'post', targetId: { $in: postIds } }).select('targetId').lean() : [],
  ]);
  const voteByPost = new Map(votes.map((vote) => [String(vote.postId), vote.value]));
  const bookmarked = new Set(bookmarks.map((bookmark) => String(bookmark.targetId)));
  return posts
    .filter((post) => authors.get(String(post.authorId))?.status === 'active')
    .map((post) => serializePost(post, {
      author: authors.get(String(post.authorId)),
      viewerId: ownerId,
      vote: voteByPost.get(String(post._id)) || 0,
      bookmarked: bookmarked.has(String(post._id)),
    }));
}

const FEED_SORTS = ['foryou', 'new', 'top'];

/**
 * Public feed. sort=foryou (default: a personal order, see forYou.service.js), new or top.
 * Cursor pagination; nextCursor is null on the last page.
 */
export async function listFeed(viewer, query = {}) {
  const search = searchFilter(query.q);
  // A search has no personal ranking: "For you" falls back to the most upvoted matches.
  let sort = FEED_SORTS.includes(query.sort) ? query.sort : 'foryou';
  if (search && sort === 'foryou') sort = 'top';
  const limit = pageLimit(query.limit, FEED_PAGE_SIZE, 30);
  const cursor = decodeCursor(query.cursor);

  if (sort === 'foryou') {
    const { page, next, personalized } = await forYouPage(viewer, cursor, limit);
    const reasons = new Map(page.map(({ post, reason }) => [String(post._id), reason]));
    const items = (await decoratePosts(page.map(({ post }) => post), viewer))
      .map((item) => ({ ...item, reason: reasonText(reasons.get(String(item._id)), item) }));
    return { items, nextCursor: next ? encodeCursor(next) : null, sort, personalized };
  }
  const filter = { status: 'active' };

  if (sort === 'top') {
    if (cursor) {
      const createdAt = new Date(cursor.t);
      const score = Number(cursor.s);
      if (!Number.isFinite(score) || Number.isNaN(createdAt.getTime())) throw new MarketError('Invalid page cursor.', 400);
      const id = assertId(cursor.id, 'page cursor');
      filter.$or = [
        { score: { $lt: score } },
        { score, createdAt: { $lt: createdAt } },
        { score, createdAt, _id: { $lt: id } },
      ];
    }
  } else {
    Object.assign(filter, newestFirstAfter(cursor));
  }

  const order = sort === 'top' ? { score: -1, createdAt: -1, _id: -1 } : { createdAt: -1, _id: -1 };
  const rows = await MarketPost.find(search ? { $and: [filter, search] } : filter).sort(order).limit(limit + 1).lean();
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  const nextCursor = rows.length > limit && last
    ? encodeCursor(sort === 'top' ? { s: last.score, t: last.createdAt, id: String(last._id) } : { t: last.createdAt, id: String(last._id) })
    : null;
  return { items: await decoratePosts(page, viewer), nextCursor, sort };
}

const LISTING_TYPE_REASON = { renting: 'rentals', leasing: 'leases', selling: 'properties for sale' };

/** Feed search: every word (up to 6) must appear in the title, description, location or size. */
function searchFilter(q) {
  const words = String(q || '').trim().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return null;
  return {
    $and: words.map((word) => {
      const pattern = new RegExp(escapeRegex(word), 'i');
      return { $or: [{ title: pattern }, { body: pattern }, { location: pattern }, { size: pattern }] };
    }),
  };
}

/** Why a post is in someone's For you feed, in words, e.g. "Because you looked at Makati". */
function reasonText(reason, post) {
  if (!reason) return null;
  if (reason.kind === 'location') {
    // Name the part of the address that matched, e.g. "Legaspi Village" rather than "legaspi".
    const word = String(reason.value || '').toLowerCase();
    const part = [post.location, post.title].join(', ').split(/[,·|-]/).map((p) => p.trim()).find((p) => p.toLowerCase().includes(word));
    return `Because you looked at ${part && part.length <= 40 ? part : word.charAt(0).toUpperCase() + word.slice(1)}`;
  }
  if (reason.kind === 'listingType' && LISTING_TYPE_REASON[reason.value]) return `Because you browse ${LISTING_TYPE_REASON[reason.value]}`;
  if (reason.kind === 'author') return `More from ${post.author?.name || 'a host you like'}`;
  if (reason.kind === 'trending') return 'Popular on the Market';
  return null;
}

export { recordActivity };

export async function getPost(viewer, postId) {
  const id = assertId(postId, 'post ID');
  const post = await MarketPost.findOne({ _id: id, status: 'active' }).lean();
  if (!post) throw new MarketError('This post is no longer available.', 404);
  const [decorated] = await decoratePosts([post], viewer);
  if (!decorated) throw new MarketError('This post is no longer available.', 404);
  // Opening a post teaches the member's For you feed; it never blocks or fails the page.
  if (isMember(viewer)) recordActivity(viewer, { kind: 'view', postId: id }).catch(() => {});
  return decorated;
}

export async function listMyPosts(user) {
  const posts = await MarketPost.find({ authorId: marketHostId(user), status: 'active' }).sort({ createdAt: -1 }).limit(100).lean();
  return decoratePosts(posts, user);
}

function readPostFields(body = {}, { partial = false } = {}) {
  const fields = {};
  if (!partial || body.title !== undefined) {
    fields.title = cleanText(body.title, 200, 'Title');
    if (!fields.title) throw new MarketError('Add a title.', 400);
  }
  if (!partial || body.body !== undefined) fields.body = cleanText(body.body, 3000, 'Description');
  if (!partial || body.location !== undefined) fields.location = cleanText(body.location, 160, 'Location');
  if (!partial || body.size !== undefined) fields.size = cleanText(body.size, 60, 'Size');
  if (!partial || body.contactPerson !== undefined) fields.contactPerson = cleanText(body.contactPerson, 160, 'Person to contact');
  if (!partial || body.listingType !== undefined) {
    const listingType = body.listingType == null ? '' : String(body.listingType).trim();
    if (listingType && !LISTING_TYPES.includes(listingType)) throw new MarketError('Listing type must be leasing, renting or selling.', 400);
    fields.listingType = listingType || null;
  }
  return fields;
}

export async function createPost(user, body, files = []) {
  const fields = readPostFields(body);
  if (files.length > MAX_POST_PHOTOS) throw new MarketError(`Add up to ${MAX_POST_PHOTOS} photos.`, 400);
  if (!fields.body && !files.length) throw new MarketError('Add a description or at least one photo.', 400);
  await assertVerifiedHost(marketHostId(user));
  const media = await storeListingPhotos(files, POST_PHOTO_FOLDER);
  const post = await MarketPost.create({ ...fields, media, authorId: marketHostId(user), createdBy: idOf(user) });
  return getPost(user, post._id);
}

async function findOwnPost(user, postId) {
  const id = assertId(postId, 'post ID');
  const post = await MarketPost.findOne({ _id: id, status: 'active' });
  if (!post) throw new MarketError('This post is no longer available.', 404);
  if (String(post.authorId) !== marketHostId(user)) throw new MarketError('You can only change your own posts.', 403);
  return post;
}

export async function updatePost(user, postId, body = {}, files = []) {
  const post = await findOwnPost(user, postId);
  const fields = readPostFields(body, { partial: true });
  const keepIds = parseJsonArray(body.keepMedia, 'keepMedia');
  const keptCount = mergeMedia(post.media, keepIds).length;
  if (keptCount + files.length > MAX_POST_PHOTOS) throw new MarketError(`A post can have up to ${MAX_POST_PHOTOS} photos.`, 400);
  const nextBody = fields.body !== undefined ? fields.body : post.body;
  if (!nextBody && keptCount + files.length === 0) throw new MarketError('Add a description or at least one photo.', 400);
  const added = await storeListingPhotos(files, POST_PHOTO_FOLDER);
  Object.assign(post, fields);
  post.media = mergeMedia(post.media, keepIds, added);
  await post.save();
  return getPost(user, post._id);
}

/** Owners remove posts by archiving them; bookmarks and votes stay but the post leaves every list. */
export async function archivePost(user, postId) {
  const post = await findOwnPost(user, postId);
  post.status = 'archived';
  await post.save();
  return { _id: post._id, status: post.status };
}

/**
 * Sets the caller's vote to 1, -1 or 0 (none). Idempotent: repeating a value changes nothing.
 * The previous vote comes back atomically from the vote document, so concurrent
 * requests keep the post's counters consistent.
 */
export async function votePost(user, postId, rawValue) {
  const id = assertId(postId, 'post ID');
  const value = Number(rawValue);
  if (![1, -1, 0].includes(value)) throw new MarketError('Vote must be 1 (up), -1 (down) or 0 (clear).', 400);
  if (!(await MarketPost.exists({ _id: id, status: 'active' }))) throw new MarketError('This post is no longer available.', 404);

  const userId = idOf(user);
  const key = { postId: id, userId };
  let previous;
  if (value === 0) {
    previous = await MarketVote.findOneAndDelete(key).lean();
  } else {
    const update = { $set: { value } };
    try {
      previous = await MarketVote.findOneAndUpdate(key, update, { upsert: true, returnDocument: 'before', setDefaultsOnInsert: true }).lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      // Two first votes raced and the other one inserted; update that document instead.
      previous = await MarketVote.findOneAndUpdate(key, update, { returnDocument: 'before' }).lean();
    }
  }

  const before = previous?.value || 0;
  const up = (value === 1 ? 1 : 0) - (before === 1 ? 1 : 0);
  const down = (value === -1 ? 1 : 0) - (before === -1 ? 1 : 0);
  const counters = up || down
    ? await MarketPost.findByIdAndUpdate(id, { $inc: { upvoteCount: up, downvoteCount: down, score: up - down } }, { returnDocument: 'after' }).select('upvoteCount downvoteCount score').lean()
    : await MarketPost.findById(id).select('upvoteCount downvoteCount score').lean();
  return {
    postId: id,
    userVote: value,
    upvoteCount: counters?.upvoteCount || 0,
    downvoteCount: counters?.downvoteCount || 0,
    score: counters?.score || 0,
  };
}

/**
 * Saves or removes a bookmark. `desired` true/false sets the state (used when an
 * action is replayed after signing in); undefined toggles it.
 */
export async function setBookmark(user, targetType, targetId, desired) {
  const id = assertId(targetId, `${TARGET_LABEL[targetType] || 'listing'} ID`);
  const key = { userId: idOf(user), targetType, targetId: id };
  const want = desired === undefined ? !(await MarketBookmark.exists(key)) : Boolean(desired);
  if (!want) {
    await MarketBookmark.deleteOne(key);
    return { targetType, targetId: id, bookmarked: false };
  }
  const available = {
    post: () => MarketPost.exists({ _id: id, status: 'active' }),
    stay: () => QuickStay.exists({ _id: id, status: 'active' }),
    home: () => Unit.exists({ _id: id, ...LIVE_HOME }),
    land: () => LandParcel.exists({ _id: id, ...LIVE_LAND }),
    parking: () => ParkingSpace.exists({ _id: id, status: 'available' }),
  }[targetType];
  if (!available || !(await available())) throw new MarketError(`This ${TARGET_LABEL[targetType] || 'listing'} is no longer available.`, 404);
  try {
    await MarketBookmark.updateOne(key, { $setOnInsert: key }, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }
  return { targetType, targetId: id, bookmarked: true };
}

export function parseDesiredBookmark(body = {}) {
  if (body.bookmarked === undefined) return undefined;
  if (typeof body.bookmarked !== 'boolean') throw new MarketError('bookmarked must be true or false.', 400);
  return body.bookmarked;
}

/** The Bookmarks panel: author, title and date added for each saved post or stay still listed. */
export async function listBookmarks(user) {
  const rows = await MarketBookmark.find({ userId: idOf(user) }).sort({ createdAt: -1 }).limit(200).lean();
  const idsOf = (type) => rows.filter((row) => row.targetType === type).map((row) => row.targetId);
  const [posts, stays, homes, lands, parking] = await Promise.all([
    idsOf('post').length ? MarketPost.find({ _id: { $in: idsOf('post') }, status: 'active' }).select('title authorId').lean() : [],
    idsOf('stay').length ? QuickStay.find({ _id: { $in: idsOf('stay') }, status: 'active' }).select('title hostId stayType').lean() : [],
    idsOf('home').length ? Unit.find({ _id: { $in: idsOf('home') }, ...LIVE_HOME }).select('listing.headline property').lean() : [],
    idsOf('land').length ? LandParcel.find({ _id: { $in: idsOf('land') }, ...LIVE_LAND }).select('listing.headline owner').lean() : [],
    idsOf('parking').length ? ParkingSpace.find({ _id: { $in: idsOf('parking') }, status: 'available' }).select('title hostId').lean() : [],
  ]);
  const landlordOf = new Map((homes.length ? await Property.find({ _id: { $in: homes.map((home) => home.property) } }).select('landlord').lean() : [])
    .map((property) => [String(property._id), property.landlord]));
  // Every saved item as { title, ownerId, stayType } keyed by `${type}:${id}`.
  const targets = new Map([
    ...posts.map((post) => [`post:${post._id}`, { title: post.title, ownerId: post.authorId }]),
    ...stays.map((stay) => [`stay:${stay._id}`, { title: stay.title, ownerId: stay.hostId, stayType: stay.stayType }]),
    ...homes.map((home) => [`home:${home._id}`, { title: home.listing?.headline, ownerId: landlordOf.get(String(home.property)) }]),
    ...lands.map((land) => [`land:${land._id}`, { title: land.listing?.headline, ownerId: land.owner }]),
    ...parking.map((space) => [`parking:${space._id}`, { title: space.title, ownerId: space.hostId }]),
  ]);
  const people = await loadProfiles([...targets.values()].map((target) => target.ownerId));
  return rows.flatMap((row) => {
    const target = targets.get(`${row.targetType}:${row.targetId}`);
    if (!target) return [];
    const owner = people.get(String(target.ownerId));
    if (owner?.status !== 'active') return [];
    return [{
      _id: row._id,
      targetType: row.targetType,
      targetId: row.targetId,
      title: target.title || 'Listing',
      authorName: owner.company || displayName(owner),
      stayType: target.stayType,
      createdAt: row.createdAt,
    }];
  });
}
