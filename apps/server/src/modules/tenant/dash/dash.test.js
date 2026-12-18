import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../../app.js';
import User from '../../../shared/models/user.model.js';
import Property from '../../../shared/models/property.model.js';
import Unit from '../../../shared/models/unit.model.js';
import Payment from '../../../shared/models/payment.model.js';
import TenantProfile from '../../../shared/models/tenantProfile.model.js';

let mongoServer;
let tenantToken;
let landlordToken;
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
    sqft: 1100,
    status: 'occupied',
  });

  await TenantProfile.create({
    user: tenantUser._id,
    property: property._id,
    unit: unit._id,
    monthlyRent: 2400,
    status: 'active',
  });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Tenant Dashboard Module API (/api/tenant/dash)', () => {
  it('GET /api/tenant/dash - should return complete overview payload for tenant', async () => {
    const res = await request(app)
      .get('/api/tenant/dash')
      .set('Cookie', [`token=${tenantToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeDefined();
  });

  it('GET /api/tenant/dash/kpi - should return quick summary KPI numbers', async () => {
    const res = await request(app)
      .get('/api/tenant/dash/kpi')
      .set('Cookie', [`token=${tenantToken}`]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('counts past-due invoices even when their stored status is not "overdue"', async () => {
    const daysFromNow = (days) => {
      const date = new Date(Date.now() + days * 86400000);
      return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    };
    const base = { tenant: tenantUser._id, unit: unit._id, property: property._id };
    await Payment.create([
      { ...base, amount: 41500, paidAmount: 20000, status: 'partially_paid', dueDate: daysFromNow(-40) },
      { ...base, amount: 41500, status: 'pending', dueDate: daysFromNow(-10) },
      { ...base, amount: 1000, status: 'overdue', dueDate: daysFromNow(-5) },
      { ...base, amount: 41500, paidAmount: 1500, status: 'partially_paid', dueDate: daysFromNow(20) },
      { ...base, amount: 41500, status: 'pending', dueDate: daysFromNow(50) },
      { ...base, amount: 9999, status: 'draft', dueDate: daysFromNow(-3) },
      { ...base, amount: 30000, status: 'paid', dueDate: daysFromNow(-70) },
    ]);
    const get = (path) => request(app).get(path).set('Cookie', [`token=${tenantToken}`]);
    const [dash, kpi, ledger] = await Promise.all([get('/api/tenant/dash'), get('/api/tenant/dash/kpi'), get('/api/tenant/payments')]);

    const { payments } = dash.body.data;
    expect(payments.overdueCount).toBe(3);
    expect(payments.totalOverdueAmount).toBe(64000);
    expect(payments.upcoming).toMatchObject({ amount: 41500, outstandingBalance: 40000 });
    expect(payments.totalPaidAllTime).toBe(51500);
    expect(kpi.body.data.overduePayments).toBe(3);
    expect(kpi.body.data.nextPayment).toMatchObject({ amount: 41500, outstandingBalance: 40000 });
    // Both endpoints must agree.
    expect(ledger.body.data.summary.overdueCount).toBe(3);
    expect(ledger.body.data.summary.totalPaidAllTime).toBe(51500);
    expect(ledger.body.data.escrow).toBeUndefined();
  });
});

describe('Error Handling', () => {
  it('returns 401 when no auth token is provided', async () => {
    const res = await request(app).get('/api/tenant/dash');
    expect(res.status).toBe(401);
  });

  it('returns 403 when landlord accesses tenant route', async () => {
    const res = await request(app)
      .get('/api/tenant/dash')
      .set('Cookie', [`token=${landlordToken}`]);
    expect(res.status).toBe(403);
  });
});

