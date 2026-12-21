import mongoose from 'mongoose';
import MarketConversation from '../../shared/models/marketConversation.model.js';
import MarketMessage from '../../shared/models/marketMessage.model.js';
import MarketAutoReply from '../../shared/models/marketAutoReply.model.js';
import MarketPost from '../../shared/models/marketPost.model.js';
import QuickStay from '../../shared/models/quickStay.model.js';
import User from '../../shared/models/user.model.js';
import { createNotification } from '../../shared/services/notification.service.js';
import { uploadMarketImageToCloudinary, getPrivatePaymentAssetUrl } from '../../shared/config/cloudinary.js';
import {
  MarketError, HOST_ROLES, idOf, assertId, cleanText, publicProfile, loadProfiles, displayName, assertImageFile,
} from './market.shared.js';

const MESSAGE_MAX = 2000;
const PREVIEW_MAX = 140;
const MESSAGE_PAGE = 100;
const CHAT_PHOTO_FOLDER = 'jptl_market_chat';
export const DEFAULT_AUTO_REPLY = "Thanks for reaching out! I'll review your inquiry and get back to you shortly.";

const previewOf = (text, hasImage) => (text ? text.replace(/\s+/g, ' ').slice(0, PREVIEW_MAX) : hasImage ? 'Sent a photo' : '');

