import crypto from 'node:crypto';
import MarketPost from '../../shared/models/marketPost.model.js';
import MarketVote from '../../shared/models/marketVote.model.js';
import MarketBookmark from '../../shared/models/marketBookmark.model.js';
import MarketConversation from '../../shared/models/marketConversation.model.js';
import MarketActivity from '../../shared/models/marketActivity.model.js';
import StayBookingRequest from '../../shared/models/stayBookingRequest.model.js';
import QuickStay from '../../shared/models/quickStay.model.js';
import Unit from '../../shared/models/unit.model.js';
import ParkingSpace from '../../shared/models/parkingSpace.model.js';
import { LandParcel } from '../../shared/models/land.model.js';
import { MarketError, idOf, isMember, marketHostId, assertId, cleanText } from './market.shared.js';

/**
 * "For you": a personal feed order for each member, ranked by the Python feed service (apps/feed).
 *
 * The API gathers the viewer's signals into an interest profile (places, listing types, hosts),
 * sends it with the candidate posts to FEED_SERVICE_URL/rank, and caches the ranked order so
 * paging stays consistent. Guests and new members get a trending order. If the service is not
 * configured or fails, the same trending order is computed here, so the feed always loads.
 */

const SIGNAL_WINDOW_DAYS = 120;
const HALF_LIFE_DAYS = 30;
const CANDIDATE_POOL = 400;
const SERVICE_TIMEOUT_MS = 1500;
const ORDER_TTL_MS = 15 * 60 * 1000;
const MAX_CACHED_ORDERS = 500;

// How much each kind of signal says about a viewer's interests.
const WEIGHTS = {
  upvote: 2, downvote: -3, bookmark: 3, message: 4, booking: 5, view: 1, search: 1.5,
};
// Listings that aren't posts, mapped to the post listing type they resemble.
const KIND_TYPE = { stay: 'renting', home: 'renting', parking: 'renting', land: 'leasing' };

const orders = new Map();

const decay = (date) => {
  const days = Math.max(0, (Date.now() - new Date(date || Date.now()).getTime()) / 86400000);
  return 0.5 ** (days / HALF_LIFE_DAYS);
};

function emptyProfile() {
  return { locations: {}, listingTypes: {}, authors: {}, seen: [], engaged: [] };
}

function add(map, key, amount) {
  if (!key || !amount) return;
  map[key] = (map[key] || 0) + amount;
}

/** Adds one signal: `weight` scaled by age, spread over the listing's place, type and host. */
function learn(profile, { location, listingType, authorId, weight, at, placeOnly = false }) {
  const amount = weight * decay(at);
  if (amount > 0) add(profile.locations, location?.trim(), amount);
  if (placeOnly) return;
  // Dislikes count fully against a host, and a little against the listing type.
  add(profile.listingTypes, listingType, amount < 0 ? amount / 3 : amount);
  add(profile.authors, authorId ? String(authorId) : '', amount);
}

/** What a stay, home, parking slot or land parcel says about where and whom a member looks at. */
async function describeListings(refs) {
  const ids = (kind) => [...new Set(refs.filter((r) => r.kind === kind).map((r) => String(r.id)))];
  const [stays, homes, parking, land] = await Promise.all([
    ids('stay').length ? QuickStay.find({ _id: { $in: ids('stay') } }).select('location hostId').lean() : [],
    ids('home').length ? Unit.find({ _id: { $in: ids('home') } }).select('property').populate('property', 'address city landlord').lean() : [],
    ids('parking').length ? ParkingSpace.find({ _id: { $in: ids('parking') } }).select('location hostId').lean() : [],
    ids('land').length ? LandParcel.find({ _id: { $in: ids('land') } }).select('owner site').populate('site', 'address city').lean() : [],
  ]);
  const out = new Map();
  for (const s of stays) out.set(`stay:${s._id}`, { location: s.location, authorId: s.hostId });
  for (const h of homes) out.set(`home:${h._id}`, { location: [h.property?.address, h.property?.city].filter(Boolean).join(', '), authorId: h.property?.landlord });
  for (const p of parking) out.set(`parking:${p._id}`, { location: p.location, authorId: p.hostId });
  for (const l of land) out.set(`land:${l._id}`, { location: [l.site?.address, l.site?.city].filter(Boolean).join(', '), authorId: l.owner });
  return out;
}

