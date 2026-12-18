import crypto from 'node:crypto';
import AuditLog from '../../shared/models/auditLog.model.js';
import HomeInquiry from '../../shared/models/homeInquiry.model.js';
import Property from '../../shared/models/property.model.js';
import User from '../../shared/models/user.model.js';
import { notifyLive } from '../../shared/services/liveEvents.js';
import { createNotification } from '../../shared/services/notification.service.js';
import { sendHomeInquiryEmail, sendHomeReplyEmail } from '../../shared/utils/mailer.js';
import { LandError as RequestError, date, requireId, text } from '../landlord/land/landInput.js';
import { findLiveHome } from './homes.service.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_MESSAGES = 500;
const ACTIVE_MS = 2 * 60 * 1000; // a renter who looked this recently has the page open and needs no email

/*
 * The renter has no account. Their link holds the inquiry id and a signature made with the
 * server's secret, so it can't be guessed and nothing that opens it is stored in the database.
 */
const sign = (id) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`home-inquiry:${id}`).digest('base64url');
export const keyFor = (id) => `${id}.${sign(String(id))}`;
function idFromKey(key) {
  const [id, signature = ''] = String(key).split('.');
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(id));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) throw new RequestError('This link is not valid.', 404);
  return requireId(id, 'Conversation');
}

const readMessage = (body) => text(body?.body, 'Message', { required: true, max: 2000 });

/** The landlord plus the managers of that building. */
async function audience({ owner, property }) {
  const managers = await User.find({ role: 'staff', staffType: { $ne: 'technician' }, landlord: owner, propertyAssignments: property, status: 'active' }).distinct('_id');
  return [owner, ...managers];
}
const announce = async (inquiry) => notifyLive(await audience(inquiry), { kind: 'inquiry', id: String(inquiry._id) });

/* ---------- Renter ---------- */

export async function sendHomeInquiry(homeId, body = {}) {
  const { unit, property, owner } = await findLiveHome(homeId);
  if (body.website) return { key: null }; // hidden field that only bots fill in; let them think it worked
  const email = text(body.email, 'Email', { required: true, max: 254 }).toLowerCase();
  if (!EMAIL.test(email)) throw new RequestError('Enter a valid email.');
  const inquiry = await HomeInquiry.create({
    owner: owner._id,
    property: property._id,
    unit: unit._id,
    headline: unit.listing.headline,
    unitName: `${unit.label}, ${property.name}`,
    name: text(body.name, 'Your name', { required: true, max: 120 }),
    email,
    phone: text(body.phone, 'Phone', { max: 40 }),
    moveIn: body.moveIn ? date(body.moveIn, 'move-in date') : '',
    messages: [{ from: 'renter', body: text(body.message, 'Message', { required: true, max: 2000 }) }],
    unread: 1,
  });
  await Promise.all([
    announce(inquiry),
    createNotification({ userId: owner._id, type: 'lease', refModel: 'HomeInquiry', refId: inquiry._id, title: 'New home inquiry', body: `${inquiry.name} asked about ${inquiry.unitName}.` }),
  ]);
  // Already saved, so the renter doesn't wait for the email and a failure is only logged.
  sendHomeInquiryEmail({ to: owner.email, name: owner.firstName, unitName: inquiry.unitName, renter: inquiry.name, phone: inquiry.phone, message: inquiry.messages[0].body })
    .then((sent) => { if (!sent.success) console.warn('Home inquiry email not sent:', sent.error); });
  return { key: keyFor(inquiry._id) };
}

const renterView = (inquiry, owner) => ({
  headline: inquiry.headline,
  homeId: String(inquiry.unit),
  listedBy: owner ? owner.company || `${owner.firstName} ${owner.lastName}`.trim() : 'The landlord',
  closed: Boolean(inquiry.closedAt),
  messages: inquiry.messages.map(({ _id, from, body, createdAt }) => ({ id: String(_id), mine: from === 'renter', body, createdAt })),
});

export async function getRenterConversation(key) {
  const inquiry = await HomeInquiry.findOneAndUpdate({ _id: idFromKey(key) }, { $set: { renterSeenAt: new Date() } }, { returnDocument: 'after', timestamps: false }).populate('owner', 'firstName lastName company').lean();
  if (!inquiry) throw new RequestError('This conversation was deleted.', 404);
  return renterView(inquiry, inquiry.owner);
}

async function push(filter, message, changes) {
  const updated = await HomeInquiry.findOneAndUpdate(
    { ...filter, closedAt: null, [`messages.${MAX_MESSAGES - 1}`]: { $exists: false } },
    { $push: { messages: message }, ...changes },
    { returnDocument: 'after' },
  ).lean();
  if (updated) return updated;
  if (!await HomeInquiry.exists(filter)) throw new RequestError('Conversation not found.', 404);
  throw new RequestError('This conversation is closed.', 409);
}

