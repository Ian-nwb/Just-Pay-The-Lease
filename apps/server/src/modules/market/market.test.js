import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../app.js';
import User from '../../shared/models/user.model.js';
import MarketPost from '../../shared/models/marketPost.model.js';
import MarketConversation from '../../shared/models/marketConversation.model.js';
import MarketMessage from '../../shared/models/marketMessage.model.js';
import StayBookingRequest from '../../shared/models/stayBookingRequest.model.js';

// A valid 1x1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

let memoryServer;
let landlord;
let otherLandlord;
let tenant;
let otherTenant;
let landlordToken;
let otherLandlordToken;
let tenantToken;
let otherTenantToken;

const tokenFor = (user) => jwt.sign({ id: user._id, _id: user._id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
const auth = (token) => ({ Authorization: `Bearer ${token}` });

/** A calendar date `days` from today, as YYYY-MM-DD (Manila is ahead of UTC, so +2 keeps it in the future). */
function dayFromNow(days) {
  const date = new Date(Date.now() + days * 86400000);
  return date.toISOString().slice(0, 10);
}

async function createPost(token, fields = {}) {
  const req = request(app).post('/api/market/posts').set(auth(token))
    .field('title', fields.title || 'Sunny 1BR near Banawe')
    .field('body', fields.body ?? 'Walk to the MRT. Available January.')
    .field('listingType', fields.listingType || 'renting')
    .field('location', 'Banawe, QC');
  if (fields.photo !== false) req.attach('photos', PNG, { filename: 'unit.png', contentType: 'image/png' });
  return req;
}

async function createStay(token, fields = {}) {
  return request(app).post('/api/market/stays').set(auth(token))
    .field('title', fields.title || 'Azure Urban Resort 1BR')
    .field('stayType', fields.stayType || 'condo')
    .field('location', fields.location || 'Parañaque')
    .field('pricePerNight', String(fields.pricePerNight || 2800))
    .field('maxGuests', String(fields.maxGuests || 4))
    .field('bedrooms', '1')
    .field('amenities', JSON.stringify(fields.amenities || ['Pool', 'Wi-Fi']))
    .attach('photos', PNG, { filename: 'stay.png', contentType: 'image/png' });
}

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'market-isolated-test-secret';
  // Use the simulated Cloudinary upload path.
  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  await Promise.all(mongoose.modelNames().map((name) => mongoose.model(name).init()));
  landlord = await User.create({ firstName: 'Rafael', lastName: 'Dizon', email: 'market-landlord@example.test', password: 'Password123!', role: 'landlord', status: 'active', company: 'Dizon Realty' });
  otherLandlord = await User.create({ firstName: 'Liza', lastName: 'Host', email: 'market-landlord2@example.test', password: 'Password123!', role: 'landlord', status: 'active' });
  tenant = await User.create({ firstName: 'Andrea', lastName: 'Reyes', email: 'market-tenant@example.test', password: 'Password123!', role: 'tenant', status: 'active' });
  otherTenant = await User.create({ firstName: 'Paolo', lastName: 'Mendoza', email: 'market-tenant2@example.test', password: 'Password123!', role: 'tenant', status: 'active' });
  landlordToken = tokenFor(landlord);
  otherLandlordToken = tokenFor(otherLandlord);
  tenantToken = tokenFor(tenant);
  otherTenantToken = tokenFor(otherTenant);
});

