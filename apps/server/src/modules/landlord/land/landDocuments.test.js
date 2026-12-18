import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { jest } from '@jest/globals';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PDFDocument } from 'pdf-lib';

// Files are kept in memory, so nothing is uploaded anywhere.
const files = new Map();
const real = await import('../../../shared/config/cloudinary.js');
jest.unstable_mockModule('../../../shared/config/cloudinary.js', () => ({
  ...real,
  uploadPaymentAssetToCloudinary: async (buffer, name) => {
    const id = crypto.randomUUID();
    files.set(id, buffer);
    return { public_id: id, format: name.split('.').pop(), resource_type: 'image' };
  },
  getPrivatePaymentAssetUrl: async (id) => (files.has(id) ? `data:application/octet-stream;base64,${files.get(id).toString('base64')}` : null),
  deletePrivateAsset: async (id) => files.delete(id),
}));
const { default: app } = await import('../../../../app.js');
const { default: User } = await import('../../../shared/models/user.model.js');
const { BusinessAccess, LandDocument } = await import('../../../shared/models/land.model.js');
const { addCalendarDays, propertyToday } = await import('../../../shared/utils/propertyDatePolicy.js');

function png() {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, crc]);
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(60, 0); head.writeUInt32BE(20, 4); head.set([8, 6, 0, 0, 0], 8);
  const pixels = zlib.deflateSync(crypto.randomBytes(20 * 241).map((value, i) => (i % 241 ? value : 0)));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
}
const signature = (over = {}) => ({ name: 'Ana Muñoz 李', title: 'Director', agree: true, signatureImage: `data:image/png;base64,${png().toString('base64')}`, ...over });

let mongoServer; let owner; let stranger; let company; let rival; let site; let lease; let pdf;
async function account(email, role, base) {
  const user = await User.create({ firstName: 'Test', lastName: role, email, password: 'Password123!', role });
  const token = jwt.sign({ id: String(user._id), role }, process.env.JWT_SECRET);
  const call = (method, path, body) => {
    const req = request(app)[method](`/api/${base}${path}`).set('Authorization', `Bearer ${token}`);
    return body === undefined ? req : req.send(body);
  };
  return { id: user._id, call };
}
const upload = (fields = {}, bytes = pdf, filename = 'lease.pdf') => {
  const req = owner.call('post', '/documents');
  for (const [key, value] of Object.entries({ name: 'Lease contract ₱', kind: 'contract', leaseId: lease.id, ...fields })) if (value) req.field(key, value);
  return req.attach('file', bytes, filename);
};

beforeAll(async () => {
  process.env.JWT_SECRET ||= 'test-jwt-secret-key-12345';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  owner = await account('doc.owner@example.com', 'landlord', 'landlord/land');
  stranger = await account('doc.stranger@example.com', 'landlord', 'landlord/land');
  company = await account('doc.company@example.com', 'business', 'business');
  rival = await account('doc.rival@example.com', 'business', 'business');
  const make = async (path, body) => (await owner.call('post', path, body)).body.data;
  site = await make('/sites', { name: 'Lot', address: 'Highway', city: 'Calamba', areaSqm: 1000 });
  const parcel = await make(`/sites/${site.id}/parcels`, { label: 'A', areaSqm: 400 });
  const business = await make('/businesses', { legalName: 'Foods Inc.', contactName: 'Ana' });
  const other = await make('/businesses', { legalName: 'Rival Inc.', contactName: 'Bo' });
  lease = await make('/leases', { parcelId: parcel.id, businessId: business.id, startDate: addCalendarDays(propertyToday(), 10), termMonths: 24, rentBasis: 'fixed', rentRate: 1000 });
  await BusinessAccess.create([{ owner: owner.id, business: business.id, user: company.id }, { owner: owner.id, business: other.id, user: rival.id }]);
  const doc = await PDFDocument.create();
  doc.addPage(); doc.addPage();
  pdf = Buffer.from(await doc.save());
});
afterEach(async () => { await LandDocument.deleteMany({}); files.clear(); });
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

