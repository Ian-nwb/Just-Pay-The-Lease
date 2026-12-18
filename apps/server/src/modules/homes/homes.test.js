import http from 'node:http';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../../../app.js';
import HomeInquiry from '../../shared/models/homeInquiry.model.js';
import Notification from '../../shared/models/notification.model.js';
import Property from '../../shared/models/property.model.js';
import Ticket from '../../shared/models/ticket.model.js';
import Unit from '../../shared/models/unit.model.js';
import User from '../../shared/models/user.model.js';

let memoryServer;
const people = {};
let property;
let unit;
const tokenFor = (user) => jwt.sign({ id: user._id, _id: user._id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
const as = (who) => {
  const send = (method) => (path, body) => request(app)[method](path).set('Authorization', `Bearer ${tokenFor(people[who])}`).send(body);
  return { get: send('get'), post: send('post'), put: send('put'), patch: send('patch'), del: send('delete') };
};
const guest = () => request(app);
const AD = { published: true, headline: 'Bright studio near the MRT', description: 'Quiet street', homeType: 'studio', areaSqm: 30 };
const ASK = { name: 'Rina Cruz', email: 'Rina@example.test', message: 'Is it still free?' };
const publish = (body = {}) => as('landlord').put(`/api/landlord/properties/units/${unit._id}/listing`, { ...AD, ...body });

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'homes-isolated-test-secret';
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri());
  const add = async (key, extra) => { people[key] = await User.create({ firstName: key, lastName: 'Test', email: `homes-${key}@example.test`, password: 'Password123!', status: 'active', ...extra }); };
  await add('landlord', { role: 'landlord' });
  await add('stranger', { role: 'landlord' });
  await add('tenant', { role: 'tenant' });
  await add('admin', { role: 'superadmin' });
  property = await Property.create({ name: 'Sampaguita Residences', address: '12 Secret Street', city: 'Makati', landlord: people.landlord._id, accessCodes: { gateCode: '4321' } });
  await add('manager', { role: 'staff', staffType: 'property_manager', landlord: people.landlord._id, propertyAssignments: [property._id] });
  await add('otherManager', { role: 'staff', staffType: 'property_manager', landlord: people.landlord._id, propertyAssignments: [] });
  await add('technician', { role: 'staff', staffType: 'technician', landlord: people.landlord._id, propertyAssignments: [property._id] });
});
afterAll(async () => { await mongoose.disconnect(); await memoryServer.stop(); });
beforeEach(async () => {
  await Promise.all([Unit.deleteMany(), HomeInquiry.deleteMany(), Notification.deleteMany(), Ticket.deleteMany()]);
  unit = await Unit.create({ label: 'Unit 7C', property: property._id, monthlyRent: 18000, bedrooms: 1, sqft: 323 });
});

describe('Public home listings', () => {
  it('shows only published vacant units, without private details', async () => {
    expect((await guest().get('/api/homes')).body.data.total).toBe(0);
    expect((await publish()).status).toBe(200);
    const { body } = await guest().get('/api/homes');
    expect(body.data.items[0]).toMatchObject({ headline: AD.headline, homeType: 'studio', monthlyRent: 18000, areaSqm: 30, city: 'Makati' });
    const raw = JSON.stringify(body) + JSON.stringify((await guest().get(`/api/homes/${unit._id}`)).body);
    for (const secret of ['Unit 7C', 'Secret Street', '4321', 'homes-landlord@', 'Sampaguita']) expect(raw).not.toContain(secret);
    await publish({ showAddress: true });
    expect((await guest().get(`/api/homes/${unit._id}`)).body.data.address).toBe('12 Secret Street');
  });

  it('filters by text, type, rent and bedrooms', async () => {
    await publish();
    const total = async (query) => (await guest().get(`/api/homes?${query}`)).body.data.total;
    expect(await Promise.all(['q=makati', 'q=mrt', 'homeType=studio', 'maxRent=18000', 'bedrooms=1'].map(total))).toEqual([1, 1, 1, 1, 1]);
    expect(await Promise.all(['q=cebu', 'q=.*zz', 'homeType=house', 'maxRent=17999', 'bedrooms=2'].map(total))).toEqual([0, 0, 0, 0, 0]);
    expect((await guest().get('/api/homes?homeType=castle')).status).toBe(400);
  });

  it('comes down when someone moves in and stays down when they leave', async () => {
    await publish();
    const taken = await Unit.findById(unit._id);
    taken.tenant = people.tenant._id;
    taken.status = 'occupied';
    await taken.save();
    expect((await guest().get(`/api/homes/${unit._id}`)).status).toBe(404);
    expect((await publish()).status).toBe(409);
    await Unit.updateOne({ _id: unit._id }, { tenant: null, status: 'vacant' });
    expect((await guest().get('/api/homes')).body.data.total).toBe(0);
  });

  it('can be changed only by its landlord', async () => {
    expect((await as('stranger').put(`/api/landlord/properties/units/${unit._id}/listing`, AD)).status).toBe(404);
    expect((await as('tenant').put(`/api/landlord/properties/units/${unit._id}/listing`, AD)).status).toBe(403);
    expect((await publish({ headline: '' })).status).toBe(400);
  });

  it('can be taken down by a superadmin until they allow it again', async () => {
    await publish();
    expect((await as('admin').get('/api/superadmin/homes')).body.data).toHaveLength(1);
    expect((await as('landlord').patch(`/api/superadmin/homes/${unit._id}/listing`, { blocked: true, reason: 'x' })).status).toBe(403);
    expect((await as('admin').patch(`/api/superadmin/homes/${unit._id}/listing`, { blocked: true, reason: 'Fake photos.' })).status).toBe(200);
    expect((await guest().get('/api/homes')).body.data.total).toBe(0);
    expect((await publish()).body.message).toContain('Fake photos.');
    await as('admin').patch(`/api/superadmin/homes/${unit._id}/listing`, { blocked: false });
    expect((await publish()).status).toBe(200);
  });
});