afterAll(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

describe('Market feed posts', () => {
  it('lets hosts publish and blocks tenants and guests', async () => {
    const created = await createPost(landlordToken);
    expect(created.status).toBe(201);
    expect(created.body.data.media).toHaveLength(1);
    expect(created.body.data.isOwner).toBe(true);
    expect(created.body.data.author.name).toBe('Rafael Dizon');
    expect(created.body.data.author).not.toHaveProperty('email');

    expect((await createPost(tenantToken)).status).toBe(403);
    expect((await request(app).post('/api/market/posts').field('title', 'Guest post')).status).toBe(401);
  });

  it('requires a title and either a description or a photo', async () => {
    expect((await createPost(landlordToken, { title: ' ' })).status).toBe(400);
    expect((await createPost(landlordToken, { body: '', photo: false })).status).toBe(400);
    expect((await createPost(landlordToken, { body: 'Text only is fine', photo: false })).status).toBe(201);
  });

  it('serves the feed to guests with neutral viewer state and no comment fields', async () => {
    const res = await request(app).get('/api/market/posts');
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThan(0);
    for (const post of res.body.data.items) {
      expect(post.userVote).toBe(0);
      expect(post.isBookmarked).toBe(false);
      expect(post).not.toHaveProperty('comments');
      expect(post).not.toHaveProperty('commentCount');
    }
  });

  it('treats an invalid token on a public route as a guest instead of failing', async () => {
    const res = await request(app).get('/api/market/posts').set(auth('not-a-real-token'));
    expect(res.status).toBe(200);
  });

  it('keeps vote counters consistent through up, down, repeat and clear', async () => {
    const post = (await createPost(landlordToken, { title: 'Vote target' })).body.data;
    const vote = (token, value) => request(app).post(`/api/market/posts/${post._id}/vote`).set(auth(token)).send({ value });

    let res = await vote(tenantToken, 1);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ userVote: 1, upvoteCount: 1, downvoteCount: 0, score: 1 });
    res = await vote(tenantToken, 1);
    expect(res.body.data).toMatchObject({ upvoteCount: 1, score: 1 });
    res = await vote(otherTenantToken, -1);
    expect(res.body.data).toMatchObject({ upvoteCount: 1, downvoteCount: 1, score: 0 });
    res = await vote(tenantToken, -1);
    expect(res.body.data).toMatchObject({ userVote: -1, upvoteCount: 0, downvoteCount: 2, score: -2 });
    res = await vote(tenantToken, 0);
    expect(res.body.data).toMatchObject({ userVote: 0, upvoteCount: 0, downvoteCount: 1, score: -1 });

    expect((await vote(tenantToken, 5)).status).toBe(400);
    expect((await request(app).post(`/api/market/posts/${post._id}/vote`).send({ value: 1 })).status).toBe(401);

    const feed = await request(app).get('/api/market/posts').set(auth(otherTenantToken));
    expect(feed.body.data.items.find((item) => item._id === post._id).userVote).toBe(-1);
  });

  it('lets only the author edit or archive a post', async () => {
    const post = (await createPost(landlordToken, { title: 'Editable' })).body.data;
    const edit = await request(app).patch(`/api/market/posts/${post._id}`).set(auth(landlordToken))
      .field('title', 'Edited title').field('size', '45 sqm').field('keepMedia', JSON.stringify([]))
      .field('body', 'Still has text');
    expect(edit.status).toBe(200);
    expect(edit.body.data).toMatchObject({ title: 'Edited title', size: '45 sqm' });
    expect(edit.body.data.media).toHaveLength(0);

    expect((await request(app).patch(`/api/market/posts/${post._id}`).set(auth(otherLandlordToken)).field('title', 'Hijack')).status).toBe(403);
    expect((await request(app).delete(`/api/market/posts/${post._id}`).set(auth(otherLandlordToken))).status).toBe(403);
    expect((await request(app).delete(`/api/market/posts/${post._id}`).set(auth(landlordToken))).status).toBe(200);
    expect((await request(app).get(`/api/market/posts/${post._id}`)).status).toBe(404);
  });
});

