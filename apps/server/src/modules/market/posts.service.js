import MarketPost, { LISTING_TYPES } from '../../shared/models/marketPost.model.js';
import MarketVote from '../../shared/models/marketVote.model.js';
import MarketBookmark from '../../shared/models/marketBookmark.model.js';
import QuickStay from '../../shared/models/quickStay.model.js';
import {
  MarketError, idOf, isMember, marketHostId, assertId, cleanText, publicProfile, loadProfiles, displayName,
  parseJsonArray, storeListingPhotos, mergeMedia, serializeMedia, encodeCursor, decodeCursor,
  newestFirstAfter, pageLimit,
} from './market.shared.js';

const FEED_PAGE_SIZE = 10;
export const MAX_POST_PHOTOS = 6;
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

/** Public feed. sort=new (default) or top. Cursor pagination; nextCursor is null on the last page. */
export async function listFeed(viewer, query = {}) {
  const sort = query.sort === 'top' ? 'top' : 'new';
  const limit = pageLimit(query.limit, FEED_PAGE_SIZE, 30);
  const cursor = decodeCursor(query.cursor);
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
  const rows = await MarketPost.find(filter).sort(order).limit(limit + 1).lean();
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  const nextCursor = rows.length > limit && last
    ? encodeCursor(sort === 'top' ? { s: last.score, t: last.createdAt, id: String(last._id) } : { t: last.createdAt, id: String(last._id) })
    : null;
  return { items: await decoratePosts(page, viewer), nextCursor, sort };
}

export async function getPost(viewer, postId) {
  const id = assertId(postId, 'post ID');
  const post = await MarketPost.findOne({ _id: id, status: 'active' }).lean();
  if (!post) throw new MarketError('This post is no longer available.', 404);
  const [decorated] = await decoratePosts([post], viewer);
  if (!decorated) throw new MarketError('This post is no longer available.', 404);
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
  const id = assertId(targetId, targetType === 'stay' ? 'stay ID' : 'post ID');
  const key = { userId: idOf(user), targetType, targetId: id };
  const want = desired === undefined ? !(await MarketBookmark.exists(key)) : Boolean(desired);
  if (!want) {
    await MarketBookmark.deleteOne(key);
    return { targetType, targetId: id, bookmarked: false };
  }
  const available = targetType === 'post'
    ? await MarketPost.exists({ _id: id, status: 'active' })
    : await QuickStay.exists({ _id: id, status: 'active' });
  if (!available) throw new MarketError(`This ${targetType === 'post' ? 'post' : 'stay'} is no longer available.`, 404);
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
  const postIds = rows.filter((row) => row.targetType === 'post').map((row) => row.targetId);
  const stayIds = rows.filter((row) => row.targetType === 'stay').map((row) => row.targetId);
  const [posts, stays] = await Promise.all([
    postIds.length ? MarketPost.find({ _id: { $in: postIds }, status: 'active' }).select('title authorId').lean() : [],
    stayIds.length ? QuickStay.find({ _id: { $in: stayIds }, status: 'active' }).select('title hostId stayType').lean() : [],
  ]);
  const postById = new Map(posts.map((post) => [String(post._id), post]));
  const stayById = new Map(stays.map((stay) => [String(stay._id), stay]));
  const people = await loadProfiles([...posts.map((post) => post.authorId), ...stays.map((stay) => stay.hostId)]);
  return rows.flatMap((row) => {
    const target = row.targetType === 'post' ? postById.get(String(row.targetId)) : stayById.get(String(row.targetId));
    if (!target) return [];
    const owner = people.get(String(row.targetType === 'post' ? target.authorId : target.hostId));
    if (owner?.status !== 'active') return [];
    return [{
      _id: row._id,
      targetType: row.targetType,
      targetId: row.targetId,
      title: target.title,
      authorName: displayName(owner),
      stayType: row.targetType === 'stay' ? target.stayType : undefined,
      createdAt: row.createdAt,
    }];
  });
}