describe('Home inquiries', () => {
  const ask = async (body = {}) => {
    await publish();
    const response = await guest().post(`/api/homes/${unit._id}/inquiries`).send({ ...ASK, ...body });
    return { response, key: response.body.data?.key };
  };
  const inbox = async (who) => (await as(who).get('/api/workspace/messages/inquiries')).body.data;

  it('carries a conversation between a renter without an account and the landlord', async () => {
    const { response, key } = await ask();
    expect(response.status).toBe(201);
    const [item] = await inbox('landlord');
    expect(item).toMatchObject({ name: 'Rina Cruz', unitName: 'Unit 7C, Sampaguita Residences', unread: 1, lastMessage: { body: ASK.message, mine: false } });

    const opened = await as('landlord').get(`/api/workspace/messages/inquiries/${item.id}`);
    expect(opened.body.data).toMatchObject({ email: 'rina@example.test', messages: [{ body: ASK.message, mine: false }] });
    expect((await inbox('landlord'))[0].unread).toBe(0);

    expect((await as('landlord').post(`/api/workspace/messages/inquiries/${item.id}/messages`, { body: 'Yes, visit on Friday?' })).status).toBe(201);
    const seen = await guest().get(`/api/homes/inquiries/${key}`);
    expect(seen.body.data.messages.map((m) => [m.mine, m.body])).toEqual([[true, ASK.message], [false, 'Yes, visit on Friday?']]);
    expect(JSON.stringify(seen.body)).not.toContain('Unit 7C');

    await guest().post(`/api/homes/inquiries/${key}/messages`).send({ body: 'Friday works' });
    await guest().post(`/api/homes/inquiries/${key}/messages`).send({ body: 'At 3 PM' });
    expect((await inbox('landlord'))[0]).toMatchObject({ unread: 2, lastMessage: { body: 'At 3 PM' } });
    expect(await Notification.countDocuments({ user: people.landlord._id, refModel: 'HomeInquiry' })).toBe(2); // the inquiry, then one for both replies
  });

  it('is visible only to the landlord and the managers of that building', async () => {
    const { key } = await ask();
    const [{ id }] = await inbox('landlord');
    expect(await inbox('manager')).toHaveLength(1);
    for (const who of ['stranger', 'otherManager', 'technician', 'tenant']) {
      expect(await inbox(who)).toHaveLength(0);
      expect((await as(who).get(`/api/workspace/messages/inquiries/${id}`)).status).toBe(404);
      expect((await as(who).post(`/api/workspace/messages/inquiries/${id}/messages`, { body: 'hi' })).status).toBe(404);
    }
    for (const bad of [id, `${id}.`, `${id}.wrong`, `${new mongoose.Types.ObjectId()}.${key.split('.')[1]}`]) {
      expect((await guest().get(`/api/homes/inquiries/${bad}`)).status).toBe(404);
    }
  });

  it('checks the form and quietly drops bots', async () => {
    expect((await ask({ email: 'nope' })).response.status).toBe(400);
    expect((await ask({ message: '' })).response.status).toBe(400);
    expect((await ask({ website: 'http://spam' })).response.status).toBe(201);
    expect(await HomeInquiry.countDocuments()).toBe(0);
    await as('landlord').put(`/api/landlord/properties/units/${unit._id}/listing`, { ...AD, published: false });
    expect((await guest().post(`/api/homes/${unit._id}/inquiries`).send(ASK)).status).toBe(404);
  });

  it('can be closed, reopened and deleted', async () => {
    const { key } = await ask();
    const [{ id }] = await inbox('landlord');
    const path = `/api/workspace/messages/inquiries/${id}`;
    await as('landlord').patch(path, { closed: true });
    expect((await guest().post(`/api/homes/inquiries/${key}/messages`).send({ body: 'Hello?' })).status).toBe(409);
    await as('landlord').patch(path, { closed: false });
    expect((await guest().post(`/api/homes/inquiries/${key}/messages`).send({ body: 'Hello?' })).status).toBe(201);
    expect((await as('manager').del(path)).status).toBe(403);
    expect((await as('landlord').del(path)).status).toBe(200);
    expect((await guest().get(`/api/homes/inquiries/${key}`)).status).toBe(404);
  });
});