describe('Market bookmarks', () => {
  it('sets, repeats, toggles and lists bookmarks for posts and stays', async () => {
    const post = (await createPost(landlordToken, { title: 'Bookmark me' })).body.data;
    const stay = (await createStay(landlordToken, { title: 'Bookmark stay' })).body.data;

    let res = await request(app).post(`/api/market/bookmarks/${post._id}`).set(auth(tenantToken)).send({ bookmarked: true });
    expect(res.body.data.bookmarked).toBe(true);
    res = await request(app).post(`/api/market/bookmarks/${post._id}`).set(auth(tenantToken)).send({ bookmarked: true });
    expect(res.body.data.bookmarked).toBe(true);
    res = await request(app).post(`/api/market/bookmarks/stays/${stay._id}`).set(auth(tenantToken)).send({});
    expect(res.body.data.bookmarked).toBe(true);

    const list = await request(app).get('/api/market/bookmarks').set(auth(tenantToken));
    expect(list.status).toBe(200);
    const saved = list.body.data.find((row) => row.targetId === post._id);
    expect(saved).toMatchObject({ targetType: 'post', title: 'Bookmark me', authorName: 'Rafael Dizon' });
    expect(saved.createdAt).toBeTruthy();
    expect(list.body.data.some((row) => row.targetType === 'stay' && row.targetId === stay._id)).toBe(true);

    res = await request(app).post(`/api/market/bookmarks/${post._id}`).set(auth(tenantToken)).send({});
    expect(res.body.data.bookmarked).toBe(false);
    expect((await request(app).get('/api/market/bookmarks')).status).toBe(401);
  });
});

