import mongoose from 'mongoose';
import MarketConversation from '../../shared/models/marketConversation.model.js';
import MarketMessage from '../../shared/models/marketMessage.model.js';
import MarketAutoReply from '../../shared/models/marketAutoReply.model.js';
import MarketPost from '../../shared/models/marketPost.model.js';
import QuickStay from '../../shared/models/quickStay.model.js';
import User from '../../shared/models/user.model.js';
import Unit from '../../shared/models/unit.model.js';
import HomeInquiry from '../../shared/models/homeInquiry.model.js';
import { LandParcel } from '../../shared/models/land.model.js';
import ParkingSpace from '../../shared/models/parkingSpace.model.js';
import { findLiveHome } from '../homes/homes.service.js';
import { getRenterConversation, sendAsRenter, sendHomeInquiry } from '../homes/homeInquiries.service.js';
import { findLive as findLiveLand, sendInquiry as sendLandInquiry } from '../listings/listings.service.js';
import { createNotification } from '../../shared/services/notification.service.js';
import { notifyLive } from '../../shared/services/liveEvents.js';
import { uploadMarketImageToCloudinary, getPrivatePaymentAssetUrl } from '../../shared/config/cloudinary.js';
import {
  MarketError, idOf, isHost, marketHostId, assertId, cleanText, publicProfile, loadProfiles, displayName, assertImageFile,
} from './market.shared.js';

const MESSAGE_MAX = 2000;
const PREVIEW_MAX = 140;
const MESSAGE_PAGE = 100;
const CHAT_PHOTO_FOLDER = 'jptl_market_chat';
export const DEFAULT_AUTO_REPLY = "Thanks for reaching out! I'll review your inquiry and get back to you shortly.";

const previewOf = (text, hasImage) => (text ? text.replace(/\s+/g, ' ').slice(0, PREVIEW_MAX) : hasImage ? 'Sent a photo' : '');

async function loadContext({ postId, stayId, homeId, landId, parkingId }) {
  if ([postId, stayId, homeId, landId, parkingId].filter(Boolean).length > 1) throw new MarketError('Ask about one listing at a time.', 400);
  if (parkingId) {
    const space = await ParkingSpace.findOne({ _id: assertId(parkingId, 'parking ID'), status: 'available' }).select('hostId title').lean();
    if (!space) throw new MarketError('This parking space is no longer available.', 404);
    return { contextType: 'parking', contextId: space._id, ownerId: space.hostId, title: space.title };
  }
  if (homeId) {
    const { unit, owner } = await findLiveHome(assertId(homeId, 'home ID'));
    return { contextType: 'home', contextId: unit._id, ownerId: owner._id, title: unit.listing?.headline || 'Home for rent' };
  }
  if (landId) {
    const { parcel } = await findLiveLand(assertId(landId, 'land ID'));
    return { contextType: 'land', contextId: parcel._id, ownerId: parcel.owner, title: parcel.listing?.headline || 'Land for lease', parcel };
  }
  if (postId) {
    const post = await MarketPost.findOne({ _id: assertId(postId, 'post ID'), status: 'active' }).select('authorId title').lean();
    if (!post) throw new MarketError('This post is no longer available.', 404);
    return { contextType: 'post', contextId: post._id, ownerId: post.authorId, title: post.title };
  }
  if (stayId) {
    const stay = await QuickStay.findOne({ _id: assertId(stayId, 'stay ID'), status: 'active' }).select('hostId title').lean();
    if (!stay) throw new MarketError('This stay is no longer available.', 404);
    return { contextType: 'stay', contextId: stay._id, ownerId: stay.hostId, title: stay.title };
  }
  throw new MarketError('Choose the post or stay you are asking about.', 400);
}

/**
 * Who is looking: their own id, and the host they act for (themselves for a host, their landlord
 * for a property manager, null otherwise). A property manager works the landlord's side of threads.
 */
const viewerOf = (user) => ({ userId: idOf(user), hostId: marketHostId(user) });
const sideOf = (conversation, viewer) => (viewer.hostId && String(conversation.ownerId) === viewer.hostId ? 'owner' : 'inquirer');

