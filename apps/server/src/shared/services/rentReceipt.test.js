import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../app.js';
import User from '../models/user.model.js';
import Property from '../models/property.model.js';
import Unit from '../models/unit.model.js';
import Payment from '../models/payment.model.js';
import { createActiveTenancy, daysFromToday } from '../testing/activeTenancy.js';
import { amountInWords, nextReceiptNumber } from './rentReceipt.service.js';

let mongoServer;
let landlord;
let tenant;
let stranger;
let unit;
const tokenFor = (user) => jwt.sign({ _id: user._id, id: user._id, role: user.role, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
const as = (user) => ['Cookie', [`token=${tokenFor(user)}`]];
// Supertest buffers binary bodies only with a parser.
const binary = (res, callback) => {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
};

/** An invoice paid onsite and confirmed by the landlord. */
async function paidInvoice(amount = 2400) {
  const created = await request(app).post('/api/landlord/rentroll').set(...as(landlord)).send({ unitId: unit._id, amount, dueDate: daysFromToday(10).toISOString().slice(0, 10) });
  const id = created.body.data._id || created.body.data.id;
  await request(app).post(`/api/tenant/payments/${id}/pay-onsite`).set(...as(tenant)).send({ note: 'Paying at the office' });
  const approved = await request(app).patch(`/api/landlord/rentroll/${id}/mark-paid`).set(...as(landlord)).send({});
  expect(approved.status).toBe(200);
  return id;
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'receipt-test-secret';
  landlord = await User.create({ firstName: 'Rafael', lastName: 'Dizon', company: 'Dizon Realty', email: 'receipt-landlord@example.test', password: 'Password123!', role: 'landlord', status: 'active' });
  const property = await Property.create({ name: 'Bayview Suites', address: '1820 Roxas Blvd', city: 'Manila', landlord: landlord._id });
  tenant = await User.create({ firstName: 'Bea', lastName: 'Castillo', email: 'receipt-tenant@example.test', password: 'Password123!', role: 'tenant', landlord: landlord._id, status: 'active' });
  stranger = await User.create({ firstName: 'Other', lastName: 'Tenant', email: 'receipt-stranger@example.test', password: 'Password123!', role: 'tenant', status: 'active' });
  unit = await Unit.create({ label: 'Unit 1204', property: property._id, tenant: tenant._id, monthlyRent: 2400, bedrooms: 1, bathrooms: 1, sqft: 450, status: 'occupied' });
  await createActiveTenancy({ tenant, landlord, property, unit });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Acknowledgement receipts', () => {
  it('writes amounts in words like a Philippine receipt', () => {
    expect(amountInWords(18500)).toBe('Eighteen thousand five hundred pesos and 00/100');
    expect(amountInWords(994.28)).toBe('Nine hundred ninety-four pesos and 28/100');
    expect(amountInWords(1234567.05)).toBe('One million two hundred thirty-four thousand five hundred sixty-seven pesos and 05/100');
  });

  it('numbers receipts in one running series per landlord per year', async () => {
    const other = new mongoose.Types.ObjectId();
    const year = new Date().toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', year: 'numeric' });
    expect(await nextReceiptNumber(other)).toBe(`AR-${year}-00001`);
    expect(await nextReceiptNumber(other)).toBe(`AR-${year}-00002`);
  });

  it('gives each confirmed payment a receipt number and lists it for both sides', async () => {
    const id = await paidInvoice();
    const stored = await Payment.findById(id).lean();
    expect(stored.paymentAllocations[0].receiptNumber).toMatch(/^AR-\d{4}-\d{5}$/);

    const ledger = await request(app).get('/api/tenant/payments').set(...as(tenant));
    const entry = ledger.body.data.history.find((p) => String(p.paymentId) === String(id));
    expect(entry.receipts[0].receiptNumber).toBe(stored.paymentAllocations[0].receiptNumber);

    const roll = await request(app).get(`/api/landlord/rentroll/${id}`).set(...as(landlord));
    expect(roll.body.data.receipts[0].receiptNumber).toBe(stored.paymentAllocations[0].receiptNumber);
  });

  it('lets the tenant and the landlord download the PDF, and nobody else', async () => {
    const id = await paidInvoice(18500);
    const forTenant = await request(app).get(`/api/tenant/payments/${id}/receipt.pdf`).set(...as(tenant)).buffer(true).parse(binary);
    expect(forTenant.status).toBe(200);
    expect(forTenant.headers['content-type']).toBe('application/pdf');
    expect(forTenant.headers['content-disposition']).toMatch(/AR-\d{4}-\d{5}\.pdf/);
    expect(forTenant.body.subarray(0, 5).toString()).toBe('%PDF-');

    const forLandlord = await request(app).get(`/api/landlord/rentroll/${id}/receipt.pdf`).set(...as(landlord)).buffer(true).parse(binary);
    expect(forLandlord.status).toBe(200);

    expect((await request(app).get(`/api/tenant/payments/${id}/receipt.pdf`).set(...as(stranger))).status).toBe(404);
  });

  it('has no receipt before the landlord confirms a payment', async () => {
    const created = await request(app).post('/api/landlord/rentroll').set(...as(landlord)).send({ unitId: unit._id, amount: 1000, dueDate: daysFromToday(12).toISOString().slice(0, 10) });
    const id = created.body.data._id || created.body.data.id;
    expect((await request(app).get(`/api/tenant/payments/${id}/receipt.pdf`).set(...as(tenant))).status).toBe(409);
  });

  it('still serves a reversed payment’s receipt, marked void', async () => {
    const id = await paidInvoice(500);
    const payment = await Payment.findById(id).lean();
    const allocationId = String(payment.paymentAllocations[0]._id);
    const reversed = await request(app).patch(`/api/landlord/rentroll/${id}/allocations/${allocationId}/reverse`).set(...as(landlord)).send({ reason: 'Bounced transfer' });
    expect(reversed.status).toBe(200);
    const pdf = await request(app).get(`/api/landlord/rentroll/${id}/receipt.pdf?receipt=${allocationId}`).set(...as(landlord)).buffer(true).parse(binary);
    expect(pdf.status).toBe(200);
    const roll = await request(app).get(`/api/landlord/rentroll/${id}`).set(...as(landlord));
    expect(roll.body.data.receipts[0].voided).toBe(true);
  });
});
