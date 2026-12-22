import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../app.js';
import User from '../../shared/models/user.model.js';
import IdentityVerification from '../../shared/models/identityVerification.model.js';
import Notification from '../../shared/models/notification.model.js';

// A valid 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const FAKE_FILE = (name) => ({ url: `https://res.cloudinary.com/demo/image/authenticated/v1/jptl_identity/${name}.jpg`, publicId: `jptl_identity/${name}`, resourceType: 'image' });

let memoryServer;
let host;
let tenant;
let superadmin;
const tokenFor = (user) => jwt.sign({ id: user._id, _id: user._id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

const createPost = (user) => request(app).post('/api/market/posts').set(auth(user))
  .field('title', 'Studio near Ayala').field('body', 'Available now.').field('listingType', 'renting').field('location', 'Makati')
  .attach('photos', PNG, { filename: 'unit.png', contentType: 'image/png' });

async function pendingCheckFor(user) {
  await User.updateOne({ _id: user._id }, { $set: { 'identity.status': 'pending' } });
  return IdentityVerification.create({ user: user._id, idType: 'passport', legalName: 'Maria Santos', idFront: FAKE_FILE('front'), selfie: FAKE_FILE('selfie') });
}

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'verification-isolated-test-secret';
  process.env.HOST_ID_VERIFICATION = 'required';
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  host = await User.create({ firstName: 'Maria', lastName: 'Santos', email: 'idv-host@example.test', password: 'Password123!', role: 'landlord', status: 'active' });
  tenant = await User.create({ firstName: 'Ben', lastName: 'Cruz', email: 'idv-tenant@example.test', password: 'Password123!', role: 'tenant', status: 'active' });
  superadmin = await User.create({ firstName: 'Root', lastName: 'Admin', email: 'idv-admin@example.test', password: 'Password123!', role: 'superadmin', status: 'active' });
});

afterAll(async () => {
  delete process.env.HOST_ID_VERIFICATION;
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

beforeEach(async () => {
  await IdentityVerification.deleteMany({});
  await User.updateOne({ _id: host._id }, { $set: { identity: { status: 'none', verifiedAt: null, rejectReason: '' } } });
});

describe('Host ID verification gate', () => {
  it('blocks an unverified host from publishing and says how to fix it', async () => {
    const res = await createPost(host);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/Verify your identity/);
  });

  it('tells a host with a check under review to wait', async () => {
    await pendingCheckFor(host);
    const res = await createPost(host);
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/being reviewed/);
  });

  it('lets an approved host publish, with a Verified host flag on the post', async () => {
    await User.updateOne({ _id: host._id }, { $set: { 'identity.status': 'approved', 'identity.verifiedAt': new Date() } });
    const res = await createPost(host);
    expect(res.status).toBe(201);
    expect(res.body.data.author.verified).toBe(true);
  });

  it('can be switched off with HOST_ID_VERIFICATION=off', async () => {
    process.env.HOST_ID_VERIFICATION = 'off';
    try {
      expect((await createPost(host)).status).toBe(201);
    } finally {
      process.env.HOST_ID_VERIFICATION = 'required';
    }
  });
});

describe('Hosting lock', () => {
  it('refuses landlord API calls until the ID check is approved', async () => {
    const blocked = await request(app).get('/api/landlord/listings').set(auth(host));
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('IDENTITY_REQUIRED');
    await User.updateOne({ _id: host._id }, { $set: { 'identity.status': 'approved' } });
    expect((await request(app).get('/api/landlord/listings').set(auth(host))).status).toBe(200);
  });

  it('locks the Market host tools (my stays, guests, parking) too', async () => {
    for (const path of ['/api/market/stays/mine', '/api/market/bookings/incoming', '/api/market/parking/mine', '/api/market/posts/mine']) {
      const res = await request(app).get(path).set(auth(host));
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('IDENTITY_REQUIRED');
    }
    await User.updateOne({ _id: host._id }, { $set: { 'identity.status': 'approved' } });
    expect((await request(app).get('/api/market/stays/mine').set(auth(host))).status).toBe(200);
  });

  it('leaves other roles to the routes themselves', async () => {
    expect((await request(app).get('/api/landlord/listings').set(auth(tenant))).status).toBe(403);
    expect((await request(app).get('/api/landlord/listings').set(auth(tenant))).body.code).toBeUndefined();
  });
});