/** Loads a conversation the caller takes part in (directly, or as the host's team); anyone else gets a 404. */
async function findConversation(viewer, conversationId) {
  const id = assertId(conversationId, 'conversation ID');
  const conversation = await MarketConversation.findById(id).select('+homeInquiryKey').lean();
  // Rental threads belong to the renter here; the landlord's side is their Messages inbox.
  if (conversation?.contextType === 'home' && String(conversation.inquirerId) !== viewer.userId) throw new MarketError('Conversation not found.', 404);
  const asInquirer = conversation && String(conversation.inquirerId) === viewer.userId;
  const asOwner = conversation && viewer.hostId && String(conversation.ownerId) === viewer.hostId;
  if (!asInquirer && !asOwner) throw new MarketError('Conversation not found.', 404);
  return conversation;
}

/* Rentals: the thread is the landlord's HomeInquiry, reached through the renter's private key. */
const homeInquiryIdOf = (key) => (key ? key.split('.')[0] : null);

/** Unread replies, last message and preview of each rental thread, from its HomeInquiry. */
async function homeStates(conversations) {
  const withKey = conversations.filter((c) => c.contextType === 'home' && c.homeInquiryKey);
  if (!withKey.length) return new Map();
  const inquiries = await HomeInquiry.find({ _id: { $in: withKey.map((c) => homeInquiryIdOf(c.homeInquiryKey)) } }).select('messages renterSeenAt lastMessageAt').lean();
  const byId = new Map(inquiries.map((inquiry) => [String(inquiry._id), inquiry]));
  return new Map(withKey.map((c) => {
    const inquiry = byId.get(homeInquiryIdOf(c.homeInquiryKey));
    if (!inquiry) return [String(c._id), { unread: 0, gone: true }];
    const last = inquiry.messages[inquiry.messages.length - 1];
    const unread = inquiry.messages.filter((m) => m.from === 'owner' && m.createdAt > inquiry.renterSeenAt).length;
    return [String(c._id), { unread, lastMessageAt: inquiry.lastMessageAt, preview: previewOf(last?.body || '', false) }];
  }));
}

const unreadFieldFor = (conversation, viewer) => (sideOf(conversation, viewer) === 'owner' ? 'ownerUnreadCount' : 'inquirerUnreadCount');

async function unreadTotal(viewer) {
  const me = new mongoose.Types.ObjectId(viewer.userId);
  const [row] = await MarketConversation.aggregate([
    { $match: { inquirerId: me } },
    { $group: { _id: null, total: { $sum: '$inquirerUnreadCount' } } },
  ]);
  let total = row?.total || 0;
  const homeThreads = await MarketConversation.find({ inquirerId: me, contextType: 'home', homeInquiryKey: { $ne: '' } }).select('+homeInquiryKey contextType').lean();
  for (const state of (await homeStates(homeThreads)).values()) total += state.unread || 0;
  if (viewer.hostId) {
    const [owned] = await MarketConversation.aggregate([
      { $match: { ownerId: new mongoose.Types.ObjectId(viewer.hostId) } },
      { $group: { _id: null, total: { $sum: '$ownerUnreadCount' } } },
    ]);
    total += owned?.total || 0;
  }
  return total;
}

const contextIdOf = (c) => c.postId || c.stayId || c.homeId || c.landId || c.parkingId;

async function loadContexts(conversations) {
  const ids = (key) => conversations.filter((c) => c[key]).map((c) => c[key]);
  const [posts, stays, homes, lands, parking] = await Promise.all([
    ids('postId').length ? MarketPost.find({ _id: { $in: ids('postId') } }).select('title media status').lean() : [],
    ids('stayId').length ? QuickStay.find({ _id: { $in: ids('stayId') } }).select('title media status').lean() : [],
    ids('homeId').length ? Unit.find({ _id: { $in: ids('homeId') } }).select('listing status tenant').lean() : [],
    ids('landId').length ? LandParcel.find({ _id: { $in: ids('landId') } }).select('listing status').lean() : [],
    ids('parkingId').length ? ParkingSpace.find({ _id: { $in: ids('parkingId') } }).select('title media status').lean() : [],
  ]);
  // Rentals and land use their listing headline and photos; "available" mirrors the public pages.
  const asContext = (item, live) => ({ _id: item._id, title: item.listing?.headline, media: (item.listing?.photos || []).map((photo) => ({ url: photo.url })), status: live ? 'active' : 'gone' });
  return new Map([
    ...posts, ...stays,
    ...parking.map((space) => ({ ...space, status: space.status === 'available' ? 'active' : 'gone' })),
    ...homes.map((home) => asContext(home, home.listing?.published && home.status === 'vacant' && !home.tenant)),
    ...lands.map((land) => asContext(land, land.listing?.published && land.status === 'active')),
  ].map((item) => [String(item._id), item]));
}