export async function sendAsRenter(key, body) {
  const now = new Date();
  const inquiry = await push({ _id: idFromKey(key) }, { from: 'renter', body: readMessage(body), createdAt: now }, { $set: { lastMessageAt: now, renterSeenAt: now }, $inc: { unread: 1 } });
  await announce(inquiry);
  // One bell notification per unread stretch, not one per message.
  if (inquiry.unread === 1) await createNotification({ userId: inquiry.owner, type: 'lease', refModel: 'HomeInquiry', refId: inquiry._id, title: 'New reply', body: `${inquiry.name} wrote about ${inquiry.unitName}.` });
  return getRenterConversation(key);
}

/* ---------- Landlord and property managers ---------- */

async function scope(user) {
  const id = String(user._id || user.id);
  if (user.role === 'landlord') return { owner: id };
  if (user.role === 'staff' && user.staffType !== 'technician') {
    const properties = await Property.find({ _id: { $in: user.propertyAssignments || [] }, landlord: user.landlord, status: 'active' }).distinct('_id');
    return { owner: user.landlord, property: { $in: properties } };
  }
  return null;
}
async function requireScope(user, id) {
  const allowed = await scope(user);
  if (!allowed) throw new RequestError('Conversation not found.', 404);
  return { _id: requireId(id, 'Conversation'), ...allowed };
}

export async function listInquiries(user) {
  const allowed = await scope(user);
  if (!allowed) return [];
  const inquiries = await HomeInquiry.find(allowed).select({ name: 1, unitName: 1, unread: 1, closedAt: 1, lastMessageAt: 1, messages: { $slice: -1 } }).sort({ lastMessageAt: -1 }).limit(300).lean();
  return inquiries.map((inquiry) => ({
    id: String(inquiry._id), name: inquiry.name, unitName: inquiry.unitName, unread: inquiry.unread, closed: Boolean(inquiry.closedAt), lastMessageAt: inquiry.lastMessageAt,
    lastMessage: { body: inquiry.messages[0].body, mine: inquiry.messages[0].from === 'owner' },
  }));
}

const ownerView = (inquiry, viewerId) => ({
  id: String(inquiry._id),
  name: inquiry.name,
  email: inquiry.email,
  phone: inquiry.phone,
  moveIn: inquiry.moveIn,
  unitName: inquiry.unitName,
  closed: Boolean(inquiry.closedAt),
  messages: inquiry.messages.map(({ _id, from, body, createdAt, sender }) => ({ id: String(_id), mine: from === 'owner', /* a colleague's name */ sender: sender?.firstName && String(sender._id) !== viewerId ? `${sender.firstName} ${sender.lastName}`.trim() : null, body, createdAt })),
});

/** Opening it marks it read for the landlord's whole side. */
export async function getInquiry(user, id) {
  const filter = await requireScope(user, id);
  const before = await HomeInquiry.findOneAndUpdate(filter, { $set: { unread: 0 } }, { returnDocument: 'before', timestamps: false }).populate('messages.sender', 'firstName lastName').lean();
  if (!before) throw new RequestError('Conversation not found.', 404);
  if (before.unread) await announce(before); // clears the count in their other tabs
  return ownerView(before, String(user._id || user.id));
}

export async function replyToInquiry(user, id, body) {
  const now = new Date();
  const message = { from: 'owner', sender: user._id || user.id, body: readMessage(body), createdAt: now };
  const inquiry = await push(await requireScope(user, id), message, { $set: { lastMessageAt: now, unread: 0 } });
  await announce(inquiry);
  let delivery = 'open'; // the renter has the conversation on screen
  if (now - inquiry.renterSeenAt > ACTIVE_MS) {
    const owner = await User.findById(inquiry.owner).select('firstName lastName company').lean();
    const sent = await sendHomeReplyEmail({ to: inquiry.email, name: inquiry.name, headline: inquiry.headline, from: owner.company || `${owner.firstName} ${owner.lastName}`.trim(), message: message.body, key: keyFor(inquiry._id) });
    if (!sent.success) console.warn('Home reply email not sent:', sent.error);
    delivery = sent.success ? 'emailed' : 'not_emailed';
  }
  return { delivery };
}

export async function setInquiryClosed(user, id, body = {}) {
  const updated = await HomeInquiry.findOneAndUpdate(await requireScope(user, id), { $set: { closedAt: body.closed === true ? new Date() : null } }, { returnDocument: 'after' }).lean();
  if (!updated) throw new RequestError('Conversation not found.', 404);
  await announce(updated);
  return { closed: Boolean(updated.closedAt) };
}

/** Deletes the renter's details and messages for good. Landlord only. */
export async function deleteInquiry(user, id) {
  if (user.role !== 'landlord') throw new RequestError('Only the landlord can delete a conversation.', 403);
  const deleted = await HomeInquiry.findOneAndDelete(await requireScope(user, id)).lean();
  if (!deleted) throw new RequestError('Conversation not found.', 404);
  await announce(deleted);
  await AuditLog.create({ actor: user._id || user.id, actorRole: 'landlord', action: 'HOME_INQUIRY_DELETED', entityKind: 'HomeInquiry', entityId: deleted._id });
}