describe('Quick Stays and Request to Book', () => {
  let condo;

  beforeAll(async () => {
    condo = (await createStay(landlordToken, { title: 'Condo for booking', location: 'Makati', maxGuests: 3 })).body.data;
    await createStay(otherLandlordToken, { title: 'Harbor Hotel Deluxe', stayType: 'hotel', location: 'Pasay', pricePerNight: 4200, amenities: ['Wi-Fi'] });
  });

  it('lets hosts list stays but not tenants', async () => {
    expect(condo.bookingMode).toBe('request');
    expect((await createStay(tenantToken)).status).toBe(403);
    const instant = await request(app).post('/api/market/stays').set(auth(landlordToken))
      .field('title', 'Instant').field('stayType', 'condo').field('location', 'QC').field('pricePerNight', '1000')
      .field('maxGuests', '2').field('bookingMode', 'instant').attach('photos', PNG, { filename: 'a.png', contentType: 'image/png' });
    expect(instant.status).toBe(400);
  });

  it('filters the public grid by type, guests, location and amenities', async () => {
    let res = await request(app).get('/api/market/stays').query({ stayType: 'hotel' });
    expect(res.status).toBe(200);
    expect(res.body.data.items.every((stay) => stay.stayType === 'hotel')).toBe(true);
    res = await request(app).get('/api/market/stays').query({ guests: 4 });
    expect(res.body.data.items.some((stay) => stay._id === condo._id)).toBe(false);
    res = await request(app).get('/api/market/stays').query({ location: 'makati' });
    expect(res.body.data.items.map((stay) => stay._id)).toContain(condo._id);
    res = await request(app).get('/api/market/stays').query({ amenities: 'Pool' });
    expect(res.body.data.items.every((stay) => stay.amenities.includes('Pool'))).toBe(true);
    res = await request(app).get('/api/market/stays').query({ location: '(((' });
    expect(res.status).toBe(200);
  });

  it('accepts booking requests from tenants and other landlords, never the host, and prices them on the server', async () => {
    const body = { checkIn: dayFromNow(10), checkOut: dayFromNow(13), guests: 2, totalPrice: 1 };
    const res = await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(tenantToken)).send(body);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'pending', nights: 3, totalPrice: 2800 * 3, checkIn: body.checkIn, checkOut: body.checkOut });

    // Another landlord can book (as a traveller); the host can't book their own stay.
    const asLandlord = await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(otherLandlordToken)).send({ ...body, checkIn: dayFromNow(40), checkOut: dayFromNow(42) });
    expect(asLandlord.status).toBe(201);
    const ownStay = await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(landlordToken)).send(body);
    expect(ownStay.status).toBe(409);
    expect(ownStay.body.message).toMatch(/your own stay/i);
    expect((await request(app).post(`/api/market/stays/${condo._id}/bookings`).send(body)).status).toBe(401);

    expect((await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(tenantToken)).send(body)).status).toBe(409);
    expect((await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(tenantToken)).send({ ...body, checkIn: dayFromNow(-3), checkOut: dayFromNow(-1) })).status).toBe(400);
    expect((await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(tenantToken)).send({ ...body, guests: 9 })).status).toBe(400);
  });

  it('lets the host approve, blocks a second overlapping condo approval and hides the condo for those dates', async () => {
    const checkIn = dayFromNow(20);
    const checkOut = dayFromNow(22);
    const first = await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(tenantToken)).send({ checkIn, checkOut, guests: 1 });
    const second = await request(app).post(`/api/market/stays/${condo._id}/bookings`).set(auth(otherTenantToken)).send({ checkIn, checkOut, guests: 1 });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const incoming = await request(app).get('/api/market/bookings/incoming').query({ status: 'pending' }).set(auth(landlordToken));
    expect(incoming.body.data.some((booking) => booking._id === first.body.data._id && booking.tenant.name === 'Andrea Reyes')).toBe(true);

    expect((await request(app).patch(`/api/market/bookings/${first.body.data._id}`).set(auth(otherLandlordToken)).send({ status: 'approved' })).status).toBe(404);
    const approved = await request(app).patch(`/api/market/bookings/${first.body.data._id}`).set(auth(landlordToken)).send({ status: 'approved' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('approved');
    const clash = await request(app).patch(`/api/market/bookings/${second.body.data._id}`).set(auth(landlordToken)).send({ status: 'approved' });
    expect(clash.status).toBe(409);
    const declined = await request(app).patch(`/api/market/bookings/${second.body.data._id}`).set(auth(landlordToken)).send({ status: 'declined' });
    expect(declined.body.data.status).toBe('declined');

    const search = await request(app).get('/api/market/stays').query({ checkIn, checkOut });
    expect(search.body.data.items.some((stay) => stay._id === condo._id)).toBe(false);

    const mine = await request(app).get('/api/market/bookings/mine').set(auth(tenantToken));
    expect(mine.body.data.find((booking) => booking._id === first.body.data._id).status).toBe('approved');
    const cancelled = await request(app).patch(`/api/market/bookings/${first.body.data._id}/cancel`).set(auth(tenantToken));
    expect(cancelled.body.data.status).toBe('cancelled');
    expect((await StayBookingRequest.findById(first.body.data._id)).status).toBe('cancelled');
  });
});

