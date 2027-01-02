import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import jwt from 'jsonwebtoken';
import app from '../../../../app.js';
import User from '../../../shared/models/user.model.js';
import Property from '../../../shared/models/property.model.js';
import Unit from '../../../shared/models/unit.model.js';
import Payment from '../../../shared/models/payment.model.js';
import Expense from '../../../shared/models/expense.model.js';
import Ticket from '../../../shared/models/ticket.model.js';
import { propertyToday } from '../../../shared/utils/propertyDatePolicy.js';

let mongoServer;
let landlordA;
let landlordB;
let tokenA;
let tokenB;
let tenantToken;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-12345';

  landlordA = await User.create({ firstName: 'Ana', lastName: 'Santos', email: 'ana.ask@example.com', password: 'Password123!', role: 'landlord', status: 'active' });
  landlordB = await User.create({ firstName: 'Ben', lastName: 'Cruz', email: 'ben.ask@example.com', password: 'Password123!', role: 'landlord', status: 'active' });
  const tenant1 = await User.create({ firstName: 'Carlo', lastName: 'Reyes', email: 'carlo.ask@example.com', password: 'Password123!', role: 'tenant', landlord: landlordA._id, status: 'active' });
  const tenant2 = await User.create({ firstName: 'Dana', lastName: 'Lim', email: 'dana.ask@example.com', password: 'Password123!', role: 'tenant', landlord: landlordA._id, status: 'active' });
  const tenantB = await User.create({ firstName: 'Eli', lastName: 'Go', email: 'eli.ask@example.com', password: 'Password123!', role: 'tenant', landlord: landlordB._id, status: 'active' });

  tokenA = jwt.sign({ _id: landlordA._id, id: landlordA._id, role: 'landlord' }, process.env.JWT_SECRET, { expiresIn: '1d' });
  tokenB = jwt.sign({ _id: landlordB._id, id: landlordB._id, role: 'landlord' }, process.env.JWT_SECRET, { expiresIn: '1d' });
  tenantToken = jwt.sign({ _id: tenant1._id, id: tenant1._id, role: 'tenant' }, process.env.JWT_SECRET, { expiresIn: '1d' });

  const propA = await Property.create({ landlord: landlordA._id, name: 'Bayview Suites', address: '123 Roxas Blvd', city: 'Manila', type: 'apartment' });
  const propB = await Property.create({ landlord: landlordB._id, name: 'Other Tower', address: '456 Ayala Ave', city: 'Makati', type: 'condo' });

  const unit1 = await Unit.create({ label: 'Unit 101', property: propA._id, tenant: tenant1._id, monthlyRent: 15000, sqft: 30, status: 'occupied' });
  const unit2 = await Unit.create({ label: 'Unit 102', property: propA._id, tenant: tenant2._id, monthlyRent: 12000, sqft: 25, status: 'occupied' });
  await Unit.create({ label: 'Unit 103', property: propA._id, tenant: null, monthlyRent: 14000, sqft: 28, status: 'vacant' });
  await Unit.create({ label: 'Unit 901', property: propB._id, tenant: tenantB._id, monthlyRent: 99000, sqft: 60, status: 'occupied' });

  const today = propertyToday();
  const [y, m] = today.split('-').map(Number);
  const dueThisMonth = new Date(Date.UTC(y, m - 1, 15));

  await Payment.create({ tenant: tenant1._id, unit: unit1._id, property: propA._id, amount: 15000, paidAmount: 15000, status: 'paid', dueDate: dueThisMonth });
  await Payment.create({ tenant: tenant2._id, unit: unit2._id, property: propA._id, amount: 12000, paidAmount: 2000, status: 'partially_paid', dueDate: dueThisMonth });
  await Expense.create({ landlord: landlordA._id, description: 'Plumbing repair', category: 'repairs', amount: 3000, spentOn: today });
  await Ticket.create({ title: 'Leaking faucet', description: 'Kitchen sink leak', property: propA._id, unit: unit1._id, tenant: tenant1._id, priority: 'high', status: 'submitted' });
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

