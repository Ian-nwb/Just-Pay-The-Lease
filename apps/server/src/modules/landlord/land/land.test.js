import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../../../../app.js';
import User from '../../../shared/models/user.model.js';
import AuditLog from '../../../shared/models/auditLog.model.js';
import Notification from '../../../shared/models/notification.model.js';
import { runLandReminders } from '../../../shared/services/reminderScheduler.service.js';
import { seedLand } from '../../../../scripts/seed-land.js';
import { BusinessAccess, BusinessTenant, LandBill, LandInquiry, LandLease, LandParcel, LandPaymentProof, LandPermit, LandSite } from '../../../shared/models/land.model.js';
import { addCalendarDays, addCalendarMonths, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';

let mongoServer;
let owner;
let stranger;
let staff;
const day = (offset) => addCalendarDays(propertyToday(), offset);

async function account(email, role, extra = {}) {
  const user = await User.create({ firstName: 'Test', lastName: role, email, password: 'Password123!', role, status: 'active', ...extra });
  const token = jwt.sign({ id: String(user._id), role }, process.env.JWT_SECRET);
  const call = (method) => (path, body) => request(app)[method](`/api/landlord/land${path}`).set('Authorization', `Bearer ${token}`).send(body);
  return { id: user._id, get: call('get'), post: call('post'), put: call('put'), delete: call('delete') };
}

beforeAll(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-key-12345';
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([BusinessTenant.init(), LandBill.init(), LandPaymentProof.init(), BusinessAccess.init(), Notification.init()]);
  owner = await account('land.owner@example.com', 'landlord');
  stranger = await account('land.stranger@example.com', 'landlord');
  staff = await account('land.staff@example.com', 'staff', { landlord: owner.id });
});

