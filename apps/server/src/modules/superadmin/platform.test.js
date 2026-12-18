import zlib from 'node:zlib';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../../app.js';
import AuditLog from '../../shared/models/auditLog.model.js';
import Notification from '../../shared/models/notification.model.js';
import User from '../../shared/models/user.model.js';
import { LandParcel, LandSite } from '../../shared/models/land.model.js';

let mongoServer; let admin; let landlord; let tenant;
const account = async (email, role) => {
  const user = await User.create({ firstName: 'Test', lastName: role, email, password: 'Password123!', role });
  const token = jwt.sign({ id: String(user._id), role }, process.env.JWT_SECRET);
  return { id: user._id, call: (method, path) => request(app)[method](`/api${path}`).set('Authorization', `Bearer ${token}`) };
};
const bytes = (res, done) => { const parts = []; res.on('data', (part) => parts.push(part)).on('end', () => done(null, Buffer.concat(parts))); };
const exportAll = async () => (await admin.call('post', '/superadmin/data/export').send({ password: 'Password123!' }).buffer().parse(bytes).expect(200)).body;
const restore = (file, fields = {}, path = '') => {
  const req = admin.call('post', `/superadmin/data/import${path}`);
  for (const [key, value] of Object.entries({ password: 'Password123!', ...fields })) req.field(key, value);
  return req.attach('file', file, 'backup.jsonl.gz');
};
const maintenance = (enabled) => admin.call('post', '/superadmin/system/maintenance').send({ enabled }).expect(200);
const rawUser = (id) => mongoose.connection.db.collection('users').findOne({ _id: id });

beforeAll(async () => {
  process.env.JWT_SECRET ||= 'test-jwt-secret-key-12345';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  admin = await account('boss@example.com', 'superadmin');
  landlord = await account('owner@example.com', 'landlord');
  tenant = await account('renter@example.com', 'tenant');
});
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('Data export and import', () => {
  it('is only for superadmins who enter their password', async () => {
    for (const path of ['/data', '/data/users.csv', '/overview', '/land']) await landlord.call('get', `/superadmin${path}`).expect(403);
    await landlord.call('post', '/superadmin/data/export').send({ password: 'Password123!' }).expect(403);
    await admin.call('post', '/superadmin/data/export').send({ password: 'nope' }).expect(403);
    await admin.call('post', '/superadmin/data/export').send({ password: { $ne: 1 } }).expect(403);
    const file = await exportAll();
    expect((await restore(file, { password: 'nope' })).status).toBe(403);
  });

  it('brings a deleted record back exactly, and leaves newer changes alone', async () => {
    const before = await rawUser(tenant.id);
    const file = await exportAll();
    await User.deleteOne({ _id: tenant.id });
    await User.updateOne({ _id: landlord.id }, { firstName: 'Newer' });
    const preview = (await restore(file, {}, '/preview')).body.data;
    expect(preview.tables.find(({ name }) => name === 'users')).toMatchObject({ total: 3, added: 1, changed: 1 });
    expect(await rawUser(tenant.id)).toBeNull();
    expect((await restore(file)).body.data).toMatchObject({ conflicts: 0 });
    expect(await rawUser(tenant.id)).toEqual(before);
    expect((await rawUser(landlord.id)).firstName).toBe('Newer');
    const login = await request(app).post('/api/auth/login').send({ email: 'renter@example.com', password: 'Password123!' });
    expect(login.status).toBe(200);
  });

  it('overwrites only in maintenance mode, and never the signed-in account or the audit trail', async () => {
    const file = await exportAll();
    await User.updateMany({}, { firstName: 'Changed' });
    const log = await AuditLog.findOne().lean();
    await AuditLog.collection.updateOne({ _id: log._id }, { $set: { reason: 'kept' } });
    expect((await restore(file, { mode: 'overwrite' })).status).toBe(409);
    await maintenance(true);
    expect((await restore(file, { mode: 'overwrite' })).status).toBe(200);
    expect((await rawUser(landlord.id)).firstName).toBe('Newer');
    expect((await rawUser(admin.id)).firstName).toBe('Changed');
    expect((await AuditLog.findById(log._id)).reason).toBe('kept');
    expect((await admin.call('get', '/superadmin/system/maintenance')).body.enabled).toBe(true);
    await maintenance(false);
  });

  it('reports records that clash with a newer one instead of stopping', async () => {
    const file = await exportAll();
    await User.deleteOne({ _id: tenant.id });
    const replacement = await account('renter@example.com', 'tenant');
    expect((await restore(file)).body.data).toMatchObject({ conflicts: 1 });
    expect(await rawUser(tenant.id)).toBeNull();
    tenant = replacement;
  });

  it('changes nothing when the file is damaged, incomplete or not a backup', async () => {
    const file = await exportAll();
    const lines = zlib.gunzipSync(file).toString().trim().split('\n');
    const zip = (list) => zlib.gzipSync(list.join('\n'));
    await User.deleteOne({ _id: tenant.id });
    const count = await User.countDocuments();
    const bad = [Buffer.from('hello'), file.subarray(0, file.length - 40), zip(lines.slice(0, -1)), zip(lines.toSpliced(2, 1)), zip(['{}', ...lines.slice(1)]), zip([lines[0], '{"c":"system.users","d":{"_id":{"$oid":"64b000000000000000000001"}}}', '{"end":1}'])];
    for (const each of bad) expect((await restore(each)).status).toBe(400);
    expect(await User.countDocuments()).toBe(count);
    await restore(file).expect(200);
  });

  it('gives a table as CSV without secrets or live formulas', async () => {
    await User.updateOne({ _id: tenant.id }, { firstName: '=HYPERLINK("x")', phone: '+63 917 000 0000' });
    const { text } = await admin.call('get', '/superadmin/data/users.csv').expect(200);
    expect(text).toContain(`"'=HYPERLINK(""x"")"`);
    expect(text).toContain(',+63 917 000 0000,');
    expect(text).not.toMatch(/password|secretEnc|\$2[aby]\$/i);
    await admin.call('get', '/superadmin/data/nothing.csv').expect(404);
  });
});