describe('Landlord Assistant (No-LLM MongoDB Query Router)', () => {
  it('blocks non-landlords with 403', async () => {
    await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tenantToken}`).send({ question: 'How many tenants do I have?' }).expect(403);
  });

  it('answers tenant count scoped strictly to the signed-in landlord', async () => {
    const resA = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'How many tenants do I have?' }).expect(200);
    expect(resA.body.data.matched).toBe(true);
    expect(resA.body.data.intent).toBe('tenants');
    expect(resA.body.data.metrics[0].value).toBe('2');

    const resB = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenB}`).send({ question: 'Ilan tenants ko?' }).expect(200);
    expect(resB.body.data.metrics[0].value).toBe('1');
  });

  it('calculates expected rent, collected, unpaid, expenses, and net gain for this month', async () => {
    const res = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'How much will I gain this month?' }).expect(200);
    expect(res.body.data.intent).toBe('monthly_income');
    // Expected: 15,000 + 12,000 = 27,000; Collected: 15,000 + 2,000 = 17,000; Unpaid: 10,000; Expenses: 3,000; Net: 24,000
    expect(res.body.data.answer).toContain('₱27,000');
    expect(res.body.data.answer).toContain('₱17,000');
    expect(res.body.data.answer).toContain('₱24,000');
  });

  it('lists unpaid rent, vacant units, and open tickets accurately', async () => {
    const unpaid = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'Who hasn’t paid rent yet?' }).expect(200);
    expect(unpaid.body.data.intent).toBe('unpaid_rent');
    expect(unpaid.body.data.metrics[0].value).toBe('₱10,000');

    const vacant = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'Which units are vacant?' }).expect(200);
    expect(vacant.body.data.intent).toBe('vacant_units');
    expect(vacant.body.data.metrics[0].value).toBe('1');

    const tickets = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'How many open tickets?' }).expect(200);
    expect(tickets.body.data.intent).toBe('tickets');
    expect(tickets.body.data.metrics[0].value).toBe('1');
  });

  it('lists actual tenant names when asked to list tenants', async () => {
    const res = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'list all tenant names' }).expect(200);
    expect(res.body.data.intent).toBe('tenants');
    const labels = res.body.data.items.map((i) => i.label);
    expect(labels).toEqual(expect.arrayContaining(['Carlo Reyes', 'Dana Lim']));
    expect(labels).not.toContain('Eli Go');
  });

  it('answers who paid rent, expenses, properties, and all/occupied units', async () => {
    const paid = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'Who paid rent this month?' }).expect(200);
    expect(paid.body.data.intent).toBe('paid_rent');
    expect(paid.body.data.metrics[0].value).toBe('₱17,000');
    expect(paid.body.data.items.map((i) => i.label).join(' ')).toContain('Carlo Reyes');

    const expenses = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'List my expenses this month' }).expect(200);
    expect(expenses.body.data.intent).toBe('expenses');
    expect(expenses.body.data.metrics[0].value).toBe('₱3,000');
    expect(expenses.body.data.items[0].label).toBe('Plumbing repair');

    const props = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'List all properties' }).expect(200);
    expect(props.body.data.intent).toBe('properties');
    expect(props.body.data.items[0]).toEqual({ label: 'Bayview Suites', value: '2/3 occupied' });

    const allUnits = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'List all units' }).expect(200);
    expect(allUnits.body.data.intent).toBe('vacant_units');
    expect(allUnits.body.data.items).toHaveLength(3);

    const occupiedUnits = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'Show occupied units' }).expect(200);
    expect(occupiedUnits.body.data.intent).toBe('vacant_units');
    expect(occupiedUnits.body.data.items).toHaveLength(2);
    expect(occupiedUnits.body.data.items.map((i) => i.value).join(' ')).toContain('Carlo Reyes');
  });

  it('handles "who is living in ..." for a specific unit, vacant unit, partial property name, and tenant lookup', async () => {
    const unitOccupied = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'who is living in unit 101?' }).expect(200);
    expect(unitOccupied.body.data.intent).toBe('unit_lookup');
    expect(unitOccupied.body.data.answer).toContain('Carlo Reyes');
    expect(unitOccupied.body.data.answer).toContain('Unit 101');

    const unitShort = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'sino nakatira sa 103?' }).expect(200);
    expect(unitShort.body.data.intent).toBe('unit_lookup');
    expect(unitShort.body.data.answer).toContain('vacant');

    const partialProp = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'who is living in bayview?' }).expect(200);
    expect(partialProp.body.data.intent).toBe('tenants');
    expect(partialProp.body.data.items.map((i) => i.label)).toEqual(expect.arrayContaining(['Carlo Reyes', 'Dana Lim']));

    const tenantLookup = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'did Dana pay?' }).expect(200);
    expect(tenantLookup.body.data.intent).toBe('tenant_lookup');
    expect(tenantLookup.body.data.title).toBe('Dana Lim');
    expect(tenantLookup.body.data.answer).toContain('Unit 102');
    expect(tenantLookup.body.data.answer).toContain('₱10,000');
  });

  it('returns helpful suggestions for unrecognized questions instead of guessing', async () => {
    const res = await request(app).post('/api/landlord/assistant/ask').set('Authorization', `Bearer ${tokenA}`).send({ question: 'What is the weather on Mars?' }).expect(200);
    expect(res.body.data.matched).toBe(false);
    expect(res.body.data.suggestions.length).toBeGreaterThan(0);
  });
});