async function loadContext({ postId, stayId }) {
  if (postId && stayId) throw new MarketError('Ask about one post or one stay at a time.', 400);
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

/** Loads a conversation the caller takes part in; anyone else gets a 404. */
async function findConversation(user, conversationId) {
  const id = assertId(conversationId, 'conversation ID');
  const conversation = await MarketConversation.findById(id).lean();
  const userId = idOf(user);
  if (!conversation || (String(conversation.inquirerId) !== userId && String(conversation.ownerId) !== userId)) {
    throw new MarketError('Conversation not found.', 404);
  }
  return conversation;
}

const unreadFieldFor = (conversation, userId) => (String(conversation.ownerId) === userId ? 'ownerUnreadCount' : 'inquirerUnreadCount');

async function unreadTotal(userId) {
  const id = new mongoose.Types.ObjectId(userId);
  const [row] = await MarketConversation.aggregate([
    { $match: { $or: [{ ownerId: id }, { inquirerId: id }] } },
    { $group: { _id: null, total: { $sum: { $cond: [{ $eq: ['$ownerId', id] }, '$ownerUnreadCount', '$inquirerUnreadCount'] } } } },
  ]);
  return row?.total || 0;
}

async function loadContexts(conversations) {
  const postIds = conversations.filter((c) => c.postId).map((c) => c.postId);
  const stayIds = conversations.filter((c) => c.stayId).map((c) => c.stayId);
  const [posts, stays] = await Promise.all([
    postIds.length ? MarketPost.find({ _id: { $in: postIds } }).select('title media status').lean() : [],
    stayIds.length ? QuickStay.find({ _id: { $in: stayIds } }).select('title media status').lean() : [],
  ]);
  return new Map([...posts, ...stays].map((item) => [String(item._id), item]));
}

function serializeConversation(conversation, userId, { people, contexts }) {
  const role = String(conversation.ownerId) === userId ? 'owner' : 'inquirer';
  const counterpartId = role === 'owner' ? conversation.inquirerId : conversation.ownerId;
  const contextId = conversation.contextType === 'post' ? conversation.postId : conversation.stayId;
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

async function describeConversations(conversations, userId) {
  const [people, contexts] = await Promise.all([
    loadProfiles(conversations.flatMap((c) => [c.inquirerId, c.ownerId])),
    loadContexts(conversations),
  ]);
  return conversations.map((conversation) => serializeConversation(conversation, userId, { people, contexts }));
}

async function serializeMessage(message, userId) {
  let imageUrl = message.imageUrl || '';
  if (message.imagePrivate && message.imagePublicId) {
    imageUrl = (await getPrivatePaymentAssetUrl(message.imagePublicId, message.imageFormat || 'jpg', 'image')) || imageUrl;
  }
  return {
    _id: message._id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    isMine: String(message.senderId) === userId,
    text: message.text || '',
    imageUrl,
    isAutomated: Boolean(message.isAutomated),
    createdAt: message.createdAt,
  };
}

/** Inquiry threads for the caller, newest activity first, with their unread counts. */
export async function listConversations(user) {
  const userId = idOf(user);
  const conversations = await MarketConversation.find({
    $or: [
      { inquirerId: userId },
      // A host only sees a thread once the inquirer has written something.
      { ownerId: userId, lastMessageAt: { $ne: null } },
    ],
  }).sort({ lastMessageAt: -1, updatedAt: -1 }).limit(100).lean();
  return { conversations: await describeConversations(conversations, userId), unreadTotal: await unreadTotal(userId) };
}

/**
 * Opens (or returns) the caller's inquiry thread about a post or stay, optionally with a first message.
 * The host of the listing is the other participant.
 */
export async function startConversation(user, body = {}) {
  const userId = idOf(user);
  const context = await loadContext(body);
  if (String(context.ownerId) === userId) throw new MarketError('This is your own listing.', 400);
  const owner = await User.findById(context.ownerId).select('status').lean();
  if (owner?.status !== 'active') throw new MarketError('This host is not available.', 404);
  const initialMessage = cleanText(body.initialMessage, MESSAGE_MAX, 'Message');

  const threadKey = `${context.contextType}:${context.contextId}:${userId}`;
  const fields = {
    threadKey,
    contextType: context.contextType,
    postId: context.contextType === 'post' ? context.contextId : null,
    stayId: context.contextType === 'stay' ? context.contextId : null,
    contextTitle: context.title,
    inquirerId: userId,
    ownerId: context.ownerId,
  };
  let conversation;
  try {
    conversation = await MarketConversation.findOneAndUpdate({ threadKey }, { $setOnInsert: fields }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean();
  } catch (error) {
    if (error?.code !== 11000) throw error;
    conversation = await MarketConversation.findOne({ threadKey }).lean();
  }

  let message = null;
  if (initialMessage) message = await postMessage(user, conversation, { text: initialMessage });
  const fresh = await MarketConversation.findById(conversation._id).lean();
  const [described] = await describeConversations([fresh], userId);
  return { conversation: described, message };
}

/** Messages in a thread, oldest first. `after` (ISO time) returns only newer messages, for polling. */
export async function getMessages(user, conversationId, query = {}) {
  const userId = idOf(user);
  const conversation = await findConversation(user, conversationId);
  const filter = { conversationId: conversation._id };
  if (query.after) {
    const after = new Date(String(query.after));
    if (Number.isNaN(after.getTime())) throw new MarketError('after must be a date and time.', 400);
    // $gte so messages sharing the last timestamp aren't skipped; the client drops ones it already has.
    filter.createdAt = { $gte: after };
  }
  const newestFirst = await MarketMessage.find(filter).sort({ createdAt: -1, _id: -1 }).limit(MESSAGE_PAGE).lean();
  const messages = await Promise.all(newestFirst.reverse().map((message) => serializeMessage(message, userId)));
  const [described] = await describeConversations([conversation], userId);
  return { conversation: described, messages, unreadTotal: await unreadTotal(userId) };
}

/** Sends a message. Photos are for host accounts only; tenants can send text. */
export async function sendMessage(user, conversationId, body = {}, file = null) {
  const conversation = await findConversation(user, conversationId);
  return postMessage(user, conversation, { text: body.text, file });
}

async function postMessage(user, conversation, { text: rawText, file = null }) {
  const userId = idOf(user);
  const text = cleanText(rawText, MESSAGE_MAX, 'Message');
  if (!text && !file) throw new MarketError('Write a message first.', 400);

  let image = null;
  if (file) {
    if (!HOST_ROLES.includes(user?.role)) throw new MarketError('Only hosts can send photos in Market chat.', 403);
    assertImageFile(file);
    const uploaded = await uploadMarketImageToCloudinary(file.buffer, file.originalname, { folder: CHAT_PHOTO_FOLDER, privateAsset: true });
    image = {
      imageUrl: uploaded.isSimulated ? uploaded.secure_url : '',
      imagePublicId: uploaded.public_id || '',
      imageFormat: uploaded.format || '',
      imagePrivate: !uploaded.isSimulated,
    };
  }

  const recipientIsOwner = String(conversation.ownerId) !== userId;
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
    });
  }

  if (recipientIsOwner) await sendAutoReplyIfDue(conversation);
  return serializeMessage(message.toObject(), userId);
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
  if (await MarketMessage.exists({ conversationId: conversation._id, senderId: conversation.ownerId, isAutomated: false })) return;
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
}

/** Clears the caller's unread count. Called only when the caller opens the thread. */
export async function markRead(user, conversationId) {
  const userId = idOf(user);
  const conversation = await findConversation(user, conversationId);
  await MarketConversation.updateOne({ _id: conversation._id }, { $set: { [unreadFieldFor(conversation, userId)]: 0 } });
  return { conversationId: conversation._id, unreadCount: 0, unreadTotal: await unreadTotal(userId) };
}

export async function getAutoReply(user) {
  const config = await MarketAutoReply.findOne({ hostId: idOf(user) }).lean();
  return { enabled: Boolean(config?.enabled), message: config?.message || DEFAULT_AUTO_REPLY, updatedAt: config?.updatedAt || null };
}

export async function saveAutoReply(user, body = {}) {
  if (typeof body.enabled !== 'boolean') throw new MarketError('enabled must be true or false.', 400);
  const message = cleanText(body.message, 500, 'Auto-reply message');
  if (body.enabled && !message) throw new MarketError('Write the auto-reply message before turning it on.', 400);
  const config = await MarketAutoReply.findOneAndUpdate(
    { hostId: idOf(user) },
    { $set: { enabled: body.enabled, message } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
  return { enabled: config.enabled, message: config.message, updatedAt: config.updatedAt };
}
