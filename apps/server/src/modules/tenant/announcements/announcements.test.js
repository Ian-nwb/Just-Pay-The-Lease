import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../../app.js';
import User from '../../../shared/models/user.model.js';
import Property from '../../../shared/models/property.model.js';
import Announcement from '../../../shared/models/announcements.model.js';
import TenantProfile from '../../../shared/models/tenantProfile.model.js';

let mongoServer;
let tenantToken;
let landlordUser;
let tenantUser;
let property;
let notice;
let otherBuildingNotice;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-12345';

  landlordUser = await User.create({
    firstName: 'Alexander',
    lastName: 'Vance',
    email: 'alexander.vance@example.com',
    password: 'Password123!',
    role: 'landlord',
    status: 'active',
  });

  property = await Property.create({
    name: 'Aura Sky Towers',
    address: '88 Horizon Blvd',
    city: 'Metro Central',
    landlord: landlordUser._id,
  });

  tenantUser = await User.create({
    firstName: 'Sophia',
    lastName: 'Lin',
    email: 'sophia.lin@example.com',
    password: 'Password123!',
    role: 'tenant',
    landlord: landlordUser._id,
    status: 'active',
  });

  tenantToken = jwt.sign(
    { _id: tenantUser._id, id: tenantUser._id, role: 'tenant', email: tenantUser.email },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  );

  await TenantProfile.create({ user: tenantUser._id, property: property._id, status: 'active' });

  notice = await Announcement.create({
    title: 'Water Main Maintenance Notice',
    content: 'Water shutoff will occur tomorrow from 9am to 11am for system maintenance.',
    category: 'General',
    author: landlordUser._id,
    property: property._id,
    isPinned: true,
  });

  const otherProperty = await Property.create({ name: 'Other Tower', address: '1 Elsewhere St', city: 'Metro Central', landlord: landlordUser._id });
  otherBuildingNotice = await Announcement.create({
    title: 'Other building notice',
    content: 'Only for residents of the other building.',
    author: landlordUser._id,
    property: otherProperty._id,
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Tenant Announcements Feed API (/api/tenant/announcements)', () => {
  it('GET /api/tenant/announcements - tenant fetches notice feed', async () => {
    const res = await request(app)
      .get('/api/tenant/announcements')
      .set('Cookie', [`token=${tenantToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.announcements)).toBe(true);
    expect(res.body.announcements.map((a) => a.title)).toEqual(['Water Main Maintenance Notice']);
  });

  it('GET /api/tenant/announcements/:id - tenant views specific announcement details', async () => {
    const res = await request(app)
      .get(`/api/tenant/announcements/${notice._id}`)
      .set('Cookie', [`token=${tenantToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe('Water Main Maintenance Notice');
  });

  it('GET /api/tenant/announcements/:id - hides notices for other buildings', async () => {
    const res = await request(app)
      .get(`/api/tenant/announcements/${otherBuildingNotice._id}`)
      .set('Cookie', [`token=${tenantToken}`]);

    expect(res.status).toBe(404);
  });
});

describe('Announcement privacy', () => {
  const titles = (list) => list.map((a) => a.title).sort();
  const getAs = (token, path) => request(app).get(path).set('Cookie', [`token=${token}`]);

  it('resident dashboard shows notices for their building and for all buildings, not other buildings', async () => {
    const general = await Announcement.create({ title: 'All buildings notice', content: 'For everyone.', author: landlordUser._id });
    const expected = ['All buildings notice', 'Water Main Maintenance Notice'];

    const dash = await getAs(tenantToken, '/api/tenant/dash');
    const feed = await getAs(tenantToken, '/api/tenant/announcements');
    await general.deleteOne();

    expect(titles(dash.body.data.announcements)).toEqual(expected);
    expect(titles(feed.body.announcements)).toEqual(expected);
  });

  it('a resident with no landlord sees no notices', async () => {
    const unassigned = await User.create({ firstName: 'Nina', lastName: 'New', email: 'nina.new@example.com', password: 'Password123!', role: 'tenant', status: 'active' });
    const token = jwt.sign({ id: String(unassigned._id), role: 'tenant' }, process.env.JWT_SECRET, { expiresIn: '1d' });
    await Announcement.create({ title: 'General notice', content: 'For this landlord only.', author: landlordUser._id });

    const feed = await getAs(token, '/api/tenant/announcements');
    const dash = await getAs(token, '/api/tenant/dash');
    const single = await getAs(token, `/api/tenant/announcements/${notice._id}`);

    expect(feed.status).toBe(200);
    expect(feed.body.announcements).toEqual([]);
    expect(dash.body.data.announcements).toEqual([]);
    expect(single.status).toBe(404);
  });
});

describe('Error Handling', () => {
  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app).get('/api/tenant/announcements');
    expect(res.status).toBe(401);
  });

  it('returns 404 when announcement does not exist', async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const res = await request(app)
      .get(`/api/tenant/announcements/${fakeId}`)
      .set('Cookie', [`token=${tenantToken}`]);
    expect(res.status).toBe(404);
  });
});