function serializeConversation(conversation, viewer, { people, contexts }) {
  const role = sideOf(conversation, viewer);
  const counterpartId = role === 'owner' ? conversation.inquirerId : conversation.ownerId;
  const contextId = contextIdOf(conversation);
  const context = contexts.get(String(contextId));
  return {
    _id: conversation._id,
    role,
    contextType: conversation.contextType,
    context: {
      _id: contextId,
      title: context?.title || conversation.contextTitle || 'Listing',
      thumbnailUrl: context?.media?.[0]?.url || '',
      available: context?.status === 'active',
    },
    counterpart: publicProfile(people.get(String(counterpartId))),
    lastMessageAt: conversation.lastMessageAt,
    lastMessagePreview: conversation.lastMessagePreview || '',
    unreadCount: role === 'owner' ? conversation.ownerUnreadCount || 0 : conversation.inquirerUnreadCount || 0,
    createdAt: conversation.createdAt,
  };
}

async function describeConversations(conversations, viewer) {
  const [people, contexts, homes] = await Promise.all([
    loadProfiles(conversations.flatMap((c) => [c.inquirerId, c.ownerId])),
    loadContexts(conversations),
    homeStates(conversations),
  ]);
  return conversations.map((conversation) => {
    const described = serializeConversation(conversation, viewer, { people, contexts });
    const home = homes.get(String(conversation._id));
    return home && !home.gone ? { ...described, unreadCount: home.unread, lastMessageAt: home.lastMessageAt, lastMessagePreview: home.preview } : described;
  });
}

/**
 * isMine means "from my side of the thread", so a landlord and their property manager share a side.
 * senderLabel names who wrote a host-side message when that isn't obvious: a property manager's
 * replies always carry their name and the host's company; the host's own replies are named only
 * for their team.
 */
async function serializeMessage(message, conversation, viewer, people = new Map()) {
  let imageUrl = message.imageUrl || '';
  if (message.imagePrivate && message.imagePublicId) {
    imageUrl = (await getPrivatePaymentAssetUrl(message.imagePublicId, message.imageFormat || 'jpg', 'image')) || imageUrl;
  }
  const senderId = String(message.senderId);
  const fromOwnerSide = senderId !== String(conversation.inquirerId);
  const viewerSide = sideOf(conversation, viewer);
  let senderLabel = '';
  if (fromOwnerSide && !message.isAutomated && senderId !== viewer.userId) {
    const sender = people.get(senderId);
    const host = people.get(String(conversation.ownerId));
    if (senderId !== String(conversation.ownerId)) senderLabel = [displayName(sender), host?.company || displayName(host)].filter(Boolean).join(' · ');
    else if (viewerSide === 'owner') senderLabel = displayName(sender);
  }
  return {
    _id: message._id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    isMine: (fromOwnerSide ? 'owner' : 'inquirer') === viewerSide,
    senderLabel,
    text: message.text || '',
    imageUrl,
    isAutomated: Boolean(message.isAutomated),
    createdAt: message.createdAt,
  };
}

/** Inquiry threads for the caller, newest activity first, with their unread counts. */
export async function listConversations(user) {
  const viewer = viewerOf(user);
  const conversations = await MarketConversation.find({
    $or: [
      { inquirerId: viewer.userId },
      // A host (and their property managers) only see a thread once the inquirer has written something.
      // Rental threads are answered in the landlord's Messages (home inquiries), not here.
      ...(viewer.hostId ? [{ ownerId: viewer.hostId, lastMessageAt: { $ne: null }, contextType: { $ne: 'home' } }] : []),
    ],
  }).select('+homeInquiryKey').sort({ lastMessageAt: -1, updatedAt: -1 }).limit(100).lean();
  return { conversations: await describeConversations(conversations, viewer), unreadTotal: await unreadTotal(viewer) };
}

