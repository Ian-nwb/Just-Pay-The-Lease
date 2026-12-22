import crypto from 'crypto';
import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
process.env.FIREBASE_SERVICE_ACCOUNT = Buffer.from(JSON.stringify({ project_id: 'demo', client_email: 'push@demo.test', private_key: privateKey })).toString('base64');

const { default: Phone } = await import('../models/phone.model.js');
const { default: Notification } = await import('../models/notification.model.js');
const { default: ScheduledDelivery } = await import('../models/scheduledDelivery.model.js');
const { default: User } = await import('../models/user.model.js');
const { alertPhones, forgetPhone, registerPhone } = await import('./phonePush.service.js');
const { flushDeferredPushes } = await import('./reminderScheduler.service.js');

let mongo, sent, gone;
const realFetch = global.fetch;
const now = () => Math.floor(Date.now() / 1000);
const makeUser = (fields = {}) => User.create({ firstName: 'Ana', lastName: 'Cruz', email: `${crypto.randomUUID()}@example.com`, password: 'Password123!', role: 'tenant', status: 'active', ...fields });
const fid = (name) => `phone_${name}`.padEnd(22, '0');

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  await Phone.init();
});
afterAll(async () => {
  global.fetch = realFetch;
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([Phone, Notification, ScheduledDelivery, User].map((model) => model.deleteMany({})));
  sent = [];
  gone = new Set();
  global.fetch = jest.fn(async (url, options) => {
    if (String(url).includes('oauth2')) return Response.json({ access_token: 'access', expires_in: 3600 });
    const { message } = JSON.parse(options.body);
    if (gone.has(message.fid)) return Response.json({ error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }, { status: 404 });
    sent.push(message);
    return Response.json({ name: 'ok' });
  });
});

test('an alert reaches the phone with a clean title and a link to what it is about', async () => {
  const user = await makeUser(), ticket = new mongoose.Types.ObjectId();
  await registerPhone(user._id, { fid: fid('a'), platform: 'android' }, now());
  await alertPhones([user._id], { title: '🔧 Technician Assigned', body: 'Ramil comes at 3 PM.', type: 'maintenance', refModel: 'Ticket', refId: ticket });
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ fid: fid('a'), notification: { title: 'Technician Assigned', body: 'Ramil comes at 3 PM.' }, data: { type: 'maintenance', refModel: 'Ticket', refId: String(ticket) } });
});

test('a phone belongs to whoever signed in on it last, and only they can remove it', async () => {
  const [first, second] = [await makeUser(), await makeUser()];
  await registerPhone(first._id, { fid: fid('a'), platform: 'ios' }, now());
  await registerPhone(second._id, { fid: fid('a'), platform: 'ios' }, now());
  await alertPhones([first._id], { title: 'For the first', body: '' });
  expect(sent).toHaveLength(0);
  await forgetPhone(first._id, fid('a'));
  expect(await Phone.countDocuments()).toBe(1);
  await forgetPhone(second._id, fid('a'));
  expect(await Phone.countDocuments()).toBe(0);
});

test('a password change or a suspended account stops the alerts', async () => {
  const user = await makeUser();
  await registerPhone(user._id, { fid: fid('a'), platform: 'ios' }, now() - 60);
  user.password = 'Different456!';
  await user.save();
  await alertPhones([user._id], { title: 'Hello', body: '' });
  expect(sent).toHaveLength(0);

  await registerPhone(user._id, { fid: fid('a'), platform: 'ios' }, now());
  await alertPhones([user._id], { title: 'Hello', body: '' });
  expect(sent).toHaveLength(1);

  await User.updateOne({ _id: user._id }, { status: 'suspended' });
  await alertPhones([user._id], { title: 'Hello', body: '' });
  expect(sent).toHaveLength(1);
});

test('residents’ alert choices are followed', async () => {
  const user = await makeUser({ preferences: { notifications: { payments: { push: false } } } });
  await registerPhone(user._id, { fid: fid('a'), platform: 'android' }, now());
  await alertPhones([user._id], { title: 'Rent', body: '', type: 'payment' });
  expect(sent).toHaveLength(0);
  await alertPhones([user._id], { title: 'Repair', body: '', type: 'maintenance' });
  expect(sent).toHaveLength(1);
});

test('quiet hours hold an alert until they end', async () => {
  const user = await makeUser({ timezone: 'Asia/Manila' });
  const clock = (offset) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', hour: '2-digit', minute: '2-digit' }).format(Date.now() + offset * 60_000);
  await User.updateOne({ _id: user._id }, { 'preferences.quietHours': { enabled: true, start: clock(-60), end: clock(60) } });
  await registerPhone(user._id, { fid: fid('a'), platform: 'android' }, now());
  await alertPhones([user._id], { title: 'Rent', body: 'Due soon', type: 'payment' });
  expect(sent).toHaveLength(0);
  await flushDeferredPushes(new Date());
  expect(sent).toHaveLength(0);
  await flushDeferredPushes(new Date(Date.now() + 2 * 60 * 60_000));
  expect(sent).toHaveLength(1);
  expect(sent[0].notification.title).toBe('Rent');
});

test('a phone without the app is forgotten, and the others still get the alert', async () => {
  const user = await makeUser();
  await registerPhone(user._id, { fid: fid('old'), platform: 'android' }, now());
  await registerPhone(user._id, { fid: fid('new'), platform: 'ios' }, now());
  gone.add(fid('old'));
  await alertPhones([user._id], { title: 'Hello', body: '' });
  expect(sent.map((message) => message.fid)).toEqual([fid('new')]);
  expect((await Phone.find().lean()).map((phone) => phone.fid)).toEqual([fid('new')]);
});

test('Firebase being down never reaches the person who triggered the alert', async () => {
  const user = await makeUser();
  await registerPhone(user._id, { fid: fid('a'), platform: 'android' }, now());
  global.fetch = jest.fn(async () => { throw new Error('down'); });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(alertPhones([user._id], { title: 'Hello', body: '' })).resolves.toBeUndefined();
  log.mockRestore();
});

test('a phone needs a real address and platform', async () => {
  const user = await makeUser();
  await expect(registerPhone(user._id, { fid: 'x', platform: 'ios' }, now())).rejects.toMatchObject({ statusCode: 400 });
  await expect(registerPhone(user._id, { fid: { $ne: null }, platform: 'ios' }, now())).rejects.toMatchObject({ statusCode: 400 });
  await expect(registerPhone(user._id, { fid: fid('a'), platform: 'web' }, now())).rejects.toMatchObject({ statusCode: 400 });
});