describe('Submitting an ID check', () => {
  it('shows the host their status and the accepted IDs', async () => {
    const res = await request(app).get('/api/verification/me').set(auth(host));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'none', required: true, canSubmit: true, latest: null });
    expect(res.body.data.idTypes.map((t) => t.value)).toContain('philsys');
  });

  it('refuses accounts that do not host', async () => {
    const res = await request(app).post('/api/verification').set(auth(tenant))
      .field('idType', 'passport').field('legalName', 'Ben Cruz').field('consent', 'true')
      .attach('idFront', PNG, 'front.png').attach('selfie', PNG, 'selfie.png');
    expect(res.status).toBe(403);
  });

  it('requires the ID type, name, consent, the ID photo and the selfie', async () => {
    const base = () => request(app).post('/api/verification').set(auth(host));
    expect((await base().field('legalName', 'Maria Santos').field('consent', 'true').attach('idFront', PNG, 'f.png').attach('selfie', PNG, 's.png')).status).toBe(400);
    expect((await base().field('idType', 'passport').field('legalName', 'Maria Santos').attach('idFront', PNG, 'f.png').attach('selfie', PNG, 's.png')).status).toBe(400);
    expect((await base().field('idType', 'passport').field('legalName', 'Maria Santos').field('consent', 'true').attach('idFront', PNG, 'f.png')).status).toBe(400);
    const notAPhoto = await base().field('idType', 'passport').field('legalName', 'Maria Santos').field('consent', 'true')
      .attach('idFront', Buffer.from('%PDF-1.4 fake'), 'front.pdf').attach('selfie', PNG, 's.png');
    expect(notAPhoto.status).toBe(400);
  });

  it('refuses a second submission while one is under review', async () => {
    await pendingCheckFor(host);
    const res = await request(app).post('/api/verification').set(auth(host))
      .field('idType', 'passport').field('legalName', 'Maria Santos').field('consent', 'true')
      .attach('idFront', PNG, 'f.png').attach('selfie', PNG, 's.png');
    expect(res.status).toBe(409);
  });
});

describe('Superadmin review', () => {
  it('is only for superadmins', async () => {
    expect((await request(app).get('/api/superadmin/verifications').set(auth(host))).status).toBe(403);
  });

  it('lists pending checks with the host, but no photo links', async () => {
    await pendingCheckFor(host);
    const res = await request(app).get('/api/superadmin/verifications?status=pending').set(auth(superadmin));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].user.email).toBe('idv-host@example.test');
    expect(JSON.stringify(res.body.data)).not.toContain('res.cloudinary.com');
  });

  it('approves: the host is verified and told so', async () => {
    const check = await pendingCheckFor(host);
    const res = await request(app).patch(`/api/superadmin/verifications/${check._id}`).set(auth(superadmin)).send({ decision: 'approve' });
    expect(res.status).toBe(200);
    const updated = await User.findById(host._id).lean();
    expect(updated.identity.status).toBe('approved');
    expect(updated.identity.verifiedAt).toBeTruthy();
    expect(await Notification.exists({ user: host._id, title: 'You’re verified' })).toBeTruthy();
    // Reviewing twice is refused.
    expect((await request(app).patch(`/api/superadmin/verifications/${check._id}`).set(auth(superadmin)).send({ decision: 'reject', reason: 'x' })).status).toBe(409);
  });

  it('rejects only with a reason, drops the photos, and lets the host try again', async () => {
    const check = await pendingCheckFor(host);
    expect((await request(app).patch(`/api/superadmin/verifications/${check._id}`).set(auth(superadmin)).send({ decision: 'reject' })).status).toBe(400);
    const res = await request(app).patch(`/api/superadmin/verifications/${check._id}`).set(auth(superadmin)).send({ decision: 'reject', reason: 'The selfie is blurry.' });
    expect(res.status).toBe(200);
    const updated = await User.findById(host._id).lean();
    expect(updated.identity).toMatchObject({ status: 'rejected', rejectReason: 'The selfie is blurry.' });
    const stored = await IdentityVerification.findById(check._id).lean();
    expect(stored.idFront).toBeUndefined();
    expect(stored.selfie).toBeUndefined();
    const blocked = await createPost(host);
    expect(blocked.status).toBe(403);
    expect(blocked.body.message).toMatch(/blurry/);
  });

  it('returns 404 for a bad id', async () => {
    expect((await request(app).patch('/api/superadmin/verifications/not-an-id').set(auth(superadmin)).send({ decision: 'approve' })).status).toBe(404);
  });
});