describe('Market inquiry chat', () => {
  let post;

  beforeAll(async () => {
    post = (await createPost(landlordToken, { title: 'Chat about this unit' })).body.data;
    const saved = await request(app).put('/api/market/auto-reply').set(auth(landlordToken)).send({ enabled: true, message: 'Thanks! I will reply soon.' });
    expect(saved.status).toBe(200);
  });

  it('sends the auto-reply once and keeps the thread unread for the host until they open it', async () => {
    const started = await request(app).post('/api/market/chats').set(auth(tenantToken)).send({ postId: post._id, initialMessage: 'Is this still available?' });
    expect(started.status).toBe(201);
    const conversationId = started.body.data.conversation._id;

    const thread = await request(app).get(`/api/market/chats/${conversationId}/messages`).set(auth(tenantToken));
    expect(thread.body.data.messages.map((m) => [m.text, m.isAutomated])).toEqual([
      ['Is this still available?', false],
      ['Thanks! I will reply soon.', true],
    ]);

    let stored = await MarketConversation.findById(conversationId).lean();
    expect(stored.ownerUnreadCount).toBe(1);
    expect(stored.inquirerUnreadCount).toBe(1);
    expect(stored.autoReplySent).toBe(true);

    await request(app).post(`/api/market/chats/${conversationId}/messages`).set(auth(tenantToken)).send({ text: 'Can I visit Saturday?' });
    expect(await MarketMessage.countDocuments({ conversationId, isAutomated: true })).toBe(1);

    const hostList = await request(app).get('/api/market/chats').set(auth(landlordToken));
    const row = hostList.body.data.conversations.find((c) => c._id === conversationId);
    expect(row).toMatchObject({ role: 'owner', unreadCount: 2 });
    expect(hostList.body.data.unreadTotal).toBeGreaterThanOrEqual(2);

    const read = await request(app).post(`/api/market/chats/${conversationId}/read`).set(auth(landlordToken));
    expect(read.status).toBe(200);
    stored = await MarketConversation.findById(conversationId).lean();
    expect(stored.ownerUnreadCount).toBe(0);
    expect(stored.inquirerUnreadCount).toBe(1);
  });

  it('reuses the thread for the same listing and keeps outsiders out', async () => {
    const first = await request(app).post('/api/market/chats').set(auth(otherTenantToken)).send({ postId: post._id });
    const again = await request(app).post('/api/market/chats').set(auth(otherTenantToken)).send({ postId: post._id });
    expect(again.body.data.conversation._id).toBe(first.body.data.conversation._id);
    expect((await request(app).get(`/api/market/chats/${first.body.data.conversation._id}/messages`).set(auth(tenantToken))).status).toBe(404);
    expect((await request(app).post('/api/market/chats').set(auth(landlordToken)).send({ postId: post._id })).status).toBe(400);
  });

  it('rejects photos from tenants and photos over 10 MB from hosts', async () => {
    const started = await request(app).post('/api/market/chats').set(auth(tenantToken)).send({ postId: post._id });
    const conversationId = started.body.data.conversation._id;

    const fromTenant = await request(app).post(`/api/market/chats/${conversationId}/messages`).set(auth(tenantToken))
      .field('text', 'photo').attach('image', PNG, { filename: 'me.png', contentType: 'image/png' });
    expect(fromTenant.status).toBe(403);

    const tooLarge = Buffer.concat([PNG, Buffer.alloc(10 * 1024 * 1024 + 1)]);
    const big = await request(app).post(`/api/market/chats/${conversationId}/messages`).set(auth(landlordToken))
      .attach('image', tooLarge, { filename: 'big.png', contentType: 'image/png' });
    expect(big.status).toBe(413);

    const ok = await request(app).post(`/api/market/chats/${conversationId}/messages`).set(auth(landlordToken))
      .field('text', 'Here is the view').attach('image', PNG, { filename: 'view.png', contentType: 'image/png' });
    expect(ok.status).toBe(201);
    expect(ok.body.data.imageUrl).toBeTruthy();
  });
});

describe('Tenant self sign-up', () => {
  it('creates an unlinked tenant account that can sign in', async () => {
    const payload = { firstName: 'Lia', lastName: 'Santos', email: 'lia.market@example.test', password: 'Password123' };
    const res = await request(app).post('/api/auth/signup/tenant').send(payload);
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('tenant');
    const stored = await User.findOne({ email: payload.email }).lean();
    expect(stored.landlord).toBeNull();
    expect((await request(app).post('/api/auth/signup/tenant').send(payload)).status).toBe(409);
    const login = await request(app).post('/api/auth/login').send({ email: payload.email, password: payload.password });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('tenant');
  });
});

describe('Market post counters', () => {
  it('never drift below zero after clearing votes', async () => {
    const counters = await MarketPost.find({}).select('upvoteCount downvoteCount').lean();
    expect(counters.every((post) => post.upvoteCount >= 0 && post.downvoteCount >= 0)).toBe(true);
  });
});