describe('Land documents', () => {
  it('keeps a document private until it is shared with the right company', async () => {
    const { data: doc } = (await upload()).body;
    const open = (who) => who.call('get', `/documents/${doc.id}/file`);
    expect([(await open(owner)).status, (await open(stranger)).status, (await open(company)).status]).toEqual([200, 404, 404]);
    expect((await company.call('get', '')).body.data.documents).toHaveLength(0);
    await owner.call('put', `/documents/${doc.id}`, { name: 'Contract', kind: 'contract', shared: true });
    expect([(await open(company)).status, (await open(rival)).status]).toEqual([200, 404]);
    const portal = await company.call('get', '');
    expect(portal.body.data.documents).toMatchObject([{ id: doc.id, name: 'Contract' }]);
    expect(portal.text).not.toMatch(/publicId|sha256/);
    expect((await rival.call('get', '')).body.data.documents).toHaveLength(0);
  });

  it('accepts only real files, for the owner’s own lease or site', async () => {
    expect((await upload({}, Buffer.from('<html>'), 'x.pdf')).status).toBe(400);
    expect((await upload({ leaseId: String(new mongoose.Types.ObjectId()) })).status).toBe(404);
    expect((await upload({}, Buffer.alloc(11 * 1024 * 1024), 'x.pdf')).body.message).toMatch(/10 MB/);
    const title = (await upload({ leaseId: '', siteId: site.id, kind: 'title', shared: 'true' })).body.data;
    expect(title).toMatchObject({ leaseId: null, shared: false });
    expect((await owner.call('post', `/documents/${title.id}/signing`)).status).toBe(409);
    expect((await owner.call('delete', `/sites/${site.id}`)).status).toBe(409);
    expect((await owner.call('delete', `/documents/${title.id}`)).status).toBe(200);
    expect(files.size).toBe(0);
  });

  it('is signed once by each side, then gives a signed copy that can’t be deleted', async () => {
    const { data: doc } = (await upload()).body;
    const path = `/documents/${doc.id}`;
    expect((await owner.call('post', `${path}/sign`, signature())).status).toBe(409);
    expect((await owner.call('post', `${path}/signing`)).body.data).toMatchObject({ signing: 'waiting', shared: true });
    expect((await owner.call('put', path, { name: 'x', kind: 'contract', shared: false })).status).toBe(409);
    for (const bad of [{ agree: false }, { name: '' }, { signatureImage: 'data:image/png;base64,AAAA' }]) expect((await company.call('post', `${path}/sign`, signature(bad))).status).toBe(400);
    expect((await rival.call('post', `${path}/sign`, signature())).status).toBe(404);
    const twice = await Promise.all([1, 2].map(() => company.call('post', `${path}/sign`, signature())));
    expect(twice.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await owner.call('get', `${path}/file?signed=1`)).status).toBe(409);
    expect((await owner.call('post', `${path}/sign`, signature({ title: 'Owner' }))).body.data.signing).toBe('signed');
    const copy = await company.call('get', `${path}/file?signed=1`).buffer().parse((res, done) => { const parts = []; res.on('data', (part) => parts.push(part)).on('end', () => done(null, Buffer.concat(parts))); });
    expect((await PDFDocument.load(copy.body)).getPageCount()).toBe(3);
    expect((await owner.call('delete', path)).status).toBe(409);
    expect((await owner.call('delete', `${path}/signing`)).status).toBe(409);
  });

  it('drops a given signature when the owner withdraws, and rejects broken PDFs', async () => {
    const { data: doc } = (await upload()).body;
    await owner.call('post', `/documents/${doc.id}/signing`);
    await company.call('post', `/documents/${doc.id}/sign`, signature());
    expect((await owner.call('delete', `/documents/${doc.id}/signing`)).body.data).toMatchObject({ signing: 'none', signatures: [] });
    expect((await company.call('post', `/documents/${doc.id}/sign`, signature())).status).toBe(409);
    expect(files.size).toBe(1);
    const broken = (await upload({}, Buffer.from('%PDF-1.7 nonsense'))).body.data;
    expect((await owner.call('post', `/documents/${broken.id}/signing`)).body.message).toMatch(/locked or damaged/);
  });

  it('keeps documents with the site when an upcoming lease is cancelled', async () => {
    const { data: doc } = (await upload({ shared: 'true' })).body;
    expect((await owner.call('delete', `/leases/${lease.id}`)).status).toBe(200);
    expect((await owner.call('get', '')).body.data.documents).toMatchObject([{ id: doc.id, leaseId: null, shared: false }]);
    expect((await company.call('get', `/documents/${doc.id}/file`)).status).toBe(404);
  });
});