describe('Workspace chat', () => {
  beforeEach(async () => { await Unit.updateOne({ _id: unit._id }, { tenant: people.tenant._id, status: 'occupied' }); });
  const open = async () => (await as('tenant').post('/api/workspace/messages/threads', { participantId: people.landlord._id, propertyId: property._id, unitId: unit._id })).body.data._id;
  const summary = async (who, id) => (await as(who).get('/api/workspace/messages/threads')).body.data.find((thread) => thread._id === id);

  it('counts unread messages until the reader opens the thread', async () => {
    const id = await open();
    await as('tenant').post(`/api/workspace/messages/threads/${id}/messages`, { body: 'One' });
    await as('tenant').post(`/api/workspace/messages/threads/${id}/messages`, { body: 'Two' });
    expect(await summary('landlord', id)).toMatchObject({ unread: 2, lastMessage: { body: 'Two', mine: false } });
    expect(await summary('tenant', id)).toMatchObject({ unread: 0, lastMessage: { mine: true } });
    const opened = await as('landlord').get(`/api/workspace/messages/threads/${id}`);
    expect(opened.body.data).toMatchObject({ hasMore: false, canReply: true });
    expect((await summary('landlord', id)).unread).toBe(0);
    const older = await as('landlord').get(`/api/workspace/messages/threads/${id}?before=${encodeURIComponent(opened.body.data.messages[1].createdAt)}`);
    expect(older.body.data.messages.map((m) => m.body)).toEqual(['One']);
  });

  it('offers a technician for a unit only while they have a ticket there', async () => {
    const technicians = async () => (await as('tenant').get('/api/workspace/messages/contacts')).body.data.filter((contact) => contact.role === 'technician');
    expect(await technicians()).toHaveLength(0);
    await Ticket.collection.insertOne({ unit: unit._id, tenant: people.tenant._id, assignedStaff: people.technician._id });
    expect(await technicians()).toHaveLength(1);
  });

  it('tells only the people in the conversation, at once', async () => {
    const id = await open();
    const server = app.listen(0);
    const listen = (who) => new Promise((resolve) => {
      const events = [];
      const req = http.get({ port: server.address().port, path: '/api/workspace/messages/stream', headers: { Authorization: `Bearer ${tokenFor(people[who])}`, 'Accept-Encoding': 'gzip, identity;q=0.1' } }, (res) => {
        expect(res.statusCode).toBe(200);
        res.once('data', () => resolve({ events, close: () => req.destroy() }));
        res.on('data', (chunk) => events.push(chunk.toString('latin1')));
      });
      req.on('error', () => {});
    });
    const [landlord, stranger] = await Promise.all([listen('landlord'), listen('stranger')]);
    await as('tenant').post(`/api/workspace/messages/threads/${id}/messages`, { body: 'Hello' });
    for (let i = 0; i < 50 && landlord.events.length < 2; i += 1) await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(landlord.events.length).toBeGreaterThan(1);
    expect(stranger.events).toHaveLength(1); // only the greeting
    landlord.close(); stranger.close();
    await new Promise((resolve) => { server.close(resolve); });
  });
});
