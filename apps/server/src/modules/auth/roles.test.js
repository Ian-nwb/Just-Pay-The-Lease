import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../../app.js';
import User from '../../shared/models/user.model.js';

/* One account, several roles: sign-up, linking as a resident, hosting, switching, removal. */
let memoryServer;
let landlordToken;
const PASSWORD = 'Password123';

const login = async (email, password = PASSWORD) => (await request(app).post('/api/auth/login').send({ email, password })).body;
const auth = (token) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'roles-isolated-test-secret';
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  await User.create({ firstName: 'Lana', lastName: 'Owner', email: 'roles-landlord@example.test', password: PASSWORD, role: 'landlord', status: 'active', onboardingCompleted: true });
  await User.create({ firstName: 'Paz', lastName: 'Manager', email: 'roles-pm@example.test', password: PASSWORD, role: 'staff', staffType: 'property_manager', landlord: (await User.findOne({ email: 'roles-landlord@example.test' }))._id, status: 'active' });
  landlordToken = (await login('roles-landlord@example.test')).token;
});

afterAll(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

describe('Multi-role accounts', () => {
  const email = 'roles-renter@example.test';

  it('starts a self sign-up as a renter with one role', async () => {
    expect((await request(app).post('/api/auth/signup/tenant').send({ firstName: 'Nina', lastName: 'Reyes', email, password: PASSWORD })).status).toBe(201);
    const session = await login(email);
    expect(session.user.role).toBe('tenant');
    expect(session.user.roles).toEqual(['tenant']);
    expect((await User.findOne({ email })).selfRegistered).toBe(true);
  });

  it('links an existing account when a landlord adds them as a resident', async () => {
    const res = await request(app).post('/api/landlord/tenantdirectory').set(auth(landlordToken))
      .send({ firstName: 'Nina', lastName: 'Reyes', email, phone: '09170000000', unitId: 'pre_add_unassigned' });
    expect(res.status).toBe(201);
    const data = res.body.data || res.body;
    expect(data.linkedExistingAccount).toBe(true);
    expect(data.temporaryPassword).toBeUndefined();
    const list = await request(app).get('/api/landlord/tenantdirectory').set(auth(landlordToken));
    expect(JSON.stringify(list.body)).toContain(email);
  });

  it('adds hosting, switches roles and keeps the main role for sign-in', async () => {
    const renter = await login(email);
    const hosting = await request(app).post('/api/auth/start-hosting').set(auth(renter.token));
    expect(hosting.status).toBe(200);
    expect(hosting.body.user.role).toBe('landlord');
    expect(hosting.body.user.roles).toEqual(expect.arrayContaining(['tenant', 'landlord']));
    expect((await request(app).get('/api/landlord/properties').set(auth(hosting.body.token))).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set(auth(hosting.body.token))).body.user.role).toBe('landlord');

    const home = await request(app).post('/api/auth/switch-role').set(auth(hosting.body.token)).send({ role: 'tenant' });
    expect(home.body.user.role).toBe('tenant');
    expect((await request(app).get('/api/landlord/properties').set(auth(home.body.token))).status).toBe(403);
    expect((await request(app).post('/api/auth/switch-role').set(auth(home.body.token)).send({ role: 'business' })).status).toBe(403);
    expect((await login(email)).user.role).toBe('tenant');
  });

  it('only unlinks a self-registered account when the landlord removes the resident', async () => {
    const user = await User.findOne({ email });
    expect((await request(app).delete(`/api/landlord/tenantdirectory/${user._id}`).set(auth(landlordToken))).status).toBe(200);
    const after = await User.findById(user._id).lean();
    expect(after).not.toBeNull();
    expect(after.landlord).toBeNull();
    expect(after.roles).toEqual(expect.arrayContaining(['tenant', 'landlord']));
  });

  it('lets a renter cancel an unfinished host setup', async () => {
    const renterEmail = 'roles-cancel@example.test';
    await request(app).post('/api/auth/signup/tenant').send({ firstName: 'Cora', lastName: 'Lim', email: renterEmail, password: PASSWORD });
    const renter = await login(renterEmail);
    const hosting = await request(app).post('/api/auth/start-hosting').set(auth(renter.token));
    expect(hosting.body.user.hostingPending).toBe(true);
    expect((await request(app).post('/api/landlord/onboarding/plan').set(auth(hosting.body.token)).send({ plan: 'pro' })).status).toBe(402);
    const back = await request(app).post('/api/auth/stop-hosting').set(auth(hosting.body.token));
    expect(back.status).toBe(200);
    expect(back.body.user.roles).toEqual(['tenant']);
    expect(back.body.user.role).toBe('tenant');
  });

  it('keeps staff single-role', async () => {
    const pm = await login('roles-pm@example.test');
    expect((await request(app).post('/api/auth/start-hosting').set(auth(pm.token))).status).toBe(403);
  });
});