/** The viewer's interests from votes, bookmarks, messages, bookings, opened posts and searches. */
export async function buildProfile(viewer) {
  const profile = emptyProfile();
  if (!isMember(viewer)) return profile;
  const userId = idOf(viewer);
  const since = new Date(Date.now() - SIGNAL_WINDOW_DAYS * 86400000);

  const [votes, bookmarks, chats, bookings, activity] = await Promise.all([
    MarketVote.find({ userId, updatedAt: { $gte: since } }).select('postId value updatedAt').limit(500).lean(),
    MarketBookmark.find({ userId, createdAt: { $gte: since } }).select('targetType targetId createdAt').limit(500).lean(),
    MarketConversation.find({ inquirerId: userId, lastMessageAt: { $gte: since } })
      .select('postId stayId homeId landId parkingId ownerId lastMessageAt').limit(200).lean(),
    StayBookingRequest.find({ tenantId: userId, createdAt: { $gte: since } }).select('stayId hostId createdAt').limit(200).lean(),
    MarketActivity.find({ userId, createdAt: { $gte: since } }).select('kind postId query createdAt').sort({ createdAt: -1 }).limit(300).lean(),
  ]);

  const postIds = new Set([
    ...votes.map((v) => String(v.postId)),
    ...bookmarks.filter((b) => b.targetType === 'post').map((b) => String(b.targetId)),
    ...chats.filter((c) => c.postId).map((c) => String(c.postId)),
    ...activity.filter((a) => a.postId).map((a) => String(a.postId)),
  ]);
  const posts = new Map((await MarketPost.find({ _id: { $in: [...postIds] } }).select('location listingType authorId').lean())
    .map((p) => [String(p._id), p]));
  const postSignal = (postId, weight, at) => {
    const post = posts.get(String(postId));
    if (post) learn(profile, { location: post.location, listingType: post.listingType, authorId: post.authorId, weight, at });
  };

  const refs = [
    ...bookmarks.filter((b) => b.targetType !== 'post').map((b) => ({ kind: b.targetType, id: b.targetId })),
    ...chats.flatMap((c) => ['stay', 'home', 'land', 'parking'].filter((k) => c[`${k}Id`]).map((k) => ({ kind: k, id: c[`${k}Id`] }))),
    ...bookings.map((b) => ({ kind: 'stay', id: b.stayId })),
  ];
  const listings = refs.length ? await describeListings(refs) : new Map();
  const listingSignal = (kind, id, weight, at, authorId) => {
    const info = listings.get(`${kind}:${id}`);
    if (info) learn(profile, { location: info.location, listingType: KIND_TYPE[kind], authorId: authorId || info.authorId, weight, at });
  };

  for (const v of votes) {
    postSignal(v.postId, v.value > 0 ? WEIGHTS.upvote : WEIGHTS.downvote, v.updatedAt);
    profile.engaged.push(String(v.postId));
  }
  for (const b of bookmarks) {
    if (b.targetType === 'post') {
      postSignal(b.targetId, WEIGHTS.bookmark, b.createdAt);
      profile.engaged.push(String(b.targetId));
    } else listingSignal(b.targetType, b.targetId, WEIGHTS.bookmark, b.createdAt);
  }
  for (const c of chats) {
    if (c.postId) postSignal(c.postId, WEIGHTS.message, c.lastMessageAt);
    for (const kind of ['stay', 'home', 'land', 'parking']) {
      if (c[`${kind}Id`]) listingSignal(kind, c[`${kind}Id`], WEIGHTS.message, c.lastMessageAt, c.ownerId);
    }
  }
  for (const b of bookings) listingSignal('stay', b.stayId, WEIGHTS.booking, b.createdAt, b.hostId);
  for (const a of activity) {
    if (a.kind === 'view' && a.postId) {
      postSignal(a.postId, WEIGHTS.view, a.createdAt);
      profile.seen.push(String(a.postId));
    } else if (a.kind === 'search' && a.query) {
      learn(profile, { location: a.query, weight: WEIGHTS.search, at: a.createdAt, placeOnly: true });
    }
  }
  return profile;
}

async function candidatePool() {
  const fields = 'title location listingType authorId score createdAt media';
  const [recent, top] = await Promise.all([
    MarketPost.find({ status: 'active' }).sort({ createdAt: -1, _id: -1 }).limit(CANDIDATE_POOL).select(fields).lean(),
    MarketPost.find({ status: 'active' }).sort({ score: -1, createdAt: -1 }).limit(CANDIDATE_POOL / 4).select(fields).lean(),
  ]);
  return [...new Map([...recent, ...top].map((p) => [String(p._id), p])).values()];
}

/** Trending order used for guests, and whenever the feed service is unavailable. */
function trendingOrder(posts, viewerKey, seed) {
  const now = Date.now();
  const maxVotes = Math.max(1, ...posts.map((p) => Math.abs(p.score || 0)));
  const jitter = (id) => crypto.createHash('sha256').update(`${seed}:${viewerKey}:${id}`).digest().readUInt32BE(0) / 0xffffffff;
  return posts
    .map((p) => {
      const ageHours = Math.max(0, (now - new Date(p.createdAt).getTime()) / 3600000);
      const fresh = 0.5 ** (ageHours / 72);
      const votes = Math.sign(p.score || 0) * (Math.log1p(Math.abs(p.score || 0)) / Math.log1p(maxVotes));
      return { id: String(p._id), score: 0.55 * fresh + 0.45 * votes + 0.04 * jitter(p._id), reason: votes > 0.5 ? { kind: 'trending' } : null };
    })
    .sort((a, b) => b.score - a.score);
}

