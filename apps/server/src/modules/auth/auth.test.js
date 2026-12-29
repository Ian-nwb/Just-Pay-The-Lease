import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../../app.js';
import User from '../../shared/models/user.model.js';

let mongoServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-12345';
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Authentication Module API (/api/auth)', () => {
  let authToken;

  it('POST /api/auth/signup - should register a new landlord account', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        firstName: 'Alexander',
        lastName: 'Vance',
        email: 'vance.landlord@example.com',
        password: 'Password123!',
        phone: '+1 (555) 123-4567',
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.user.email).toBe('vance.landlord@example.com');
    expect(res.body.user.role).toBe('landlord');
  });

  it('POST /api/auth/signup - should reject duplicate email', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        firstName: 'Alexander',
        lastName: 'Vance',
        email: 'vance.landlord@example.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/auth/signup - should reject weak password', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        firstName: 'Jane',
        lastName: 'Doe',
        email: 'jane.doe@example.com',
        password: 'weak',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('POST /api/auth/login - should authenticate valid landlord and return token & cookie', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'vance.landlord@example.com',
        password: 'Password123!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(res.body.role).toBe('landlord');
    expect(res.headers['set-cookie']).toBeDefined();

    authToken = res.body.token;
  });

  it('POST /api/auth/login - should reject invalid password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'vance.landlord@example.com',
        password: 'WrongPassword!',
      });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('PATCH /api/auth/profile - persists allowlisted landlord settings only', async () => {
    const res = await request(app)
      .patch('/api/auth/profile')
      .set('Cookie', [`token=${authToken}`])
      .send({
        company: 'Harbor Rentals',
        officePhone: '+63 2 8123 4567',
        preferences: {
          currency: 'PHP',
          timezone: 'Asia/Manila',
          alerts: { newTicket: false, dailySummaryEmail: true, injected: true },
          onboardingCompleted: true,
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.user.company).toBe('Harbor Rentals');
    expect(res.body.user.preferences.alerts).toEqual({ newTicket: false, dailySummaryEmail: true });
    expect(res.body.user.preferences.onboardingCompleted).toBeUndefined();
    const persisted = await User.findOne({ email: 'vance.landlord@example.com' }).lean();
    expect(persisted.preferences.timezone).toBe('Asia/Manila');
  });

  it('PATCH /api/auth/profile - rejects invalid landlord timezone', async () => {
    const res = await request(app)
      .patch('/api/auth/profile')
      .set('Cookie', [`token=${authToken}`])
      .send({ preferences: { timezone: 'Not/A_Timezone' } });

    expect(res.status).toBe(400);
  });

  it('PATCH /api/auth/change-password - should change password for authenticated user', async () => {
    const res = await request(app)
      .patch('/api/auth/change-password')
      .set('Cookie', [`token=${authToken}`])
      .send({
        currentPassword: 'Password123!',
        newPassword: 'NewPassword2026!',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('POST /api/auth/logout - should clear cookie session', async () => {
    const res = await request(app)
      .post('/api/auth/logout');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.headers['set-cookie']).toBeDefined();
  });
});

describe('Mobile logins', () => {
  const DAY = 24 * 60 * 60;
  const resident = { email: 'mobile.resident@example.com', password: 'Password123!' };
  const login = (body) => request(app).post('/api/auth/login').send(body);
  const me = (token) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
  const lifetime = (token) => { const { exp, iat } = jwt.decode(token); return exp - iat; };
  let user;

  beforeAll(async () => {
    user = await User.create({ firstName: 'Mobile', lastName: 'Resident', role: 'tenant', status: 'active', ...resident });
    await User.create({ firstName: 'Mobile', lastName: 'Landlord', role: 'landlord', status: 'active', email: 'mobile.landlord@example.com', password: resident.password });
  });

  it('last 30 days on the app for everyone but superadmins', async () => {
    const app30 = await login({ ...resident, portal: 'tenant', client: 'mobile' });
    const web = await login({ ...resident, portal: 'tenant' });
    const landlord = await login({ email: 'mobile.landlord@example.com', password: resident.password, client: 'mobile' });
    expect(lifetime(app30.body.token)).toBe(30 * DAY);
    expect(lifetime(web.body.token)).toBeLessThan(30 * DAY);
    expect(lifetime(landlord.body.token)).toBe(30 * DAY);

    await User.create({ firstName: 'Mobile', lastName: 'Admin', role: 'superadmin', status: 'active', email: 'mobile.admin@example.com', password: resident.password });
    const admin = await login({ email: 'mobile.admin@example.com', password: resident.password, client: 'mobile' });
    if (admin.body.token) expect(lifetime(admin.body.token)).toBe(lifetime(web.body.token));
  });

  it('end when the password changes, without ending web logins', async () => {
    const issuedAt = Math.floor(Date.now() / 1000) - 60;
    const sign = (extra) => jwt.sign({ id: String(user._id), role: 'tenant', iat: issuedAt, ...extra }, process.env.JWT_SECRET, { expiresIn: '30d' });
    const oldMobile = sign({ client: 'mobile' });
    const oldWeb = sign({});
    expect((await me(oldMobile)).status).toBe(200);

    const changed = await request(app).patch('/api/auth/change-password').set('Authorization', `Bearer ${oldWeb}`)
      .send({ currentPassword: resident.password, newPassword: 'NewPassword2026!' });
    expect(changed.status).toBe(200);
    expect((await me(oldMobile)).status).toBe(401);
    expect((await me(oldWeb)).status).toBe(200);

    const again = await login({ email: resident.email, password: 'NewPassword2026!', portal: 'tenant', client: 'mobile' });
    expect((await me(again.body.token)).status).toBe(200);
  });
});

describe('Email verification', () => {
  const prevSetting = process.env.EMAIL_VERIFICATION;

  afterEach(() => {
    if (prevSetting === undefined) delete process.env.EMAIL_VERIFICATION;
    else process.env.EMAIL_VERIFICATION = prevSetting;
  });

  it('marks new self-signups unverified, gates Market actions when required, and verifies via 6-digit code', async () => {
    process.env.EMAIL_VERIFICATION = 'required';
    const email = 'verify.me@example.com';
    const password = 'Password123!';

    const signup = await request(app).post('/api/auth/signup/tenant').send({ firstName: 'New', lastName: 'Renter', email, password });
    expect(signup.status).toBe(201);
    expect(signup.body.user.emailVerified).toBe(false);

    const loggedIn = await request(app).post('/api/auth/login').send({ email, password });
    expect(loggedIn.status).toBe(200);
    expect(loggedIn.body.user.emailVerified).toBe(false);
    const token = loggedIn.body.token;

    // Unverified account is blocked from starting a Market chat when EMAIL_VERIFICATION=required.
    const blocked = await request(app).post('/api/market/chats').set('Authorization', `Bearer ${token}`).send({ hostId: '000000000000000000000001' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Immediate resend hits the 60-second cooldown.
    const tooSoon = await request(app).post('/api/auth/resend-verification').set('Authorization', `Bearer ${token}`);
    expect(tooSoon.status).toBe(429);

    // Issue a fresh known token/code via the model method and verify by code.
    const doc = await User.findOne({ email });
    const { code } = doc.createEmailVerification();
    await doc.save({ validateBeforeSave: false });

    const verified = await request(app).post('/api/auth/verify-email').set('Authorization', `Bearer ${token}`).send({ code });
    expect(verified.status).toBe(200);
    expect(verified.body.user.emailVerified).toBe(true);

    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.emailVerified).toBe(true);
  });

  it('verifies via link token and keeps existing accounts verified by default', async () => {
    const existing = await User.create({ firstName: 'Old', lastName: 'User', email: 'existing.verified@example.com', password: 'Password123!', role: 'landlord', status: 'active' });
    expect(existing.emailVerified).toBe(true);

    const fresh = await User.create({ firstName: 'Link', lastName: 'User', email: 'link.verify@example.com', password: 'Password123!', role: 'landlord', status: 'active', emailVerified: false });
    const { rawToken } = fresh.createEmailVerification();
    await fresh.save({ validateBeforeSave: false });

    const bad = await request(app).post('/api/auth/verify-email').send({ token: 'wrong-token' });
    expect(bad.status).toBe(400);

    const ok = await request(app).post('/api/auth/verify-email').send({ token: rawToken });
    expect(ok.status).toBe(200);
    expect(ok.body.user.emailVerified).toBe(true);
  });
});