/**
 * Opens (or returns) the caller's inquiry thread about a post or stay, optionally with a first message.
 * The host of the listing is the other participant.
 */
export async function startConversation(user, body = {}) {
  const viewer = viewerOf(user);
  const userId = viewer.userId;
  const context = await loadContext(body);
  if (String(context.ownerId) === userId || String(context.ownerId) === viewer.hostId) throw new MarketError('This is your own listing.', 400);
  const owner = await User.findById(context.ownerId).select('status').lean();
  if (owner?.status !== 'active') throw new MarketError('This host is not available.', 404);
  const initialMessage = cleanText(body.initialMessage, MESSAGE_MAX, 'Message');

  const threadKey = `${context.contextType}:${context.contextId}:${userId}`;
  const fields = {
    threadKey,
    contextType: context.contextType,
    postId: context.contextType === 'post' ? context.contextId : null,
    stayId: context.contextType === 'stay' ? context.contextId : null,
    homeId: context.contextType === 'home' ? context.contextId : null,
    landId: context.contextType === 'land' ? context.contextId : null,
    parkingId: context.contextType === 'parking' ? context.contextId : null,
    contextTitle: context.title,
    inquirerId: userId,
    ownerId: context.ownerId,
  };
  let conversation;
  try {
    conversation = await MarketConversation.findOneAndUpdate({ threadKey }, { $setOnInsert: fields }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).select('+homeInquiryKey').lean();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    conversation = await MarketConversation.findOne({ threadKey }).select('+homeInquiryKey').lean();
  }

  let message = null;
  if (initialMessage) message = await postMessage(user, conversation, { text: initialMessage });
  const fresh = await MarketConversation.findById(conversation._id).select('+homeInquiryKey').lean();
  const [described] = await describeConversations([fresh], viewer);
  return { conversation: described, message };
}

/** Messages in a thread, oldest first. `after` (ISO time) returns only newer messages, for polling. */
export async function getMessages(user, conversationId, query = {}) {
  const viewer = viewerOf(user);
  const conversation = await findConversation(viewer, conversationId);
  if (conversation.contextType === 'home') {
    const messages = conversation.homeInquiryKey ? await homeMessages(conversation) : [];
    const [described] = await describeConversations([conversation], viewer);
    return { conversation: described, messages, unreadTotal: await unreadTotal(viewer) };
  }
  const filter = { conversationId: conversation._id };
  if (query.after) {
    const after = new Date(String(query.after));
    if (Number.isNaN(after.getTime())) throw new MarketError('after must be a date and time.', 400);
    // $gte so messages sharing the last timestamp aren't skipped; the client drops ones it already has.
    filter.createdAt = { $gte: after };
  }
  const newestFirst = await MarketMessage.find(filter).sort({ createdAt: -1, _id: -1 }).limit(MESSAGE_PAGE).lean();
  const people = await loadProfiles([...newestFirst.map((message) => message.senderId), conversation.ownerId]);
  const messages = await Promise.all(newestFirst.reverse().map((message) => serializeMessage(message, conversation, viewer, people)));
  const [described] = await describeConversations([conversation], viewer);
  return { conversation: described, messages, unreadTotal: await unreadTotal(viewer) };
}

/** Sends a message. Photos are for host accounts only; tenants can send text. */
export async function sendMessage(user, conversationId, body = {}, file = null) {
  const conversation = await findConversation(viewerOf(user), conversationId);
  return postMessage(user, conversation, { text: body.text, file });
}

