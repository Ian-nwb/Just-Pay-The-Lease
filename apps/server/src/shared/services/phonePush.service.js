// Alerts on phones with the JPTL app, sent through Firebase Cloud Messaging (it also delivers to iPhones).
// Off until FIREBASE_SERVICE_ACCOUNT is set. Browser push is separate: see pushNotification.service.js.
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import Phone from '../models/phone.model.js';
import ScheduledDelivery from '../models/scheduledDelivery.model.js';
import User from '../models/user.model.js';
import { quietHoursEndAt } from '../utils/quietHours.js';

const CATEGORY = { maintenance: 'maintenance', payment: 'payments', lease: 'lease', compliance: 'lease', announcement: 'announcements' };
const CHATS = ['MessageThread', 'MarketConversation', 'HomeInquiry'];
const AT_ONCE = 50;
const TIMEOUT_MS = 10_000;

let account; // undefined: not read yet, null: push is off
let access = { token: '', expiresAt: 0 };

/** The Firebase service account, as JSON or as base64 of that JSON (easier to keep on one line). */
function serviceAccount() {
  if (account !== undefined) return account;
  account = null;
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) return account;
  try {
    const parsed = JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    if (parsed.project_id && parsed.client_email && parsed.private_key) account = parsed;
  } catch {
    // Reported below, without the value.
  }
  if (!account) console.error('FIREBASE_SERVICE_ACCOUNT is not a valid service account key. Phone alerts are off.');
  return account;
}

async function accessToken() {
  if (access.expiresAt > Date.now()) return access.token;
  const { client_email: email, private_key: key } = serviceAccount();
  const assertion = jwt.sign({ scope: 'https://www.googleapis.com/auth/firebase.messaging' }, key, {
    algorithm: 'RS256', issuer: email, audience: 'https://oauth2.googleapis.com/token', expiresIn: '1h',
  });
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Firebase sign-in failed (${response.status})`);
  const { access_token: token, expires_in: seconds } = await response.json();
  access = { token, expiresAt: Date.now() + (seconds - 300) * 1000 };
  return token;
}

/** Some in-app titles start with an emoji. Phones already show the app's icon. */
const plain = (text = '') => String(text).replace(/^[^\p{L}\p{N}“"₱]+/u, '').trim();

function buildMessage({ title, body, type = 'system', refModel = null, refId = null }) {
  // New messages in one chat replace each other instead of piling up.
  const chat = CHATS.includes(refModel) && refId ? `${refModel}-${refId}` : null;
  return {
    notification: { title: plain(title).slice(0, 120) || 'JPTL', body: String(body || '').slice(0, 240) },
    data: { type, ...(refModel && refId ? { refModel, refId: String(refId) } : {}) },
    android: { priority: 'HIGH', ttl: '86400s', notification: { channel_id: 'jptl', ...(chat && { tag: chat }) } },
    apns: {
      headers: { 'apns-priority': '10', 'apns-expiration': String(Math.floor(Date.now() / 1000) + 86400), ...(chat && { 'apns-collapse-id': chat }) },
      payload: { aps: { sound: 'default', ...(chat && { 'thread-id': chat }) } },
    },
  };
}

/** Returns false when the phone no longer has the app, so it can be forgotten. */
async function sendToPhone(fid, message, retry = true) {
  const response = await fetch(`https://fcm.googleapis.com/v1/projects/${serviceAccount().project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { ...message, fid } }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return true;
  const { error = {} } = await response.json().catch(() => ({}));
  if (error.details?.some((detail) => detail.errorCode === 'UNREGISTERED')) return false;
  if (response.status === 401 && retry) {
    access = { token: '', expiresAt: 0 };
    return sendToPhone(fid, message, false);
  }
  throw new Error(`Firebase refused an alert (${response.status} ${error.status || ''})`.trim());
}

/** Sends now. Callers must have applied alert choices and quiet hours. */
export async function deliverToPhones(userIds, payload) {
  if (!serviceAccount() || !userIds.length) return;
  const users = await User.find({ _id: { $in: userIds }, status: 'active' }).select('+passwordChangedAt').lean();
  const changedAt = new Map(users.map((user) => [String(user._id), user.passwordChangedAt]));
  const phones = (await Phone.find({ user: { $in: users.map((user) => user._id) } }).lean())
    // Same rule as sign-ins: whole seconds, because that is what the sign-in records.
    .filter((phone) => phone.signedInAt.getTime() >= Math.floor((changedAt.get(String(phone.user))?.getTime() || 0) / 1000) * 1000);
  if (!phones.length) return;

  const message = buildMessage(payload);
  const gone = [];
  let failure = null;
  for (let i = 0; i < phones.length; i += AT_ONCE) {
    const batch = phones.slice(i, i + AT_ONCE);
    const results = await Promise.allSettled(batch.map((phone) => sendToPhone(phone.fid, message)));
    results.forEach((result, n) => {
      if (result.status === 'rejected') failure = result.reason;
      else if (!result.value) gone.push(batch[n].fid);
    });
  }
  if (gone.length) await Phone.deleteMany({ fid: { $in: gone } });
  if (failure) console.error('Phone alert failed:', failure.message);
}

/**
 * Alerts people's phones about an in-app notification. Runs in the background and never throws,
 * so a slow or failing Firebase can't hold up a payment or a message.
 */
export function alertPhones(userIds, payload) {
  if (!serviceAccount() || !userIds.length) return Promise.resolve();
  return sendOrHold(userIds, payload).catch((error) => console.error('Phone alert failed:', error.message));
}

async function sendOrHold(userIds, payload) {
  const category = CATEGORY[payload.type];
  // Only people with a phone signed in, so a notice to everyone doesn't queue work for nobody.
  const withPhones = await Phone.distinct('user', { user: { $in: userIds } });
  if (!withPhones.length) return;
  const users = await User.find({ _id: { $in: withPhones } }).select('role preferences timezone').lean();
  const now = new Date(), ready = [];
  for (const user of users) {
    const resident = user.role === 'tenant';
    if (resident && category && user.preferences?.notifications?.[category]?.push === false) continue;
    const holdUntil = resident ? quietHoursEndAt(user.preferences?.quietHours, user.timezone, now) : null;
    if (!holdUntil) {
      ready.push(user._id);
      continue;
    }
    const { title, body, type, refModel, refId } = payload;
    await ScheduledDelivery.create({
      key: `phone:${user._id}:${crypto.randomUUID()}`, kind: 'push', user: user._id, sendAfter: holdUntil,
      payload: { phone: true, title, body, type, refModel, refId: refId ? String(refId) : null },
    });
  }
  await deliverToPhones(ready, payload);
}

/** Signing in on a phone that someone else used moves it to the new person. */
export async function registerPhone(userId, { fid, platform } = {}, issuedAt) {
  if (typeof fid !== 'string' || !/^[\w-]{10,64}$/.test(fid) || !['ios', 'android'].includes(platform)) {
    throw Object.assign(new Error('Invalid device.'), { statusCode: 400 });
  }
  await Phone.findOneAndUpdate(
    { fid },
    { $set: { user: userId, platform, signedInAt: new Date(issuedAt * 1000), lastSeenAt: new Date() } },
    { upsert: true },
  );
}

export const forgetPhone = (userId, fid) => Phone.deleteOne({ fid: String(fid || ''), user: userId });
