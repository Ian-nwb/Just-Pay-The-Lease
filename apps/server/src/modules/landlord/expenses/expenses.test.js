import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../../app.js';
import User from '../../../shared/models/user.model.js';
import Property from '../../../shared/models/property.model.js';
import UtilityBill from '../../../shared/models/utilityBill.model.js';
import { propertyToday } from '../../../shared/utils/propertyDatePolicy.js';

let mongoServer;
const tokens = {};
const ids = {};
const url = '/api/landlord/expenses';
const as = (who, req) => req.set('Authorization', `Bearer ${tokens[who]}`);
const add = (who, body) => as(who, request(app).post(url)).send({ description: 'Aircon repair', category: 'repairs', amount: 1500.5, spentOn: '2026-11-30', ...body });

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-12345';
  for (const [who, role] of [['owner', 'landlord'], ['other', 'landlord'], ['tenant', 'tenant']]) {
    const user = await User.create({ firstName: who, lastName: 'Test', email: `${who}@example.com`, password: 'Password123!', role, status: 'active' });
    ids[who] = user._id;
    tokens[who] = jwt.sign({ _id: user._id, id: user._id, role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
  }
});
afterAll(async () => { await mongoose.disconnect(); await mongoServer.stop(); });

test('totals only the chosen month and only the landlord’s own expenses', async () => {
  expect((await add('owner')).status).toBe(201);
  await add('owner', { amount: 99.5, spentOn: '2026-11-01' });
  await add('owner', { amount: 5000, spentOn: '2026-10-31' });
  await add('other', { amount: 7000 });
  const { body } = await as('owner', request(app).get(`${url}?month=2026-11`));
  expect(body.data.total).toBe(1600);
  expect(body.data.items.map((item) => item.spentOn)).toEqual(['2026-11-30', '2026-11-01']);
});

test('defaults to the current month', async () => {
  const today = propertyToday();
  await add('owner', { amount: 10, spentOn: today });
  const { body } = await as('owner', request(app).get(url));
  expect(body.data).toMatchObject({ month: today.slice(0, 7), total: 10 });
});

test.each([[{ amount: 0 }], [{ amount: -5 }], [{ amount: 'abc' }], [{ description: '  ' }], [{ category: 'gifts' }], [{ spentOn: '2026-02-30' }], [{ spentOn: '2999-01-01' }]])('refuses %j', async (body) => {
  expect((await add('owner', body)).status).toBe(400);
});

test('counts posted utility bills in the month they are due, but not drafts, voided bills or other landlords’', async () => {
  const property = await Property.create({ name: 'Lumina Heights', address: '1 Main St', city: 'Makati', landlord: ids.owner });
  const bill = (values) => UtilityBill.create({ landlord: ids.owner, property: property._id, utilityType: 'water', periodKey: '2026-04', totalAmount: 3480, splitMethod: 'equal', dueDate: new Date('2026-05-10T00:00:00Z'), status: 'posted', ...values });
  await bill();
  await bill({ utilityType: 'gas', status: 'draft' });
  await bill({ utilityType: 'internet', status: 'void' });
  await bill({ utilityType: 'electricity', totalAmount: 20, dueDate: new Date('2026-05-31T17:00:00Z') }); // already June 1 in Manila
  await bill({ utilityType: 'other', landlord: ids.other });
  await add('owner', { amount: 100, spentOn: '2026-05-20' });
  const { body } = await as('owner', request(app).get(`${url}?month=2026-05`));
  expect(body.data.total).toBe(3580);
  expect(body.data.items).toMatchObject([{ spentOn: '2026-05-20' }, { description: 'Water bill, Lumina Heights', amount: 3480, spentOn: '2026-05-10', fromUtilityBill: true }]);
  expect((await as('owner', request(app).get(`${url}?month=2026-06`))).body.data.total).toBe(20);
});

test('refuses a bad month', async () => {
  expect((await as('owner', request(app).get(`${url}?month=2026-13`))).status).toBe(400);
  expect((await as('owner', request(app).get(`${url}?month=2026-11&month=2026-10`))).status).toBe(400);
});

test('only the owner can delete an expense, and tenants have no access', async () => {
  const { body } = await add('owner', { spentOn: '2026-09-01' });
  expect((await as('other', request(app).delete(`${url}/${body.data.id}`))).status).toBe(404);
  expect((await as('owner', request(app).delete(`${url}/${body.data.id}`))).status).toBe(200);
  expect((await as('tenant', request(app).get(url))).status).toBe(403);
  expect((await request(app).get(url)).status).toBe(401);
});