async function postMessage(user, conversation, { text: rawText, file = null }) {
  const viewer = viewerOf(user);
  const userId = viewer.userId;
  const text = cleanText(rawText, MESSAGE_MAX, 'Message');
  if (!text && !file) throw new MarketError('Write a message first.', 400);
  if (conversation.contextType === 'home') return postHomeMessage(user, conversation, text, file);

  let image = null;
  if (file) {
    if (!isHost(user)) throw new MarketError('Only hosts and their property managers can send photos in Market chat.', 403);
    assertImageFile(file);
    const uploaded = await uploadMarketImageToCloudinary(file.buffer, file.originalname, { folder: CHAT_PHOTO_FOLDER, privateAsset: true });
    image = {
      imageUrl: uploaded.isSimulated ? uploaded.secure_url : '',
      imagePublicId: uploaded.public_id || '',
      imageFormat: uploaded.format || '',
      imagePrivate: !uploaded.isSimulated,
    };
  }

  const recipientIsOwner = sideOf(conversation, viewer) === 'inquirer';
  if (recipientIsOwner) {
    const owner = await User.findById(conversation.ownerId).select('status').lean();
    if (owner?.status !== 'active') throw new MarketError('This host is not available.', 409);
  }

  const message = await MarketMessage.create({ conversationId: conversation._id, senderId: userId, text, ...(image || {}) });
  const recipientField = recipientIsOwner ? 'ownerUnreadCount' : 'inquirerUnreadCount';
  const before = await MarketConversation.findByIdAndUpdate(
    conversation._id,
    { $set: { lastMessageAt: message.createdAt, lastMessagePreview: previewOf(text, Boolean(image)) }, $inc: { [recipientField]: 1 } },
    { returnDocument: 'before' },
  ).lean();

  // One notification per unread burst: only when the recipient had nothing unread in this thread.
  if (before && !before[recipientField]) {
    const sender = await User.findById(userId).select('firstName lastName').lean();
    await createNotification({
      userId: recipientIsOwner ? conversation.ownerId : conversation.inquirerId,
      title: recipientIsOwner ? `New inquiry about "${conversation.contextTitle}"` : `${displayName(sender)} replied about "${conversation.contextTitle}"`,
      body: previewOf(text, Boolean(image)),
      refModel: 'MarketConversation',
      refId: conversation._id,
    });
  }

  if (recipientIsOwner && conversation.contextType === 'land') await recordLandLead(user, conversation, text);
  if (recipientIsOwner) await sendAutoReplyIfDue(conversation);
  notifyLive([conversation.inquirerId, conversation.ownerId, userId], { kind: 'market_chat', conversationId: String(conversation._id) });
  const people = await loadProfiles([userId, conversation.ownerId]);
  return serializeMessage(message.toObject(), conversation, viewer, people);
}

/**
 * The host's auto-reply answers an inquirer's message once per thread, and only while the host
 * hasn't written in the thread personally. It counts as unread for the inquirer and leaves the
 * host's own unread count alone: the thread stays unread for the host until they open it.
 */
async function sendAutoReplyIfDue(conversation) {
  const config = await MarketAutoReply.findOne({ hostId: conversation.ownerId, enabled: true }).lean();
  const text = config?.message?.trim();
  if (!text) return;
  // Anyone on the host side (the host or a property manager) replying in person stops the auto-reply.
  if (await MarketMessage.exists({ conversationId: conversation._id, senderId: { $ne: conversation.inquirerId }, isAutomated: false })) return;
  const claimed = await MarketConversation.findOneAndUpdate(
    { _id: conversation._id, autoReplySent: false },
    { $set: { autoReplySent: true } },
    { returnDocument: 'after' },
  ).lean();
  if (!claimed) return;
  const reply = await MarketMessage.create({ conversationId: conversation._id, senderId: conversation.ownerId, text, isAutomated: true });
  await MarketConversation.updateOne(
    { _id: conversation._id },
    { $set: { lastMessageAt: reply.createdAt, lastMessagePreview: previewOf(text, false) }, $inc: { inquirerUnreadCount: 1 } },
  );
  notifyLive([conversation.inquirerId, conversation.ownerId], { kind: 'market_chat', conversationId: String(conversation._id) });
}