describe('Market roles: property managers, technicians and companies', () => {
  let manager;
  let technician;
  let company;
  let managerToken;
  let technicianToken;
  let companyToken;

  beforeAll(async () => {
    manager = await User.create({ firstName: 'Kristine', lastName: 'Bautista', email: 'market-pm@example.test', password: 'Password123!', role: 'staff', staffType: 'property_manager', landlord: landlord._id, status: 'active' });
    technician = await User.create({ firstName: 'Ramil', lastName: 'Tolentino', email: 'market-tech@example.test', password: 'Password123!', role: 'staff', staffType: 'technician', landlord: landlord._id, status: 'active' });
    company = await User.create({ firstName: 'Marisol', lastName: 'Cruz', email: 'market-company@example.test', password: 'Password123!', role: 'business', company: 'Harbor View Hotel', status: 'active' });
    managerToken = tokenFor(manager);
    technicianToken = tokenFor(technician);
    companyToken = tokenFor(company);
  });

  it('lets a property manager publish and edit for their landlord, but not bookmark', async () => {
    const created = await createPost(managerToken, { title: 'Posted by the property manager' });
    expect(created.status).toBe(201);
    expect(created.body.data.author.name).toBe('Rafael Dizon');
    expect(created.body.data.isOwner).toBe(true);
    const mine = await request(app).get('/api/market/posts/mine').set(auth(landlordToken));
    expect(mine.body.data.some((post) => post._id === created.body.data._id)).toBe(true);
    expect((await request(app).post(`/api/market/bookmarks/${created.body.data._id}`).set(auth(managerToken)).send({ bookmarked: true })).status).toBe(403);
  });

  it('lets a property manager answer the landlord inbox; the reply is labelled and stops the auto-reply', async () => {
    const post = (await createPost(landlordToken, { title: 'Team inbox post' })).body.data;
    const started = await request(app).post('/api/market/chats').set(auth(otherTenantToken)).send({ postId: post._id, initialMessage: 'Hello?' });
    const conversationId = started.body.data.conversation._id;
    const inbox = await request(app).get('/api/market/chats').set(auth(managerToken));
    expect(inbox.body.data.conversations.find((c) => c._id === conversationId).role).toBe('owner');

    const reply = await request(app).post(`/api/market/chats/${conversationId}/messages`).set(auth(managerToken)).send({ text: 'Yes, still available.' });
    expect(reply.status).toBe(201);
    expect(reply.body.data.isMine).toBe(true);
    const seenByTenant = await request(app).get(`/api/market/chats/${conversationId}/messages`).set(auth(otherTenantToken));
    const fromManager = seenByTenant.body.data.messages.find((m) => m.text === 'Yes, still available.');
    expect(fromManager.isMine).toBe(false);
    expect(fromManager.senderLabel).toBe('Kristine Bautista · Dizon Realty');
    expect((await MarketConversation.findById(conversationId).lean()).inquirerUnreadCount).toBeGreaterThanOrEqual(1);
  });

  it('keeps technicians to browsing', async () => {
    expect((await request(app).get('/api/market/posts').set(auth(technicianToken))).status).toBe(200);
    expect((await createPost(technicianToken)).status).toBe(403);
    expect((await request(app).get('/api/market/chats').set(auth(technicianToken))).status).toBe(403);
    expect((await request(app).get('/api/market/bookings/incoming').set(auth(technicianToken))).status).toBe(403);
  });

  it('lets companies host stays but not book them', async () => {
    const stay = await createStay(companyToken, { title: 'Company hotel room', stayType: 'hotel' });
    expect(stay.status).toBe(201);
    expect(stay.body.data.host.company).toBe('Harbor View Hotel');
    const booking = await request(app).post(`/api/market/stays/${stay.body.data._id}/bookings`).set(auth(companyToken)).send({ checkIn: dayFromNow(60), checkOut: dayFromNow(61), guests: 1 });
    expect(booking.status).toBe(403);
  });
});