async function rankWithService(payload) {
  const url = process.env.FEED_SERVICE_URL;
  if (!url) return null;
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/rank`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.FEED_SERVICE_TOKEN ? { Authorization: `Bearer ${process.env.FEED_SERVICE_TOKEN}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`feed service answered ${res.status}`);
    const body = await res.json();
    return Array.isArray(body.items) ? body : null;
  } catch (error) {
    console.warn(`[market] For you ranking fell back to trending: ${error.message}`);
    return null;
  }
}

function remember(key, value) {
  orders.set(key, { ...value, expires: Date.now() + ORDER_TTL_MS });
  if (orders.size > MAX_CACHED_ORDERS) {
    const now = Date.now();
    for (const [k, v] of orders) if (v.expires < now || orders.size > MAX_CACHED_ORDERS) orders.delete(k);
  }
}

/** A new ranked order for this viewer: [{ id, reason }] plus where it came from. */
async function computeOrder(viewer) {
  const viewerKey = isMember(viewer) ? idOf(viewer) : 'guest';
  const seed = new Date().toISOString().slice(0, 10);
  const [profile, pool] = await Promise.all([buildProfile(viewer), candidatePool()]);
  // A host's own posts are never recommended back to them.
  const ownAuthor = marketHostId(viewer) || idOf(viewer);
  const posts = pool.filter((p) => !ownAuthor || String(p.authorId) !== ownAuthor);
  const personalized = Object.keys(profile.locations).length + Object.keys(profile.listingTypes).length + Object.keys(profile.authors).length > 0;

  const service = await rankWithService({
    viewer: viewerKey,
    seed,
    profile,
    candidates: posts.map((p) => ({
      id: String(p._id), authorId: String(p.authorId), title: p.title || '', location: p.location || '',
      listingType: p.listingType || null, score: p.score || 0, createdAt: p.createdAt, hasMedia: Boolean(p.media?.length),
    })),
  });
  if (service) return { items: service.items.map(({ id, reason }) => ({ id, reason })), personalized: service.personalized, engine: service.version };
  return { items: trendingOrder(posts, viewerKey, seed).map(({ id, reason }) => ({ id, reason })), personalized: false, fellBack: personalized, engine: 'trending-fallback' };
}

/**
 * One page of the For you feed. The first page ranks afresh; later pages read the same cached
 * order through the cursor ({ r: order id, o: offset }), so posts don't repeat or go missing.
 */
export async function forYouPage(viewer, cursor, limit) {
  const viewerKey = isMember(viewer) ? idOf(viewer) : 'guest';
  let orderId = cursor?.r;
  let offset = 0;
  if (cursor) {
    offset = Number(cursor.o);
    if (!Number.isInteger(offset) || offset < 0 || typeof orderId !== 'string') throw new MarketError('Invalid page cursor.', 400);
  }
  let order = orderId ? orders.get(orderId) : null;
  if (!order || order.viewer !== viewerKey || order.expires < Date.now()) {
    orderId = crypto.randomUUID();
    order = { ...(await computeOrder(viewer)), viewer: viewerKey };
    remember(orderId, order);
  }
  const slice = order.items.slice(offset, offset + limit);
  const rows = await MarketPost.find({ _id: { $in: slice.map((s) => s.id) }, status: 'active' }).lean();
  const byId = new Map(rows.map((r) => [String(r._id), r]));
  const page = slice.filter((s) => byId.has(s.id)).map((s) => ({ post: byId.get(s.id), reason: s.reason }));
  const next = offset + limit < order.items.length ? { r: orderId, o: offset + limit } : null;
  return { page, next, personalized: order.personalized, engine: order.engine };
}

/** Records a post a member opened, or a place they searched. One row per post or search text. */
export async function recordActivity(viewer, body = {}) {
  if (!isMember(viewer)) return { recorded: false };
  const userId = idOf(viewer);
  if (body.kind === 'view') {
    const postId = assertId(body.postId, 'post');
    await MarketActivity.updateOne({ userId, kind: 'view', postId }, { $set: { createdAt: new Date() } }, { upsert: true });
    return { recorded: true };
  }
  if (body.kind === 'search') {
    const query = cleanText(body.query, 100, 'Search')?.toLowerCase();
    if (!query || query.length < 3) return { recorded: false };
    await MarketActivity.updateOne({ userId, kind: 'search', query }, { $set: { createdAt: new Date() } }, { upsert: true });
    return { recorded: true };
  }
  throw new MarketError('Activity kind must be view or search.', 400);
}

/** Lets tests start from a clean slate. */
export function clearCachedOrders() {
  orders.clear();
}