/** Clears the caller's unread count. Called only when the caller opens the thread. */
export async function markRead(user, conversationId) {
  const viewer = viewerOf(user);
  const conversation = await findConversation(viewer, conversationId);
  if (conversation.contextType === 'home') {
    if (conversation.homeInquiryKey) await getRenterConversation(conversation.homeInquiryKey); // marks the landlord's replies seen
    return { conversationId: conversation._id, unreadCount: 0, unreadTotal: await unreadTotal(viewer) };
  }
  await MarketConversation.updateOne({ _id: conversation._id }, { $set: { [unreadFieldFor(conversation, viewer)]: 0 } });
  return { conversationId: conversation._id, unreadCount: 0, unreadTotal: await unreadTotal(viewer) };
}

export async function getAutoReply(user) {
  const config = await MarketAutoReply.findOne({ hostId: marketHostId(user) }).lean();
  return { enabled: Boolean(config?.enabled), message: config?.message || DEFAULT_AUTO_REPLY, updatedAt: config?.updatedAt || null };
}

export async function saveAutoReply(user, body = {}) {
  if (typeof body.enabled !== 'boolean') throw new MarketError('enabled must be true or false.', 400);
  const message = cleanText(body.message, 500, 'Auto-reply message');
  if (body.enabled && !message) throw new MarketError('Write the auto-reply message before turning it on.', 400);
  const config = await MarketAutoReply.findOneAndUpdate(
    { hostId: marketHostId(user) },
    { $set: { enabled: body.enabled, message } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
  return { enabled: config.enabled, message: config.message, updatedAt: config.updatedAt };
}

/* ---------- Rentals (home inquiries) and land leads ---------- */

/** The renter's view of a rental thread. Reading it also marks the landlord's replies seen. */
async function homeMessages(conversation) {
  let thread;
  try {
    thread = await getRenterConversation(conversation.homeInquiryKey);
  } catch (error) {
    if (error?.statusCode !== 404) throw error;
    // The landlord deleted the inquiry: the next message starts a new one.
    await MarketConversation.updateOne({ _id: conversation._id }, { $set: { homeInquiryKey: '' } });
    return [];
  }
  return thread.messages.map((message) => ({
    _id: message.id,
    conversationId: conversation._id,
    isMine: message.mine,
    senderLabel: message.mine ? '' : thread.listedBy,
    text: message.body,
    imageUrl: '',
    isAutomated: false,
    createdAt: message.createdAt,
  }));
}

/**
 * A renter writing about a home. The first message opens a home inquiry for the landlord (their
 * Messages inbox, with the usual notification and email); later ones continue that conversation.
 */
async function postHomeMessage(user, conversation, text, file) {
  if (file) throw new MarketError('Photos can’t be sent in rental inquiries.', 400);
  let key = conversation.homeInquiryKey;
  if (key) {
    await sendAsRenter(key, { body: text });
  } else {
    const account = await User.findById(idOf(user)).select('firstName lastName email phone').lean();
    ({ key } = await sendHomeInquiry(String(conversation.homeId), { name: displayName(account), email: account.email, phone: account.phone || '', message: text }));
    await MarketConversation.updateOne({ _id: conversation._id }, { $set: { homeInquiryKey: key } });
  }
  await MarketConversation.updateOne({ _id: conversation._id }, { $set: { lastMessageAt: new Date(), lastMessagePreview: previewOf(text, false) } });
  const messages = await homeMessages({ ...conversation, homeInquiryKey: key });
  return messages[messages.length - 1];
}

/** First message about a land parcel: also files a lead in the owner's land inquiries (stage "new"). */
async function recordLandLead(user, conversation, text) {
  const claimed = await MarketConversation.findOneAndUpdate({ _id: conversation._id, leadRecorded: false }, { $set: { leadRecorded: true } }).lean();
  if (!claimed) return;
  const account = await User.findById(idOf(user)).select('firstName lastName email phone company').lean();
  try {
    await sendLandInquiry(String(conversation.landId), {
      companyName: account.company || displayName(account),
      contactName: displayName(account),
      email: account.email,
      phone: account.phone || '',
      message: `${text}\n\n(Sent from the JPTL Market. Reply in your Market messages.)`,
    });
  } catch (error) {
    // The chat message is already sent; a missing lead must not look like a failed message.
    console.error('[market] Could not record the land inquiry:', error.message);
    await MarketConversation.updateOne({ _id: conversation._id }, { $set: { leadRecorded: false } });
  }
}
