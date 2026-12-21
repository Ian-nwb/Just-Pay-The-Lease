import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../../app.js';
import User from '../../shared/models/user.model.js';
import MarketPost from '../../shared/models/marketPost.model.js';
import MarketActivity from '../../shared/models/marketActivity.model.js';
import { buildProfile, clearCachedOrders } from './forYou.service.js';

/*
 * For you feed, API side. FEED_SERVICE_URL is left unset, so these cover the profile, the
 * trending fallback, paging and activity logging. The ranking itself is tested in apps/feed.
 */
let memoryServer;
let host;
let member;
const auth = (user) => ({ Authorization: `Bearer ${jwt.sign({ id: String(user._id), role: user.role }, process.env.JWT_SECRET)}` });

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'foryou-isolated-test-secret';
  delete process.env.FEED_SERVICE_URL;
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  host = await User.create({ firstName: 'Hana', lastName: 'Host', email: 'fy-host@example.test', password: 'Password123', role: 'landlord', status: 'active', onboardingCompleted: true });
  member = await User.create({ firstName: 'Mia', lastName: 'Member', email: 'fy-member@example.test', password: 'Password123', role: 'tenant', status: 'active' });
  for (let i = 0; i < 14; i += 1) {
    await MarketPost.create({ authorId: host._id, title: `Post ${i}`, location: i % 2 ? 'Cebu City' : 'Makati City', listingType: 'renting', status: 'active', createdAt: new Date(Date.now() - i * 3600e3) });
  }
});

afterAll(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

beforeEach(() => clearCachedOrders());

describe('Market For you feed', () => {
  it('is the default sort and pages through every post once', async () => {
    const seen = [];
    let cursor = null;
    do {
      const res = await request(app).get(`/api/market/posts${cursor ? `?cursor=${cursor}` : ''}`);
      expect(res.status).toBe(200);
      expect(res.body.data.sort).toBe('foryou');
      seen.push(...res.body.data.items.map((post) => post._id));
      cursor = res.body.data.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(14);
    expect(new Set(seen).size).toBe(14);
  });

  it('records searches and opened posts for members only', async () => {
    expect((await request(app).post('/api/market/activity').set(auth(member)).send({ kind: 'search', query: 'Cebu' })).body.data.recorded).toBe(true);
    expect((await request(app).post('/api/market/activity').send({ kind: 'search', query: 'Cebu' })).body.data.recorded).toBe(false);
    const post = await MarketPost.findOne({ location: 'Cebu City' });
    await request(app).get(`/api/market/posts/${post._id}`).set(auth(member));
    await new Promise((resolve) => { setTimeout(resolve, 100); });
    expect(await MarketActivity.countDocuments({ userId: member._id })).toBe(2);
  });

  it('builds a profile from what the member did', async () => {
    const profile = await buildProfile({ id: String(member._id), role: 'tenant' });
    expect(Object.keys(profile.locations).join(' ')).toMatch(/cebu/i);
    expect(profile.authors[String(host._id)]).toBeGreaterThan(0);
    expect(profile.seen).toHaveLength(1);
  });

  it('keeps New and Top working, and rejects a bad activity kind', async () => {
    expect((await request(app).get('/api/market/posts?sort=new')).body.data.items[0].title).toBe('Post 0');
    expect((await request(app).get('/api/market/posts?sort=top')).status).toBe(200);
    expect((await request(app).post('/api/market/activity').set(auth(member)).send({ kind: 'like' })).status).toBe(400);
  });

  it('never recommends a host their own posts', async () => {
    const res = await request(app).get('/api/market/posts').set(auth(host));
    expect(res.body.data.items).toHaveLength(0);
  });
});