describe('Platform tools', () => {
  it('takes a listing down until a superadmin allows it again', async () => {
    const site = await LandSite.create({ owner: landlord.id, name: 'Lot', address: 'Road', city: 'Calamba', areaSqm: 500 });
    const parcel = await LandParcel.create({ owner: landlord.id, site: site._id, label: 'A', areaSqm: 500 });
    const publish = () => landlord.call('put', `/landlord/land/parcels/${parcel._id}/listing`).send({ published: true, headline: 'Corner lot' });
    const block = (body) => admin.call('patch', `/superadmin/land/${parcel._id}/listing`).send(body);
    await publish().expect(200);
    await block({ blocked: true }).expect(400);
    await block({ blocked: true, reason: 'Not your land.' }).expect(200);
    expect((await request(app).get('/api/listings')).body.data.total).toBe(0);
    expect((await publish()).body.message).toMatch(/Not your land/);
    expect((await admin.call('get', '/superadmin/land')).body.data).toMatchObject([{ label: 'A', site: 'Lot', published: false, blockedReason: 'Not your land.' }]);
    await block({ blocked: false }).expect(200);
    await publish().expect(200);
    expect(await Notification.countDocuments({ user: landlord.id, title: /^Listing/ })).toBe(2);
  });

  it('sends a notice to one role and shows platform totals', async () => {
    const send = (body) => admin.call('post', '/superadmin/notices').send(body);
    await send({ audience: 'everyone', title: 'x', body: 'y' }).expect(400);
    await send({ audience: 'staff', title: 'x', body: 'y' }).expect(409);
    expect((await send({ audience: 'tenant', title: 'Downtime', body: 'Tonight at 10.' })).body.data.sent).toBe(1);
    expect((await send({ audience: 'all', title: 'Hello', body: 'Everyone.' })).body.data.sent).toBe(2);
    expect(await Notification.countDocuments({ user: admin.id })).toBe(0);
    expect((await admin.call('get', '/superadmin/overview')).body.data).toMatchObject({ users: { landlord: 1, tenant: 1, superadmin: 1 }, land: { sites: 1, listed: 1 } });
  });
});