afterEach(async () => {
  await User.deleteMany({ role: 'business' });
  await Promise.all([LandSite, LandParcel, BusinessTenant, LandLease, LandBill, LandPermit, LandPaymentProof, BusinessAccess, LandInquiry, Notification].map((model) => model.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

const siteBody = (over = {}) => ({ name: 'Highway Lot', address: 'Km 42 National Highway', city: 'Calamba', province: 'Laguna', areaSqm: 1000, zoning: 'commercial', utilities: { power: true }, ...over });
const companyBody = (over = {}) => ({ legalName: 'Sample Foods Inc.', contactName: 'Ana Cruz', ...over });
const leaseBody = (ids, over = {}) => ({ ...ids, startDate: day(-30), termMonths: 24, rentBasis: 'per_sqm', rentRate: 100, escalationPercent: 5, ...over });

async function setup(parcelArea = 400) {
  const site = (await owner.post('/sites', siteBody())).body.data;
  const parcel = (await owner.post(`/sites/${site.id}/parcels`, { label: 'Parcel A', areaSqm: parcelArea })).body.data;
  const business = (await owner.post('/businesses', companyBody())).body.data;
  return { site, parcel, business, ids: { parcelId: parcel.id, businessId: business.id } };
}

describe('Land sites and parcels', () => {
  it('never lets parcels add up to more than the lot, even when added at the same moment', async () => {
    const { data: site } = (await owner.post('/sites', siteBody())).body;
    const results = await Promise.all(Array.from({ length: 5 }, (_, i) => owner.post(`/sites/${site.id}/parcels`, { label: `P${i}`, areaSqm: 300 })));
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(results.find((r) => r.status === 409).body.message).toMatch(/Only .* sqm .* free/);
    expect((await LandSite.findById(site.id)).allocatedSqm).toBe(900);
  });

  it('keeps the free area right when parcels are resized and removed', async () => {
    const { site, parcel } = await setup();
    expect((await owner.put(`/parcels/${parcel.id}`, { label: 'Parcel A', areaSqm: 1000.01 })).status).toBe(409);
    expect((await owner.put(`/parcels/${parcel.id}`, { label: 'Parcel A', areaSqm: 999.99 })).status).toBe(200);
    expect((await owner.put(`/sites/${site.id}`, siteBody({ areaSqm: 900 }))).status).toBe(409);
    expect((await owner.delete(`/parcels/${parcel.id}`)).status).toBe(200);
    expect((await LandSite.findById(site.id)).allocatedSqm).toBe(0);
    expect((await owner.put(`/sites/${site.id}`, siteBody({ areaSqm: 900 }))).status).toBe(200);
  });

  it('rejects bad input with a clear message', async () => {
    for (const bad of [{ areaSqm: 0 }, { areaSqm: 'abc' }, { name: ' ' }, { name: { $gt: '' } }, { zoning: 'lunar' }, { latitude: 14.2 }]) {
      const res = await owner.post('/sites', siteBody(bad));
      expect(res.status).toBe(400);
      expect(res.body.message).toBeTruthy();
    }
  });
});

describe('Land leases', () => {
  it('creates a lease and reports it in the portfolio', async () => {
    const { ids } = await setup();
    const created = await owner.post('/leases', leaseBody(ids, { renewalYears: 5 }));
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ state: 'active', billedAreaSqm: 400, currentMonthlyRent: 40000 });

    const { data } = (await owner.get('/')).body;
    expect(data.summary).toMatchObject({ totalSqm: 1000, leasedSqm: 400, activeLeases: 1, monthlyRent: 40000 });
    expect(data.leases[0]).toMatchObject({ siteName: 'Highway Lot', parcelLabel: 'Parcel A', businessName: 'Sample Foods Inc.' });
    expect(await AuditLog.countDocuments({ entityId: created.body.data.id, action: 'LAND_LEASE_CREATED' })).toBe(1);
  });

  it('refuses overlapping dates but allows back-to-back leases', async () => {
    const { ids } = await setup();
    const first = (await owner.post('/leases', leaseBody(ids))).body.data;
    expect((await owner.post('/leases', leaseBody(ids, { startDate: first.endDate }))).status).toBe(409);
    const next = await owner.post('/leases', leaseBody(ids, { startDate: addCalendarDays(first.endDate, 1) }));
    expect(next.status).toBe(201);
    expect(next.body.data.state).toBe('upcoming');
    // Lengthening the first lease would run into the second.
    expect((await owner.put(`/leases/${first.id}`, leaseBody(ids, { termMonths: 25 }))).status).toBe(409);
    expect((await owner.put(`/leases/${first.id}`, leaseBody(ids, { termMonths: 12 }))).status).toBe(200);
  });

  it('books a parcel only once when two leases are saved at the same moment', async () => {
    const { ids } = await setup();
    const results = await Promise.all(Array.from({ length: 4 }, () => owner.post('/leases', leaseBody(ids))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await LandLease.countDocuments()).toBe(1);
  });

  it('ends a lease early and frees the parcel from the next day', async () => {
    const { site, parcel, ids } = await setup();
    const lease = (await owner.post('/leases', leaseBody(ids))).body.data;
    expect((await owner.delete(`/leases/${lease.id}`)).status).toBe(409);
    expect((await owner.delete(`/parcels/${parcel.id}`)).status).toBe(409);
    expect((await owner.delete(`/sites/${site.id}`)).status).toBe(409);
    expect((await owner.post(`/leases/${lease.id}/terminate`, { lastDay: day(-1) })).status).toBe(400);
    const ended = await owner.post(`/leases/${lease.id}/terminate`, { lastDay: day(-1), reason: 'Both sides agreed' });
    expect(ended.body.data).toMatchObject({ state: 'terminated', occupiedUntil: day(-1) });
    expect((await owner.put(`/leases/${lease.id}`, leaseBody(ids))).status).toBe(409);
    expect((await owner.post('/leases', leaseBody(ids, { startDate: day(0) }))).status).toBe(201);
  });

  it('cancels a lease that has not started, and archives land that has lease history', async () => {
    const { site, ids } = await setup();
    const upcoming = (await owner.post('/leases', leaseBody(ids, { startDate: day(10) }))).body.data;
    expect((await owner.delete(`/leases/${upcoming.id}`)).status).toBe(200);
    await owner.post('/leases', leaseBody(ids, { startDate: '2020-01-01', termMonths: 12 }));
    expect((await owner.delete(`/sites/${site.id}`)).status).toBe(200);
    const { data } = (await owner.get('/')).body;
    expect(data.sites).toEqual([]);
    expect(data.leases[0]).toMatchObject({ state: 'ended', siteName: 'Highway Lot', parcelLabel: 'Parcel A' });
  });

  it('previews the rent schedule without saving', async () => {
    const { ids } = await setup();
    const { data } = (await owner.post('/leases/preview', leaseBody(ids, { startDate: '2027-01-01' }))).body;
    expect(data).toMatchObject({ endDate: '2028-12-31', totalRent: 984000 });
    expect(data.schedule.map((s) => s.monthlyRent)).toEqual([40000, 42000]);
    expect(await LandLease.countDocuments()).toBe(0);
  });

  it('rejects terms that make no sense', async () => {
    const { ids } = await setup();
    for (const bad of [{ termMonths: 0 }, { termMonths: 1.5 }, { rentFreeMonths: 24 }, { startDate: '2027-02-30' }, { rentRate: -1 }, { rentBasis: 'sales' }]) {
      expect((await owner.post('/leases', leaseBody(ids, bad))).status).toBe(400);
    }
  });
});

describe('Land bills', () => {
  const monthsAgo = (months) => addCalendarMonths(propertyToday(), -months);
  const portfolio = async () => (await owner.get('/')).body.data;
  // Day 1 of a month avoids month-end dates; billing covers the last three months.
  const start = `${monthsAgo(3).slice(0, 7)}-01`;
  async function billed(over = {}) {
    const context = await setup();
    const body = leaseBody(context.ids, { startDate: start, billingFrom: start, vatPercent: 12, withholdingPercent: 5, escalationPercent: 0, ...over });
    const lease = (await owner.post('/leases', body)).body.data;
    return { ...context, lease, body, bills: (await portfolio()).bills.reverse() };
  }

  it('creates each bill once, with taxes, even when loaded several times at once', async () => {
    const { ids } = await setup();
    await owner.post('/leases', leaseBody(ids, { startDate: start, billingFrom: start, vatPercent: 12, withholdingPercent: 5 }));
    await Promise.all(Array.from({ length: 5 }, () => owner.get('/')));
    const { bills, summary } = await portfolio();
    expect(new Set(bills.map((b) => b.dueDate)).size).toBe(bills.length);
    expect(bills.length).toBeGreaterThanOrEqual(4);
    expect(bills.at(-1)).toMatchObject({ dueDate: start, rent: 40000, vat: 4800, withholding: 2000, amountDue: 42800, balance: 42800, status: 'overdue' });
    expect(summary.outstanding).toBe(42800 * bills.length);
  });

  it('does not bill the past of an old lease unless asked, nor rent-free months', async () => {
    const { ids } = await setup();
    await owner.post('/leases', leaseBody(ids, { startDate: '2020-01-15', termMonths: 240 }));
    expect((await portfolio()).bills.every((b) => b.dueDate >= propertyToday())).toBe(true);
    await LandLease.deleteMany({});
    await LandBill.deleteMany({});
    await owner.post('/leases', leaseBody(ids, { startDate: start, billingFrom: start, rentFreeMonths: 2 }));
    expect((await portfolio()).bills.at(-1).dueDate).toBe(addCalendarMonths(start, 2));
  });

  it('records payments without ever overpaying, and can undo one', async () => {
    const { bills } = await billed();
    const pay = (amount, over = {}) => owner.post(`/bills/${bills[0].id}/payments`, { amount, paidOn: propertyToday(), method: 'check', ...over });
    const results = await Promise.all([pay(30000), pay(30000), pay(30000)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(results.find((r) => r.status === 409).body.message).toContain('12,800.00');
    expect((await pay(1, { paidOn: day(1) })).status).toBe(400);
    const paid = (await pay(12800)).body.data;
    expect(paid).toMatchObject({ status: 'paid', balance: 0 });
    expect((await portfolio()).summary).toMatchObject({ collectedThisMonth: 42800, missingCertificates: 1 });
    expect((await owner.put(`/bills/${paid.id}/certificate`, { received: true })).body.data.certificateReceivedOn).toBe(propertyToday());
    const undone = (await owner.delete(`/bills/${paid.id}/payments/${paid.payments[0].id}`)).body.data;
    expect(undone.balance).toBe(paid.payments[0].amount);
  });

  it('cancels a bill for good, and reissues it with the corrected rent', async () => {
    const { lease, body, bills } = await billed();
    const [first, second] = bills;
    await owner.post(`/bills/${second.id}/payments`, { amount: 100, paidOn: propertyToday() });
    expect((await owner.post(`/bills/${second.id}/cancel`, { reason: 'x' })).status).toBe(409);
    expect((await owner.post(`/bills/${first.id}/cancel`, { reason: 'Wrong rent' })).body.data).toMatchObject({ status: 'cancelled', balance: 0 });
    expect((await portfolio()).bills.filter((b) => b.dueDate === first.dueDate)).toHaveLength(1);
    expect((await owner.put(`/leases/${lease.id}`, { ...body, rentRate: 200 })).status).toBe(200);
    expect((await owner.post(`/bills/${first.id}/reissue`)).body.data).toMatchObject({ rent: 80000, amountDue: 85600, status: 'overdue' });
    expect((await portfolio()).bills.find((b) => b.id === second.id).rent).toBe(40000);
  });

  it('keeps issued periods fixed when the lease is edited', async () => {
    const { lease, body } = await billed();
    expect((await owner.put(`/leases/${lease.id}`, { ...body, startDate: addCalendarDays(start, 1) })).status).toBe(409);
    expect((await owner.put(`/leases/${lease.id}`, { ...body, billingFrequency: 'quarterly' })).status).toBe(409);
    expect((await owner.put(`/leases/${lease.id}`, { ...body, termMonths: 1 })).status).toBe(409);
    expect((await owner.put(`/leases/${lease.id}`, { ...body, termMonths: 36 })).status).toBe(200);
  });

  it('handles bills after an early end', async () => {
    const { lease, bills } = await billed();
    const third = bills[2];
    const end = () => owner.post(`/leases/${lease.id}/terminate`, { lastDay: addCalendarDays(third.dueDate, -1), reason: 'Moved out' });
    expect((await end()).status).toBe(200);
    const after = (await portfolio()).bills.reverse();
    expect(after.map((b) => b.status)).toEqual(['overdue', 'overdue', ...Array(after.length - 2).fill('cancelled')]);
    expect((await owner.post(`/bills/${third.id}/reissue`)).status).toBe(409);
  });

  it('exports bills as CSV and keeps them private', async () => {
    const { bills } = await billed();
    const csv = await owner.get('/bills/export');
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(`Sample Foods Inc.,,Highway Lot,Parcel A,${start}`);
    expect((await stranger.get('/bills/export')).text.trim().split('\r\n')).toHaveLength(1);
    const path = `/bills/${bills[0].id}`;
    const attempts = await Promise.all([
      stranger.post(`${path}/payments`, { amount: 1, paidOn: propertyToday() }), stranger.put(`${path}/certificate`, { received: true }),
      stranger.post(`${path}/cancel`, { reason: 'x' }), stranger.post(`${path}/reissue`),
    ]);
    expect(attempts.map((r) => r.status)).toEqual([404, 404, 404, 404]);
  });
});

describe('Refunds when a lease ends early', () => {
  // A 30-day stretch that began 10 days ago would depend on the month, so use the bill's own dates.
  async function paidLease() {
    const { ids, parcel } = await setup();
    const lease = (await owner.post('/leases', leaseBody(ids, { startDate: day(-10), vatPercent: 12, withholdingPercent: 5, billingFrom: day(-10), depositAmount: 80000 }))).body.data;
    const bill = (await owner.get('/')).body.data.bills[0];
    await owner.post(`/bills/${bill.id}/payments`, { amount: bill.amountDue, paidOn: propertyToday() });
    return { lease, bill, parcel };
  }
  const billNow = async () => (await owner.get('/')).body.data.bills[0];

  it('gives nothing back when the owner chooses no refund', async () => {
    const { lease } = await paidLease();
    expect((await owner.post(`/leases/${lease.id}/terminate`, { lastDay: day(-1), reason: 'x' })).status).toBe(200);
    expect(await billNow()).toMatchObject({ creditAmount: 0, refundDue: 0, status: 'paid' });
  });

  it('previews, then owes, the same refund, and records it once', async () => {
    const { lease, bill } = await paidLease();
    const body = { lastDay: day(-1), refundPercent: 100, reason: 'x' };
    const preview = (await owner.post(`/leases/${lease.id}/terminate/preview`, body)).body.data;
    expect(preview.refund).toBeGreaterThan(bill.amountDue / 2);
    expect((await owner.get('/')).body.data.leases[0].state).toBe('active');
    await owner.post(`/leases/${lease.id}/terminate`, body);
    await Promise.all([owner.get('/'), owner.get('/')]);
    expect((await billNow()).refundDue).toBe(preview.refund);
    const pay = () => owner.put(`/bills/${bill.id}/refund`, { paidOn: propertyToday(), method: 'check' });
    expect((await Promise.all([pay(), pay()])).map((x) => x.status).sort()).toEqual([200, 409]);
    const refunded = await billNow();
    expect(refunded).toMatchObject({ refundDue: 0, refund: { amount: preview.refund } });
    expect((await owner.delete(`/bills/${bill.id}/payments/${refunded.payments[0].id}`)).status).toBe(409);
    expect((await owner.get('/')).body.data.summary.collectedThisMonth).toBeCloseTo(bill.amountDue - preview.refund, 2);
    expect((await owner.delete(`/bills/${bill.id}/refund`)).body.data.refundDue).toBe(preview.refund);
  });

  it('lowers an unpaid bill, and prorates one created after the end was agreed', async () => {
    const { ids } = await setup();
    const lease = (await owner.post('/leases', leaseBody(ids, { startDate: day(-5), billingFrom: day(-5), escalationPercent: 0 }))).body.data;
    await owner.get('/');
    const next = addCalendarMonths(day(-5), 1);
    await owner.post(`/leases/${lease.id}/terminate`, { lastDay: addCalendarDays(next, 9), refundPercent: 100, reason: 'x' });
    const { syncBills, listBills } = await import('./landBilling.service.js');
    await syncBills(owner.id, next);
    const [last, first] = await listBills(owner.id, next);
    expect(first.netDue).toBe(40000);
    const days = (Date.parse(last.periodEnd) - Date.parse(last.periodStart)) / 86400000 + 1;
    expect(last.netDue).toBeCloseTo((40000 * 10) / days, 2);
  });

  it('settles the deposit after the end, with a reason for anything kept', async () => {
    const { lease } = await paidLease();
    const give = (over) => owner.put(`/leases/${lease.id}/deposit-return`, { amount: 80000, returnedOn: propertyToday(), ...over });
    expect((await give()).status).toBe(409);
    await owner.post(`/leases/${lease.id}/terminate`, { lastDay: day(-1), reason: 'x' });
    expect((await owner.get('/')).body.data.keyDates.map((k) => k.type)).toContain('deposit_return');
    expect((await give({ amount: 80001 })).status).toBe(400);
    expect((await give({ amount: 50000 })).status).toBe(400);
    expect((await give({ amount: 50000, note: 'Fence repair' })).body.data.depositReturn).toMatchObject({ amount: 50000, note: 'Fence repair' });
    expect((await give()).status).toBe(409);
    expect((await stranger.delete(`/leases/${lease.id}/deposit-return`)).status).toBe(404);
  });
});

describe('Company logins', () => {
  const portal = (email) => async (method, path = '', body = undefined) => {
    const user = await User.findOne({ email });
    const token = jwt.sign({ id: String(user._id), role: user.role }, process.env.JWT_SECRET);
    return request(app)[method](`/api/business${path}`).set('Authorization', `Bearer ${token}`).send(body);
  };
  const person = (over = {}) => ({ firstName: 'Ana', lastName: 'Cruz', email: 'ana@foods.example', ...over });
  const company = portal('ana@foods.example');

  async function leased() {
    const context = await setup();
    const lease = (await owner.post('/leases', leaseBody(context.ids, { startDate: day(-1), billingFrom: day(-1), notes: 'PRIVATE-NOTE' }))).body.data;
    const bill = (await owner.get('/')).body.data.bills[0];
    const login = (await owner.post(`/businesses/${context.business.id}/logins`, person())).body.data;
    return { ...context, lease, bill, login };
  }

  it('shows a company only its own leases, without private notes', async () => {
    const { site, lease } = await leased();
    const other = (await owner.post('/businesses', companyBody({ legalName: 'Rival Corp.' }))).body.data;
    const parcel = (await owner.post(`/sites/${site.id}/parcels`, { label: 'Parcel B', areaSqm: 100 })).body.data;
    await owner.post('/leases', leaseBody({ parcelId: parcel.id, businessId: other.id }));
    const res = await company('get');
    expect(res.body.data.leases.map((l) => l.id)).toEqual([lease.id]);
    expect(res.text).not.toMatch(/PRIVATE-NOTE|Rival|Parcel B/);
    expect((await request(app).get('/api/business').set('Authorization', `Bearer ${jwt.sign({ id: String(owner.id), role: 'landlord' }, process.env.JWT_SECRET)}`)).status).toBe(403);
    const token = jwt.sign({ id: String((await User.findOne({ email: 'ana@foods.example' }))._id) }, process.env.JWT_SECRET);
    for (const path of ['landlord/land', 'landlord/rentroll', 'tenant/payments', 'tenant/vehicles', 'workspace/messages/threads', 'staff/dashboard']) {
      expect([403, 404]).toContain((await request(app).get(`/api/${path}`).set('Authorization', `Bearer ${token}`)).status);
    }
  });

  it('signs in through the normal page and links one person to several owners', async () => {
    const { business, login } = await leased();
    const signIn = (portalName) => request(app).post('/api/auth/login').send({ email: 'ana@foods.example', password: 'Changed123!', portal: portalName });
    const user = await User.findOne({ email: 'ana@foods.example' });
    user.password = 'Changed123!';
    await user.save();
    expect((await signIn('landlord')).body.user.role).toBe('business');
    expect((await signIn('tenant')).status).toBe(401);
    expect((await owner.post(`/businesses/${business.id}/logins`, person())).status).toBe(409);
    const theirs = (await stranger.post('/businesses', companyBody({ legalName: 'Second Co.' }))).body.data;
    expect((await stranger.post(`/businesses/${theirs.id}/logins`, person())).status).toBe(201);
    expect((await signIn('landlord')).status).toBe(200); // the password was not reset
    expect((await stranger.post(`/businesses/${business.id}/logins`, person({ email: 'x@y.example' }))).status).toBe(404);
    expect((await owner.post(`/businesses/${business.id}/logins`, person({ email: 'land.stranger@example.com' }))).status).toBe(409);
    expect((await stranger.delete(`/logins/${login.id}`)).status).toBe(404);
    expect((await owner.delete(`/logins/${login.id}`)).status).toBe(200);
    const left = (await company('get')).body.data;
    expect([left.leases.length, left.businesses.map((b) => b.legalName)]).toEqual([0, ['Second Co.']]);
  });

  it('lets a company change its contact details, but not its legal identity or another company', async () => {
    const { business } = await leased();
    const other = (await owner.post('/businesses', companyBody({ legalName: 'Rival Corp.' }))).body.data;
    const details = { tradeName: 'Foodie', contactName: 'Bea Lim', contactEmail: 'BEA@foods.example', contactPhone: '0917', address: 'New address', industry: 'Food', legalName: 'Hacked', tin: '123456789', registrationNumber: 'X', owner: String(stranger.id) };
    expect((await company('put', `/companies/${business.id}`, details)).status).toBe(200);
    const saved = (await owner.get('/')).body.data.businesses.find(({ id }) => id === business.id);
    expect(saved).toMatchObject({ legalName: 'Sample Foods Inc.', tin: '', registrationNumber: '', tradeName: 'Foodie', contactName: 'Bea Lim', contactEmail: 'bea@foods.example', address: 'New address' });
    expect((await company('get')).body.data.businesses).toMatchObject([{ tradeName: 'Foodie', contactPhone: '0917' }]);
    for (const bad of [{ contactName: '' }, { contactEmail: 'nope' }]) expect((await company('put', `/companies/${business.id}`, { ...details, ...bad })).status).toBe(400);
    expect((await company('put', `/companies/${other.id}`, details)).status).toBe(404);
    expect((await company('put', '/companies/nope', details)).status).toBe(404);
  });

  it('lets a company record its own leases, private to that login', async () => {
    const { login } = await leased();
    const lease = { location: 'Lot 5, Tagaytay', landowner: 'Mr. Reyes', startDate: day(-10), endDate: day(300), monthlyRent: 25000, user: String(owner.id) };
    const saved = await company('post', '/leases', lease);
    expect([saved.status, saved.body.data.status]).toEqual([201, 'active']);
    const path = `/leases/${saved.body.data.id}`;
    for (const bad of [{ location: '' }, { landowner: '' }, { endDate: day(-10) }, { monthlyRent: -1 }]) expect((await company('post', '/leases', { ...lease, ...bad })).status).toBe(400);
    const { businesses: [own] } = (await owner.get('/')).body.data;
    await owner.post(`/businesses/${own.id}/logins`, person({ email: 'bo@foods.example' }));
    const colleague = portal('bo@foods.example');
    expect((await colleague('get')).body.data.ownLeases).toEqual([]);
    expect((await colleague('put', path, lease)).status).toBe(404);
    expect((await colleague('delete', path)).status).toBe(404);
    expect((await owner.get('/')).text).not.toMatch(/Tagaytay/);
    await owner.delete(`/logins/${login.id}`); // losing the landowner's access keeps the company's own records
    expect((await company('put', path, { ...lease, location: 'Lot 6' })).body.data.location).toBe('Lot 6');
    expect((await company('get')).body.data).toMatchObject({ leases: [], ownLeases: [{ location: 'Lot 6' }], summary: { toPay: 0 } });
    expect((await company('delete', path)).status).toBe(200);
  });

  it('counts a payment only after the owner accepts it', async () => {
    const { bill, login } = await leased();
    const send = (over = {}) => company('post', `/bills/${bill.id}/proofs`, { amount: 10000, paidOn: propertyToday(), method: 'check', reference: 'CHK-1', ...over });
    expect((await send({ reference: '' })).status).toBe(400);
    expect((await send({ amount: bill.balance + 1 })).status).toBe(400);
    expect((await Promise.all([send(), send()])).map((x) => x.status).sort()).toEqual([201, 409]);
    expect((await company('get')).body.data.bills[0].paidAmount).toBe(0);
    const [proof] = (await owner.get('/')).body.data.proofs;
    expect((await stranger.post(`/proofs/${proof.id}/review`, { accept: true })).status).toBe(404);
    expect((await owner.post(`/proofs/${proof.id}/review`, { accept: false })).status).toBe(400);
    const accept = () => owner.post(`/proofs/${proof.id}/review`, { accept: true });
    expect((await Promise.all([accept(), accept()])).map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await company('get')).body.data.bills[0].paidAmount).toBe(10000);
    const user = await User.findOne({ email: 'ana@foods.example' });
    expect(await Notification.countDocuments({ user: user._id, title: 'Payment accepted' })).toBe(1);

    // If the bill changed meanwhile, accepting fails and the proof stays open.
    await send({ amount: bill.balance - 10000, reference: 'CHK-2' });
    await owner.post(`/bills/${bill.id}/payments`, { amount: 5000, paidOn: propertyToday() });
    const second = (await owner.get('/')).body.data.proofs.find((x) => x.status === 'pending');
    expect((await owner.post(`/proofs/${second.id}/review`, { accept: true })).status).toBe(409);
    expect((await owner.get('/')).body.data.proofs.find((x) => x.id === second.id).status).toBe('pending');
    expect((await owner.post(`/proofs/${second.id}/review`, { accept: false, reason: 'Not received' })).status).toBe(200);
    await owner.delete(`/logins/${login.id}`);
    expect((await send()).status).toBe(404);
  });

  it('accepts only real receipt files', async () => {
    const { bill } = await leased();
    const user = await User.findOne({ email: 'ana@foods.example' });
    const token = jwt.sign({ id: String(user._id), role: 'business' }, process.env.JWT_SECRET);
    const upload = (buffer) => request(app).post(`/api/business/bills/${bill.id}/proofs`).set('Authorization', `Bearer ${token}`)
      .field('amount', '100').field('paidOn', propertyToday()).field('method', 'check').attach('receipt', buffer, 'receipt.png');
    expect((await upload(Buffer.from('<script>alert(1)</script>'))).status).toBe(400);
    expect((await upload(Buffer.alloc(9 * 1024 * 1024))).body.message).toMatch(/8 MB/);
  });

  it('reminds the company as well as the owner', async () => {
    await leased();
    expect(await runLandReminders()).toEqual({ created: 2 });
    expect(await runLandReminders()).toEqual({ created: 0 });
  });

  it('keeps the owner’s BIR invoice number on the bill', async () => {
    const { bill } = await leased();
    expect((await owner.get('/')).body.data.summary.missingInvoices).toBe(1);
    expect((await owner.put(`/bills/${bill.id}/invoice`, { number: 'SI-001' })).status).toBe(400);
    expect((await owner.put(`/bills/${bill.id}/invoice`, { number: 'SI-001', date: propertyToday() })).status).toBe(200);
    expect((await stranger.put(`/bills/${bill.id}/invoice`, { number: 'X', date: propertyToday() })).status).toBe(404);
    expect((await company('get')).body.data.bills[0].invoiceNumber).toBe('SI-001');
    expect((await owner.get('/')).body.data.summary.missingInvoices).toBe(0);
  });
});

describe('Public listings and inquiries', () => {
  const pub = (path = '') => request(app).get(`/api/listings${path}`);
  const ask = (id, over = {}) => request(app).post(`/api/listings/${id}/inquiries`).send({ companyName: 'Bilis Express', contactName: 'Noel Aquino', email: 'noel@bilis.example', ...over });
  const advert = (over = {}) => ({ published: true, headline: 'Corner lot in Calamba', askingRate: 90, ...over });
  async function listed(over) {
    const { site, parcel, business, ids } = await setup();
    await owner.put(`/sites/${site.id}`, siteBody({ titleNumber: 'SECRET-TCT', notes: 'SECRET-NOTE', latitude: 14.2, longitude: 121.1 }));
    const res = await owner.put(`/parcels/${parcel.id}/listing`, advert(over));
    expect(res.status).toBe(200);
    return { site, parcel, business, ids };
  }

  it('shows only published land and never private details', async () => {
    const { parcel } = await listed();
    const res = await pub(`/${parcel.id}`);
    expect(res.body.data).toMatchObject({ headline: 'Corner lot in Calamba', areaSqm: 400, address: 'Km 42 National Highway', latitude: 14.2 });
    expect(res.text).not.toMatch(/SECRET|land\.owner@|titleNumber|"owner"/);
    expect((await pub()).text).not.toMatch(/SECRET|land\.owner@|titleNumber|"owner"/);
    await owner.put(`/parcels/${parcel.id}/listing`, advert({ showAddress: false }));
    for (const path of ['', `/${parcel.id}`]) expect((await pub(path)).text).not.toMatch(/Km 42|14\.2/);
    await owner.put(`/parcels/${parcel.id}/listing`, advert({ published: false }));
    expect((await pub()).body.data.total).toBe(0);
    expect((await pub(`/${parcel.id}`)).status).toBe(404);
    expect((await ask(parcel.id)).status).toBe(404);
    expect((await pub('/not-an-id')).status).toBe(404);
  });

  it('hides listings of suspended owners', async () => {
    const { parcel } = await listed();
    await User.updateOne({ _id: owner.id }, { status: 'suspended' });
    const found = [(await pub()).body.data.total, (await pub(`/${parcel.id}`)).status];
    await User.updateOne({ _id: owner.id }, { status: 'active' });
    expect(found).toEqual([0, 404]);
  });

  it('filters by place, zoning and size, and treats search text literally', async () => {
    await listed();
    const total = async (query) => (await pub(`?${new URLSearchParams(query)}`)).body.data?.total;
    expect(await total({ q: 'laguna' })).toBe(1);
    expect(await total({ q: '.*' })).toBe(0);
    expect(await total({ zoning: 'industrial' })).toBe(0);
    expect(await total({ zoning: 'commercial', minSqm: 400, maxSqm: 400 })).toBe(1);
    expect(await total({ minSqm: 401 })).toBe(0);
    expect((await pub('?q=a&q=b')).status).toBe(400);
    expect((await pub('?zoning=lunar')).status).toBe(400);
  });

  it('takes the advert down when the parcel is leased, and blocks listing it again', async () => {
    const { parcel, ids } = await listed();
    await owner.post('/leases', leaseBody(ids));
    expect((await pub(`/${parcel.id}`)).status).toBe(404);
    expect((await owner.put(`/parcels/${parcel.id}/listing`, advert())).status).toBe(409);
    expect((await stranger.put(`/parcels/${parcel.id}/listing`, advert())).status).toBe(404);
  });

  it('never leaves a leased parcel advertised when both happen at once', async () => {
    const { parcel, ids } = await setup();
    const [lease] = await Promise.all([owner.post('/leases', leaseBody(ids)), owner.put(`/parcels/${parcel.id}/listing`, advert())]);
    expect(await LandParcel.countDocuments({ _id: parcel.id, 'listing.published': true })).toBe(lease.status === 201 ? 0 : 1);
  });

  it('takes inquiries from the public, but not from bots or with bad details', async () => {
    const { parcel } = await listed();
    expect((await ask(parcel.id, { email: 'nope' })).status).toBe(400);
    expect((await ask(parcel.id, { companyName: { $gt: '' } })).status).toBe(400);
    expect((await ask(parcel.id, { website: 'spam.example' })).status).toBe(201);
    const ok = await ask(parcel.id, { stage: 'won', owner: String(stranger.id) });
    expect([ok.status, ok.body.data]).toEqual([201, null]);
    const { data } = (await owner.get('/')).body;
    expect(data.inquiries).toHaveLength(1);
    expect(data.inquiries[0]).toMatchObject({ stage: 'new', source: 'listing', parcelLabel: 'Parcel A', siteName: 'Highway Lot' });
    expect(data.summary.newInquiries).toBe(1);
    expect(await Notification.countDocuments({ user: owner.id, title: 'New land inquiry' })).toBe(1);
    expect((await stranger.get('/')).body.data.inquiries).toHaveLength(0);
  });

  it('follows an inquiry to a lease, and back if the lease is cancelled', async () => {
    const { parcel } = await listed();
    await ask(parcel.id);
    const current = async () => (await owner.get('/')).body.data.inquiries[0];
    const { id } = await current();
    const move = (body) => owner.put(`/inquiries/${id}`, body);
    expect((await move({ stage: 'visit' })).status).toBe(400);
    expect((await move({ stage: 'lost' })).status).toBe(400);
    expect((await move({ stage: 'won' })).status).toBe(400);
    expect((await move({ stage: 'offer' })).status).toBe(400);
    expect((await stranger.put(`/inquiries/${id}`, { stage: 'contacted' })).status).toBe(404);
    expect((await move({ stage: 'offer', offer: { rentRate: 88, termMonths: 60 } })).body.data.offer).toMatchObject({ rentRate: 88, termMonths: 60 });
    expect((await owner.post(`/inquiries/${id}/notes`, { text: 'Called' })).body.data.notes).toHaveLength(1);

    const made = await Promise.all([1, 2].map(() => owner.post(`/inquiries/${id}/company`)));
    expect(new Set(made.map((r) => r.body.data.businessId)).size).toBe(1);
    expect(await BusinessTenant.countDocuments({ legalName: 'Bilis Express' })).toBe(1);
    const body = leaseBody({ parcelId: parcel.id, businessId: made[0].body.data.businessId }, { startDate: day(20), inquiryId: id });
    const lease = (await owner.post('/leases', body)).body.data;
    expect(await current()).toMatchObject({ stage: 'won', leaseId: lease.id });
    expect((await move({ stage: 'contacted' })).status).toBe(409);
    await owner.delete(`/leases/${lease.id}`);
    expect(await current()).toMatchObject({ stage: 'offer', leaseId: null });
    expect((await stranger.delete(`/inquiries/${id}`)).status).toBe(404);
    expect((await owner.delete(`/inquiries/${id}`)).status).toBe(200);
    expect(await LandInquiry.countDocuments()).toBe(0);
  });

  it('keeps a removed parcel’s name on its inquiries', async () => {
    const { parcel } = await setup();
    expect((await owner.post('/inquiries', { parcelId: parcel.id, companyName: 'Caller', contactName: 'Jo' })).status).toBe(400);
    expect((await owner.post('/inquiries', { parcelId: parcel.id, companyName: 'Caller', contactName: 'Jo', phone: '0917' })).status).toBe(201);
    await owner.delete(`/parcels/${parcel.id}`);
    expect((await owner.get('/')).body.data.inquiries[0].parcelLabel).toBe('Parcel A');
  });

  it('supports land for sale, rent-or-sale filtering, buy inquiries, and marking parcels sold', async () => {
    const { parcel } = await setup();
    const published = await owner.put(`/parcels/${parcel.id}/listing`, {
      published: true,
      listingType: 'sale',
      headline: 'Prime Commercial Lot for Sale',
      salePrice: 12000000,
      salePriceBasis: 'total',
      negotiable: true,
      titleStatus: 'clean_title',
    });
    expect(published.status).toBe(200);
    expect(published.body.data).toMatchObject({ listingType: 'sale', salePrice: 12000000, salePriceBasis: 'total', titleStatus: 'clean_title' });

    expect((await request(app).get('/api/listings?type=sale')).body.data.total).toBe(1);
    expect((await request(app).get('/api/listings?type=rent')).body.data.total).toBe(0);

    // Individual buyer can inquire without a companyName; lease inquiry on a sale-only lot is rejected.
    expect((await request(app).post(`/api/listings/${parcel.id}/inquiries`).send({ intent: 'rent', companyName: 'Co', contactName: 'Ana', email: 'ana@example.com' })).status).toBe(400);
    const buyInq = await request(app).post(`/api/listings/${parcel.id}/inquiries`).send({ intent: 'buy', contactName: 'Marco Reyes', email: 'marco@example.com', message: 'Cash buyer' });
    expect(buyInq.status).toBe(201);

    const portfolio = (await owner.get('/')).body.data;
    expect(portfolio.inquiries[0]).toMatchObject({ intent: 'buy', companyName: 'Marco Reyes', stage: 'new' });
    const inqId = portfolio.inquiries[0].id;

    // Record a purchase offer on the buy inquiry.
    const offerRes = await owner.put(`/inquiries/${inqId}`, { stage: 'offer', offer: { salePrice: 11500000, paymentTerms: 'Cash' } });
    expect(offerRes.status).toBe(200);
    expect(offerRes.body.data.offer).toMatchObject({ salePrice: 11500000, paymentTerms: 'Cash' });

    // Marking the parcel sold unpublishes it, closes the winning inquiry, and blocks re-publishing.
    const soldRes = await owner.post(`/parcels/${parcel.id}/sold`, { buyerName: 'Marco Reyes', soldPrice: 11500000, inquiryId: inqId });
    expect(soldRes.status).toBe(200);
    expect(soldRes.body.data).toMatchObject({ buyerName: 'Marco Reyes', soldPrice: 11500000 });
    expect((await request(app).get('/api/listings?type=sale')).body.data.total).toBe(0);
    expect((await owner.put(`/parcels/${parcel.id}/listing`, { published: true, listingType: 'sale', headline: 'Again' })).status).toBe(409);

    // Unmarking sold makes it available again.
    expect((await owner.delete(`/parcels/${parcel.id}/sold`)).status).toBe(200);
    expect((await owner.put(`/parcels/${parcel.id}/listing`, { published: true, listingType: 'rent_or_sale', headline: 'Rent or Buy Lot', askingRate: 120, salePrice: 12000000 })).status).toBe(200);
    expect((await request(app).get('/api/listings?type=sale')).body.data.total).toBe(1);
    expect((await request(app).get('/api/listings?type=rent')).body.data.total).toBe(1);
  });
});

describe('Permits, reminders and demo data', () => {
  it('tracks permits and lists the ones that expire', async () => {
    const { ids } = await setup();
    const lease = (await owner.post('/leases', leaseBody(ids))).body.data;
    const add = (body) => owner.post(`/leases/${lease.id}/permits`, body);
    expect((await add({ type: 'building_permit' })).body.data.status).toBe('needed');
    expect((await add({ type: 'ecc', issuedOn: day(-5) })).body.data.status).toBe('valid');
    const permit = (await add({ type: 'fire_safety', issuedOn: day(-300), expiresOn: day(-1) })).body.data;
    expect(permit.status).toBe('expired');
    expect((await add({ type: 'other' })).status).toBe(400);
    expect((await add({ type: 'ecc', issuedOn: day(0), expiresOn: day(-1) })).status).toBe(400);
    expect((await owner.get('/')).body.data.keyDates[0]).toMatchObject({ type: 'permit_expiry', permitType: 'fire_safety', date: day(-1) });
    expect((await stranger.put(`/permits/${permit.id}`, { type: 'ecc' })).status).toBe(404);
    expect((await stranger.delete(`/permits/${permit.id}`)).status).toBe(404);
    expect((await stranger.post(`/leases/${lease.id}/permits`, { type: 'ecc' })).status).toBe(404);
    expect((await owner.put(`/permits/${permit.id}`, { type: 'fire_safety', issuedOn: day(0), expiresOn: day(365) })).body.data.status).toBe('valid');
    expect((await owner.delete(`/permits/${permit.id}`)).status).toBe(200);
  });

  it('creates bills and sends each reminder once', async () => {
    const { ids } = await setup();
    const lease = (await owner.post('/leases', leaseBody(ids, { startDate: day(-1), billingFrom: day(-1) }))).body.data;
    await owner.post(`/leases/${lease.id}/permits`, { type: 'fire_safety', issuedOn: day(-300), expiresOn: day(7) });
    expect(await runLandReminders()).toEqual({ created: 2 });
    expect(await runLandReminders()).toEqual({ created: 0 });
    const titles = (await Notification.find({ user: owner.id })).map((n) => n.title).sort();
    expect(titles).toEqual(['Land rent is overdue', 'Permit expires in 7 days']);
  });

  it('seeds a portfolio with paid, partly paid, overdue and upcoming items', async () => {
    await seedLand(owner.id);
    const data = (await owner.get('/')).body.data;
    expect([data.sites.length, data.businesses.length, data.leases.length]).toEqual([4, 6, 8]);
    const bills = data.bills.filter((b) => b.paidAmount > 0 && b.balance > 0);
    expect(bills).toHaveLength(1);
    expect(data.bills.filter((b) => b.paidAmount === 0 && b.status === 'overdue')).toHaveLength(1);
    expect(data.summary.missingCertificates).toBeGreaterThan(0);
    expect(new Set(data.permits.map((p) => p.status))).toEqual(new Set(['needed', 'valid', 'expiring', 'expired']));
    expect(data.summary.refundsDue).toBeGreaterThan(0);
    expect(data.logins).toHaveLength(2);
    expect(data.inquiries.map((i) => i.stage).sort()).toEqual(['contacted', 'lost', 'new', 'new', 'offer', 'visit']);
    expect((await request(app).get('/api/listings')).body.data.total).toBe(3);
    expect(data.proofs.map((p) => p.status).sort()).toEqual(['pending', 'rejected']);
    await expect(seedLand(owner.id)).rejects.toThrow('already has land');
  });
});

describe('Companies and access', () => {
  it('checks the TIN and stops duplicates for the same owner only', async () => {
    expect((await owner.post('/businesses', companyBody({ tin: '123' }))).status).toBe(400);
    expect((await owner.post('/businesses', companyBody({ tin: '123-456-789-00000' }))).body.data.tin).toBe('12345678900000');
    expect((await owner.post('/businesses', companyBody({ tin: '12345678900000' }))).status).toBe(409);
    expect((await stranger.post('/businesses', companyBody({ tin: '12345678900000' }))).status).toBe(201);
  });

  it('keeps every record private to its owner', async () => {
    const { site, parcel, business, ids } = await setup();
    const lease = (await owner.post('/leases', leaseBody(ids))).body.data;
    const attempts = await Promise.all([
      stranger.put(`/sites/${site.id}`, siteBody()),
      stranger.delete(`/sites/${site.id}`),
      stranger.post(`/sites/${site.id}/parcels`, { label: 'X', areaSqm: 1 }),
      stranger.put(`/parcels/${parcel.id}`, { label: 'X', areaSqm: 1 }),
      stranger.put(`/businesses/${business.id}`, companyBody()),
      stranger.post('/leases', leaseBody(ids)),
      stranger.post('/leases/preview', leaseBody(ids)),
      stranger.put(`/leases/${lease.id}`, leaseBody(ids)),
      stranger.post(`/leases/${lease.id}/terminate`, { lastDay: day(0), reason: 'x' }),
      stranger.delete(`/leases/${lease.id}`),
    ]);
    expect(attempts.map((r) => r.status)).toEqual(Array(10).fill(404));
    expect((await stranger.get('/')).body.data).toMatchObject({ sites: [], leases: [], businesses: [] });
    expect((await staff.get('/')).status).toBe(403);
    expect((await request(app).get('/api/landlord/land')).status).toBe(401);
  });
});
