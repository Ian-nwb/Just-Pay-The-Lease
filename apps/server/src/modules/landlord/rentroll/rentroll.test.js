import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../../app.js';
import User from '../../../shared/models/user.model.js';
import Property from '../../../shared/models/property.model.js';
import Unit from '../../../shared/models/unit.model.js';
import Payment from '../../../shared/models/payment.model.js';
import Notification from '../../../shared/models/notification.model.js';
import WorkspaceMessage from '../../../shared/models/workspaceMessage.model.js';
import { createActiveTenancy, daysFromToday } from '../../../shared/testing/activeTenancy.js';

let mongoServer;
let landlordToken;
let tenantToken;
let landlordUser;
let tenantUser;
let property;
let unit;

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

  landlordToken = jwt.sign(
    { _id: landlordUser._id, id: landlordUser._id, role: 'landlord', email: landlordUser.email },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  );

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

  unit = await Unit.create({
    label: 'Unit 14B',
    property: property._id,
    tenant: tenantUser._id,
    monthlyRent: 2400,
    bedrooms: 2,
    bathrooms: 2,
    sqft: 1150,
    status: 'occupied',
  });
  await createActiveTenancy({ tenant: tenantUser, landlord: landlordUser, property, unit });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Rent Roll Module API (/api/landlord/rentroll)', () => {
  let createdPaymentId;

  it('POST /api/landlord/rentroll - should generate a rent payment invoice', async () => {
    const res = await request(app)
      .post('/api/landlord/rentroll')
      .set('Cookie', [`token=${landlordToken}`])
      .send({
        unitId: unit._id,
        amount: 2400,
        dueDate: daysFromToday(10).toISOString().slice(0, 10),
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.amount).toBe(2400);
    expect(res.body.data.status).toBe('pending');
    createdPaymentId = res.body.data._id || res.body.data.id;
  });

  it('GET /api/landlord/rentroll - should list all invoices and financial summary', async () => {
    const res = await request(app)
      .get('/api/landlord/rentroll')
      .set('Cookie', [`token=${landlordToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
    expect(res.body.summary).toBeDefined();
  });

  it('GET /api/landlord/rentroll/kpi - should return quick summary KPIs', async () => {
    const res = await request(app)
      .get('/api/landlord/rentroll/kpi')
      .set('Cookie', [`token=${landlordToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totalExpected).toBeGreaterThanOrEqual(2400);
  });

  it('requires an onsite request before manually approving a payment', async () => {
    const submitted = await request(app)
      .post(`/api/tenant/payments/${createdPaymentId}/pay-onsite`)
      .set('Cookie', [`token=${tenantToken}`])
      .send({ note: 'Will pay at the leasing office' });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.reviewStatus).toBe('pending_review');
    const res = await request(app)
      .patch(`/api/landlord/rentroll/${createdPaymentId}/mark-paid`)
      .set('Cookie', [`token=${landlordToken}`])
      .send({
        paymentMethod: 'ach',
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('paid');
    expect(res.body.data.paidAt).toBeDefined();
    expect(res.body.data.reviewStatus).toBe('approved');
  });

  it('GET /api/landlord/rentroll/export - should export rentroll records', async () => {
    const res = await request(app)
      .get('/api/landlord/rentroll/export')
      .set('Cookie', [`token=${landlordToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('DELETE /api/landlord/rentroll/:id - refuses to delete an invoice with payment activity', async () => {
    const res = await request(app)
      .delete(`/api/landlord/rentroll/${createdPaymentId}`)
      .set('Cookie', [`token=${landlordToken}`]);

    expect(res.status).toBe(409);
    expect(await Payment.findById(createdPaymentId)).not.toBeNull();
  });

  it('DELETE /api/landlord/rentroll/:id - should delete an unpaid invoice', async () => {
    const unpaid = await Payment.create({ tenant: tenantUser._id, unit: unit._id, property: property._id, amount: 2400, dueDate: daysFromToday(40) });
    const res = await request(app)
      .delete(`/api/landlord/rentroll/${unpaid._id}`)
      .set('Cookie', [`token=${landlordToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const paymentInDb = await Payment.findById(unpaid._id);
    expect(paymentInDb).toBeNull();
  });
});

describe('POST /api/landlord/rentroll/:id/remind', () => {
  const invoice = (extra) => Payment.create({ tenant: tenantUser._id, unit: unit._id, property: property._id, amount: 2400, period: 'Test Rent', dueDate: daysFromToday(3), ...extra });
  const remind = (payment, token = landlordToken) => request(app).post(`/api/landlord/rentroll/${payment._id}/remind`).set('Cookie', [`token=${token}`]);
  const sentFor = (payment) => Notification.find({ user: tenantUser._id, refId: payment._id }).lean();
  beforeEach(async () => { await Promise.all([Payment.deleteMany({ period: 'Test Rent' }), Notification.deleteMany({}), WorkspaceMessage.deleteMany({})]); });

  it('notifies and messages a tenant whose rent is overdue, for the balance left', async () => {
    const payment = await invoice({ dueDate: daysFromToday(-4), paidAmount: 400, status: 'partially_paid' });
    const res = await remind(payment);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ chatSent: true, payment: { dueState: 'overdue', daysUntilDue: -4, remindedToday: true } });

    const notifications = await Notification.find({ user: tenantUser._id }).lean();
    expect(notifications).toHaveLength(1); // no extra "New message" for the same reminder
    expect(notifications[0]).toMatchObject({ title: 'Test Rent is overdue', type: 'payment' });
    expect(notifications[0].body).toContain('₱2,000.00');
    expect(notifications[0].body).toContain('4 days ago');
    const messages = await WorkspaceMessage.find({}).lean();
    expect(messages).toHaveLength(1);
    expect(String(messages[0].sender)).toBe(String(landlordUser._id));
    expect(messages[0].body).toContain('Unit 14B, Aura Sky Towers');
  });

  it('says when rent is due soon, and marks it in the rent roll', async () => {
    const payment = await invoice();
    expect((await remind(payment)).status).toBe(200);
    expect((await sentFor(payment))[0].title).toBe('Test Rent is due in 3 days');
    const list = await request(app).get('/api/landlord/rentroll').set('Cookie', [`token=${landlordToken}`]);
    expect(list.body.data.find((p) => p.id === String(payment._id))).toMatchObject({ dueState: 'near_due', remindedToday: true });
  });

  it('words the default invoice name as a sentence', async () => {
    const payment = await invoice({ period: 'Rent Due May 2026' });
    await remind(payment);
    expect((await sentFor(payment))[0].title).toBe('Rent for May 2026 is due in 3 days');
    await payment.deleteOne();
  });

  it('sends once a day, even for two clicks at the same moment', async () => {
    const payment = await invoice();
    const results = await Promise.all([remind(payment), remind(payment)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await remind(payment)).status).toBe(409);
    expect(await sentFor(payment)).toHaveLength(1);
    await Payment.updateOne({ _id: payment._id }, { lastReminderAt: daysFromToday(-1) });
    expect((await remind(payment)).status).toBe(200);
  });

  it('refuses invoices that are paid, not due soon, or waiting for review', async () => {
    for (const extra of [{ status: 'paid' }, { dueDate: daysFromToday(8) }, { reviewStatus: 'pending_review' }]) {
      const payment = await invoice(extra);
      expect((await remind(payment)).status).toBe(409);
      expect(await sentFor(payment)).toHaveLength(0);
    }
  });

  it('is closed to tenants and to other landlords', async () => {
    const payment = await invoice();
    expect((await remind(payment, tenantToken)).status).toBe(403);
    const other = await User.create({ firstName: 'Other', lastName: 'Owner', email: 'other.owner@example.com', password: 'Password123!', role: 'landlord', status: 'active' });
    const otherToken = jwt.sign({ _id: other._id, id: other._id, role: 'landlord', email: other.email }, process.env.JWT_SECRET);
    expect((await remind(payment, otherToken)).status).toBe(404);
    expect(await sentFor(payment)).toHaveLength(0);
  });
});

describe('Error Handling', () => {
  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app).get('/api/landlord/rentroll');
    expect(res.status).toBe(401);
  });

  it('returns 403 when wrong role accesses route', async () => {
    const res = await request(app)
      .get('/api/landlord/rentroll')
      .set('Cookie', [`token=${tenantToken}`]);
    expect(res.status).toBe(403);
  });

  it('returns 404 when marking non-existent invoice as paid', async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const res = await request(app)
      .patch(`/api/landlord/rentroll/${fakeId}/mark-paid`)
      .set('Cookie', [`token=${landlordToken}`])
      .send({ paymentMethod: 'cash' });
    expect(res.status).toBe(404);
  });

  it('returns 400 when missing required unitId or amount on invoice creation', async () => {
    const res = await request(app)
      .post('/api/landlord/rentroll')
      .set('Cookie', [`token=${landlordToken}`])
      .send({ description: 'Incomplete invoice' });
    expect(res.status).toBe(400);
  });
});
