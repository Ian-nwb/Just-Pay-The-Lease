/**
 * Full demo data for a working system: Filipino landlord, staff and residents
 * across four condominium buildings, with six months of rent history (so the
 * income reports have data), partial / overdue / in-review invoices, a posted
 * shared-water bill, maintenance tickets, announcements, payment options,
 * an IOU request, staff and resident messages, and notifications.
 *
 * Expects an empty (reset) database. Refuses to run if any landlord exists.
 * Superadmin accounts are not touched.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-full.js --execute
 * All accounts use the password Password123!
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/shared/models/user.model.js';
import Property from '../src/shared/models/property.model.js';
import Unit from '../src/shared/models/unit.model.js';
import TenantProfile from '../src/shared/models/tenantProfile.model.js';
import Lease from '../src/shared/models/lease.model.js';
import Payment from '../src/shared/models/payment.model.js';
import Ticket from '../src/shared/models/ticket.model.js';
import Announcement from '../src/shared/models/announcements.model.js';
import UtilityBill from '../src/shared/models/utilityBill.model.js';
import { splitAmount } from '../src/shared/services/utilityBill.service.js';
import PaymentOption from '../src/shared/models/paymentOption.model.js';
import IOU from '../src/shared/models/iou.model.js';
import { sendHomeInquiry } from '../src/modules/homes/homeInquiries.service.js';
import { saveHomeListing } from '../src/modules/homes/homes.service.js';
import MessageThread from '../src/shared/models/messageThread.model.js';
import WorkspaceMessage from '../src/shared/models/workspaceMessage.model.js';
import Notification from '../src/shared/models/notification.model.js';
import { seedLand } from './seed-land.js';

const PASSWORD = 'Password123!';
const d = (iso) => new Date(`${iso}T00:00:00.000Z`); // calendar date, UTC midnight
const at = (iso) => new Date(`${iso}+08:00`); // Manila local time
const TODAY = '2026-12-06';
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
const MONTH_NAME = { '01': 'January', '02': 'February', '03': 'March', '04': 'April', '05': 'May', '06': 'June', '07': 'July', '08': 'August', '09': 'September', '10': 'October', '11': 'November', '12': 'December' };
const monthLabel = (key) => `${MONTH_NAME[key.slice(5)]} ${key.slice(0, 4)}`;

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to write demo data.');
  process.exit(0);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  if (await User.exists({ role: 'landlord' })) throw new Error('Landlord accounts already exist. Reset the database first.');

  // ── Landlord ──────────────────────────────────────────────────────────────
  const landlord = await User.create({
    firstName: 'Rafael', lastName: 'Dizon', email: 'landlord@jptl.dev', phone: '09171230001',
    password: PASSWORD, role: 'landlord', plan: 'pro', onboardingCompleted: true, status: 'active', identity: { status: 'approved', verifiedAt: new Date() },
    company: 'Dizon Realty Corporation', timezone: 'Asia/Manila',
    preferences: { currency: 'PHP', timezone: 'Asia/Manila', alerts: { newTicket: true, overduePayment: true, leaseExpiration: true, dailySummaryEmail: false } },
  });

  // ── Condominium buildings ─────────────────────────────────────────────────
  const props = await Property.insertMany([
    { name: 'Alta Vista Tower', address: '120 Paseo de Roxas, Legaspi Village', city: 'Makati City', category: 'Condominium', petsAllowed: false, parkingAvailable: true },
    { name: 'Bayview Suites', address: '2300 Roxas Boulevard', city: 'Pasay City', category: 'Condominium', petsAllowed: true, parkingAvailable: true },
    { name: 'Lumina Heights', address: '45 Katipunan Avenue, Loyola Heights', city: 'Quezon City', category: 'Condominium', petsAllowed: false, parkingAvailable: false },
    { name: 'Narra Residences', address: 'Lot 7, Cebu IT Park, Apas', city: 'Cebu City', category: 'Condominium', petsAllowed: true, parkingAvailable: true },
  ].map((p) => ({ ...p, landlord: landlord._id, timezone: 'Asia/Manila', renewalWindowDays: 60, status: 'active' })));
  const [alta, bayview, lumina, narra] = props;

  // ── Staff ─────────────────────────────────────────────────────────────────
  const staff = (first, last, email, phone, staffType, assigned) => User.create({
    firstName: first, lastName: last, email, phone, password: PASSWORD, role: 'staff', staffType,
    landlord: landlord._id, propertyAssignments: assigned.map((p) => p._id), status: 'active', timezone: 'Asia/Manila',
  });
  const pmKristine = await staff('Kristine', 'Bautista', 'pm@jptl.dev', '09171230002', 'property_manager', [alta, bayview]);
  const pmJoaquin = await staff('Joaquin', 'Villanueva', 'pm2@jptl.dev', '09171230003', 'property_manager', [lumina, narra]);
  const techRamil = await staff('Ramil', 'Tolentino', 'tech@jptl.dev', '09171230004', 'technician', [alta, bayview, lumina]);
  const techArnel = await staff('Arnel', 'Pascual', 'tech2@jptl.dev', '09171230005', 'technician', [narra]);

  // ── Residents ─────────────────────────────────────────────────────────────
  const tenantDefs = [
    ['andrea', 'Andrea', 'Reyes', 'Mother', 'Lourdes Reyes'],
    ['paolo', 'Paolo', 'Mendoza', 'Father', 'Ernesto Mendoza'],
    ['camille', 'Camille', 'Garcia', 'Spouse', 'Mark Garcia'],
    ['jerome', 'Jerome', 'Santos', 'Sister', 'Liza Santos'],
    ['patricia', 'Patricia', 'Ramos', 'Mother', 'Teresita Ramos'],
    ['miguel', 'Miguel', 'Aquino', 'Brother', 'Rafael Aquino'],
    ['bea', 'Bea', 'Castillo', 'Father', 'Ramon Castillo'],
    ['carlo', 'Carlo', 'Navarro', 'Spouse', 'Grace Navarro'],
    ['jasmine', 'Jasmine', 'Flores', 'Mother', 'Corazon Flores'],
    ['enrique', 'Enrique', 'Lopez', 'Spouse', 'Maricel Lopez'],
    ['danica', 'Danica', 'Torres', '', ''], // invited, not yet assigned a unit
  ];
  const tenants = {};
  let phone = 1;
  for (const [key, first, last, relationship, contact] of tenantDefs) {
    tenants[key] = await User.create({
      firstName: first, lastName: last, email: `${key}@jptl.dev`, phone: `0918111${String(phone++).padStart(4, '0')}`, password: PASSWORD,
      role: 'tenant', landlord: landlord._id, status: 'active', timezone: 'Asia/Manila',
      emergencyContact: { name: contact, relationship, phone: contact ? '09190000000' : '' },
      preferences: { privacy: { showPhoneToLandlord: true, showEmergencyContactToLandlord: true, showVehiclesToLandlord: true, vendorDataSharing: true } },
    });
  }

  // ── Units ─────────────────────────────────────────────────────────────────
  const water = (monthlyShare) => [{ utilityType: 'water', billingMode: 'shared_meter', chargeMode: 'actual_bill', monthlyShare }];
  const unitRows = [
    { key: 'alta2201', property: alta, label: 'Unit 22-01', rent: 68000, bed: 2, bath: 2, sqft: 92, parking: 'B2-114', parkingFee: 6000, tenant: 'andrea', start: '2026-03-01', end: '2027-02-28' },
    { key: 'alta1805', property: alta, label: 'Unit 18-05', rent: 52000, bed: 1, bath: 1, sqft: 64, tenant: 'paolo', start: '2026-06-15', end: '2027-06-14' },
    { key: 'alta3001', property: alta, label: 'Unit 30-01 Penthouse', rent: 145000, bed: 3, bath: 3, sqft: 210, parking: 'B1-007', parkingFee: 0 },
    { key: 'alta1210', property: alta, label: 'Unit 12-10', rent: 48000, bed: 1, bath: 1, sqft: 58, tenant: 'camille', start: '2026-01-01', end: '2026-12-31' }, // ending soon
    { key: 'bay1503', property: bayview, label: 'Unit 15-03', rent: 38000, bed: 2, bath: 1, sqft: 60, parking: 'P2-31', parkingFee: 3500, tenant: 'jerome', start: '2026-04-01', end: '2027-03-31' },
    { key: 'bay0908', property: bayview, label: 'Unit 9-08', rent: 29000, bed: 1, bath: 1, sqft: 42, tenant: 'patricia', start: '2026-02-01', end: '2027-01-31' },
    { key: 'bay2112', property: bayview, label: 'Unit 21-12', rent: 41000, bed: 2, bath: 1, sqft: 63 },
    { key: 'lum0302', property: lumina, label: 'Studio 3-02', rent: 18500, bed: 0, bath: 1, sqft: 24, tenant: 'miguel', start: '2026-06-01', end: '2027-05-31', water: 1 },
    { key: 'lum0305', property: lumina, label: 'Studio 3-05', rent: 18500, bed: 0, bath: 1, sqft: 24, tenant: 'bea', start: '2026-07-01', end: '2027-06-30', water: 1 },
    { key: 'lum0401', property: lumina, label: 'Unit 4-01', rent: 24000, bed: 1, bath: 1, sqft: 34, tenant: 'carlo', start: '2026-05-01', end: '2027-04-30', water: 1.5 },
    { key: 'lum0408', property: lumina, label: 'Studio 4-08', rent: 18500, bed: 0, bath: 1, sqft: 24, water: 1 },
    { key: 'nar1101', property: narra, label: 'Unit 11-01', rent: 32000, bed: 2, bath: 2, sqft: 70, parking: 'G-12', parkingFee: 2500, tenant: 'jasmine', start: '2026-03-15', end: '2027-03-14' },
    { key: 'nar0704', property: narra, label: 'Unit 7-04', rent: 26000, bed: 1, bath: 1, sqft: 48, tenant: 'enrique', start: '2026-08-01', end: '2027-07-31' },
    { key: 'nar0902', property: narra, label: 'Unit 9-02', rent: 27000, bed: 1, bath: 1, sqft: 50 },
  ];
  const units = {};
  for (const u of unitRows) {
    units[u.key] = await Unit.create({
      property: u.property._id, label: u.label, monthlyRent: u.rent, bedrooms: u.bed, bathrooms: u.bath, sqft: u.sqft,
      hasParking: Boolean(u.parking), parkingSpot: u.parking || null, parkingFee: u.parkingFee || 0,
      utilityBilling: u.water ? water(u.water) : [],
      tenant: u.tenant ? tenants[u.tenant]._id : null, status: u.tenant ? 'occupied' : 'vacant',
      leaseStart: u.start ? d(u.start) : null, leaseType: 'fixed_term', leaseEnd: u.end ? d(u.end) : null,
    });
  }
  for (const p of props) {
    const all = unitRows.filter((u) => u.property === p);
    const occupied = all.filter((u) => u.tenant).length;
    await Property.updateOne({ _id: p._id }, { $set: { unitsCount: all.length, occupancyRate: Math.round((occupied / all.length) * 100) } });
  }

  // ── Tenancies ─────────────────────────────────────────────────────────────
  const occupiedRows = unitRows.filter((u) => u.tenant);
  for (const u of occupiedRows) {
    const common = {
      property: u.property._id, unit: units[u.key]._id, monthlyRent: u.rent, hasParking: Boolean(u.parking),
      parkingSpot: u.parking || null, parkingFee: u.parkingFee || 0, securityDeposit: u.rent * 2,
      leaseStart: d(u.start), leaseType: 'fixed_term', leaseEnd: d(u.end),
    };
    await TenantProfile.create({ user: tenants[u.tenant]._id, landlord: landlord._id, status: 'active', ...common });
    await Lease.create({ tenant: tenants[u.tenant]._id, landlord: landlord._id, status: 'active', contractPdfUrl: null, covenants: [], ...common });
  }
  await TenantProfile.create({ user: tenants.danica._id, landlord: landlord._id, status: 'pre_added', property: null, unit: null, monthlyRent: 0 });

  // ── Payment options shown to residents ────────────────────────────────────
  await PaymentOption.insertMany([
    { landlord: landlord._id, optionType: 'bank_account', displayName: 'BDO Savings', providerName: 'BDO Unibank', accountHolder: 'Dizon Realty Corporation', accountNumber: '0012 3456 7890', branch: 'Makati Ayala', instructions: 'Use your unit number as the transfer reference, then upload the receipt.' },
    { landlord: landlord._id, optionType: 'ewallet', displayName: 'GCash', providerName: 'GCash', accountHolder: 'Rafael D.', accountNumber: '0917 123 0001', instructions: 'Send the exact amount and upload a screenshot of the confirmation.' },
    { landlord: landlord._id, property: narra._id, optionType: 'bank_account', displayName: 'BPI Cebu', providerName: 'BPI', accountHolder: 'Dizon Realty Corporation', accountNumber: '4455 6677 88', branch: 'Cebu IT Park', instructions: 'For Narra Residences residents.' },
  ]);

  // ── Rent history (July–December 2026) ─────────────────────────────────────
  // Overrides for the current and previous month to show every invoice state.
  const special = {
    'paolo:2026-12': { status: 'pending', review: 'pending_review', submitted: 52000, channel: 'ewallet_transfer' },
    'jerome:2026-11': { status: 'partially_paid', paid: 20000 },
    'jerome:2026-12': { status: 'pending' }, // overdue (due 5 Dec)
    'patricia:2026-12': { status: 'pending' }, // overdue
    'miguel:2026-12': { status: 'pending', iou: true },
    'carlo:2026-12': { status: 'pending', review: 'pending_review', submitted: 24000, channel: 'onsite' },
    'enrique:2026-12': { status: 'pending' }, // due later this month
    'bea:2026-12': { status: 'pending' },
  };
  const channels = ['bank_transfer', 'ewallet_transfer', 'qr_transfer', 'bank_transfer', 'onsite'];
  const invoices = {};
  let seq = 0;
  for (const u of occupiedRows) {
    for (const key of MONTHS) {
      if (key < u.start.slice(0, 7)) continue;
      const dueDay = u.tenant === 'enrique' || u.tenant === 'bea' ? '20' : '05';
      const due = `${key}-${dueDay}`;
      const amount = u.rent + (u.parkingFee || 0);
      const s = special[`${u.tenant}:${key}`] || { status: 'paid', paid: amount };
      const paid = s.status === 'paid' ? amount : (s.paid || 0);
      const channel = s.channel || channels[seq++ % channels.length];
      const paidOn = s.status === 'paid' ? (key === '2026-12' ? `${key}-0${2 + (seq % 3)}` : `${key}-0${1 + (seq % 5)}`) : due;
      const tag = `${u.tenant.toUpperCase()}-${key.replace('-', '')}`;
      invoices[`${u.tenant}:${key}`] = await Payment.create({
        tenant: tenants[u.tenant]._id, unit: units[u.key]._id, property: u.property._id,
        amount, baseRent: u.rent, parkingFee: u.parkingFee || 0, utilityFee: 0, chargeType: 'rent',
        dueDate: d(due), period: `Rent Due ${monthLabel(key)}`, status: s.status, paidAmount: paid,
        paymentAllocations: paid > 0 ? [{ amount: paid, channel, confirmedAt: d(paidOn), confirmedBy: landlord._id, reference: `TRX-${tag}` }] : [],
        paidAt: s.status === 'paid' ? d(paidOn) : null,
        paymentChannel: paid > 0 || s.review ? channel : null,
        paymentMethod: paid > 0 ? { bank_transfer: 'Bank Transfer', ewallet_transfer: 'GCash', qr_transfer: 'QR Ph', onsite: 'Cash (onsite)' }[channel] : null,
        receiptNumber: s.status === 'paid' ? `RCP-${tag}` : null,
        reviewStatus: s.review || null, submittedAmount: s.submitted || null, submittedAt: s.review ? at('2026-12-04T10:15:00') : null,
        tenantPaymentNote: s.review ? (channel === 'onsite' ? 'Paid cash at the admin office.' : 'Sent through GCash this morning.') : '',
      });
    }
  }

  // IOU: Miguel asks to pay December rent later.
  const miguelDec = invoices['miguel:2026-12'];
  await IOU.create({
    payment: miguelDec._id, tenant: tenants.miguel._id, landlord: landlord._id, property: lumina._id,
    amount: miguelDec.amount, reason: 'My salary was delayed this month. I can settle the full amount on the 15th.',
    proposedDueDate: d('2026-12-15'), originalDueDate: miguelDec.dueDate, status: 'pending',
  });

  // ── Shared water bill (Lumina Heights, November) ─────────────────────────
  const lumOccupied = occupiedRows.filter((u) => u.property === lumina);
  const waterTotal = 3480;
  // The app's own split, so the shares add up to the bill exactly (whole centavos).
  const waterAmounts = splitAmount(waterTotal, lumOccupied.map((u) => u.water));
  const bill = await UtilityBill.create({
    landlord: landlord._id, property: lumina._id, utilityType: 'water', periodKey: '2026-11', totalAmount: waterTotal,
    sourceReference: 'Maynilad SOA 2026-11-0457', splitMethod: 'by_share', dueDate: d('2026-12-10'),
    allocations: [], status: 'posted', postedAt: at('2026-12-01T09:00:00'),
    history: [{ action: 'created', by: landlord._id, at: at('2026-12-01T08:50:00') }, { action: 'posted', by: landlord._id, at: at('2026-12-01T09:00:00') }],
  });
  const allocations = [];
  for (const [i, u] of lumOccupied.entries()) {
    const amount = waterAmounts[i];
    const paid = i === 0;
    const payment = await Payment.create({
      tenant: tenants[u.tenant]._id, unit: units[u.key]._id, property: lumina._id,
      amount, baseRent: 0, parkingFee: 0, utilityFee: amount, chargeType: 'utility', utilityBill: bill._id,
      dueDate: d('2026-12-10'), period: 'Water bill November 2026', notes: 'Source bill Maynilad SOA 2026-11-0457',
      status: paid ? 'paid' : 'pending', paidAmount: paid ? amount : 0, paidAt: paid ? d('2026-12-03') : null,
      paymentChannel: paid ? 'ewallet_transfer' : null, paymentMethod: paid ? 'GCash' : null,
      paymentAllocations: paid ? [{ amount, channel: 'ewallet_transfer', confirmedAt: d('2026-12-03'), confirmedBy: landlord._id, reference: 'TRX-WATER-NOV' }] : [],
      receiptNumber: paid ? `RCP-WATER-${u.tenant.toUpperCase()}` : null,
    });
    allocations.push({ unit: units[u.key]._id, tenant: tenants[u.tenant]._id, unitLabel: u.label, weight: u.water, amount, payment: payment._id });
  }
  await UtilityBill.updateOne({ _id: bill._id }, { $set: { allocations } });

  // ── Maintenance tickets ───────────────────────────────────────────────────
  const history = (steps) => steps.map(([status, by, role, when, note = '']) => ({ status, changedBy: by._id, userRole: role, timestamp: at(when), note }));
  const tech = (u) => ({ name: `${u.firstName} ${u.lastName}`, phone: u.phone, company: 'Dizon Realty Maintenance', eta: '' });
  await Ticket.create([
    { title: 'Aircon not cooling', description: 'The bedroom split-type aircon only blows warm air since last night.', category: 'HVAC', priority: 'high', status: 'in_progress', tenant: tenants.andrea._id, unit: units.alta2201._id, assignedStaff: techRamil._id, assignedTechnician: { ...tech(techRamil), eta: 'Today, 3:00 PM' }, entryPreference: 'ok_if_not_home',
      statusHistory: history([['submitted', tenants.andrea, 'tenant', '2026-12-05T21:10:00'], ['acknowledged', landlord, 'landlord', '2026-12-06T08:30:00'], ['in_progress', landlord, 'landlord', '2026-12-06T09:00:00', 'Ramil assigned']]) },
    { title: 'Leaking bathroom faucet', description: 'Constant drip from the bathroom sink faucet, worse at night.', category: 'Plumbing', priority: 'medium', status: 'submitted', tenant: tenants.miguel._id, unit: units.lum0302._id, entryPreference: 'must_be_present',
      statusHistory: history([['submitted', tenants.miguel, 'tenant', '2026-12-05T18:40:00']]) },
    { title: 'Ref not cooling properly', description: 'The refrigerator included with the unit stopped cooling the lower compartment.', category: 'Appliance', priority: 'medium', status: 'acknowledged', tenant: tenants.jerome._id, unit: units.bay1503._id, assignedStaff: techRamil._id, assignedTechnician: { ...tech(techRamil), eta: 'Tomorrow, 10:00 AM' }, entryPreference: 'must_be_present',
      statusHistory: history([['submitted', tenants.jerome, 'tenant', '2026-12-04T19:00:00'], ['acknowledged', landlord, 'landlord', '2026-12-05T09:15:00']]) },
    { title: 'Tripping circuit breaker', description: 'The kitchen breaker trips when the microwave and kettle run together.', category: 'Electrical', priority: 'high', status: 'in_progress', tenant: tenants.jasmine._id, unit: units.nar1101._id, assignedStaff: techArnel._id, assignedTechnician: { ...tech(techArnel), eta: 'Today, 1:00 PM' }, entryPreference: 'ok_if_not_home',
      statusHistory: history([['submitted', tenants.jasmine, 'tenant', '2026-12-05T07:45:00'], ['in_progress', landlord, 'landlord', '2026-12-05T10:00:00', 'Arnel assigned']]) },
    { title: 'Ants in the kitchen', description: 'Small ants keep coming in near the sink and countertop.', category: 'Pest', priority: 'low', status: 'resolved', tenant: tenants.camille._id, unit: units.alta1210._id, assignedStaff: techRamil._id, assignedTechnician: tech(techRamil), entryPreference: 'ok_if_not_home',
      statusHistory: history([['submitted', tenants.camille, 'tenant', '2026-11-20T08:00:00'], ['in_progress', landlord, 'landlord', '2026-11-21T09:00:00'], ['resolved', landlord, 'landlord', '2026-11-22T15:30:00', 'Treated kitchen and entry points']]) },
    { title: 'Hallway light flickering', description: 'The ceiling light outside the unit door flickers on and off.', category: 'Electrical', priority: 'low', status: 'resolved', tenant: tenants.patricia._id, unit: units.bay0908._id, assignedStaff: techRamil._id, assignedTechnician: tech(techRamil),
      statusHistory: history([['submitted', tenants.patricia, 'tenant', '2026-11-10T20:00:00'], ['resolved', landlord, 'landlord', '2026-11-12T11:00:00', 'Replaced ballast']]) },
  ]);

  // ── Announcements ─────────────────────────────────────────────────────────
  await Announcement.create([
    { title: 'Water interruption on Saturday', content: 'Maynilad will cut the water supply from 9:00 AM to 3:00 PM this Saturday for line repairs. Please store water ahead of time.', category: 'Maintenance', author: landlord._id, property: lumina._id },
    { title: 'Elevator 2 maintenance', content: 'Elevator 2 will be under preventive maintenance on Tuesday from 1:00 PM to 4:00 PM. Please use Elevators 1 and 3.', category: 'Maintenance', author: landlord._id, property: alta._id },
    { title: 'Holiday office hours', content: 'The admin office will be closed on 24–25 December and 31 December–1 January. Rent can still be paid online and receipts uploaded in the portal.', category: 'General', author: landlord._id, property: null },
    { title: 'Typhoon preparedness reminder', content: 'Keep balcony doors closed and bring in plants and furniture when a storm signal is raised. Report any leaks through Maintenance right away.', category: 'Policy', author: landlord._id, property: bayview._id },
  ]);

  // ── Public home listings and one inquiry ──────────────────────────────────
  const advertise = (key, body) => saveHomeListing(landlord._id, String(units[key]._id), { published: true, ...body });
  await advertise('lum0408', { homeType: 'studio', areaSqm: 24, headline: 'Quiet studio, ready to move in', description: 'Own bathroom and kitchen counter. Water is shared between the units on the floor.' });
  await advertise('bay2112', { homeType: 'condo', areaSqm: 63, headline: 'Two-bedroom condo with a bay view', description: 'High floor, good for a small family.' });
  await advertise('nar0902', { homeType: 'apartment', areaSqm: 50, headline: 'One-bedroom apartment near offices', description: 'Walking distance to shops and transport.' });
  await sendHomeInquiry(String(units.lum0408._id), { name: 'Rina Cruz', email: 'rina@renter.example', phone: '09170000021', message: 'Hi, is this still available? Can I visit this weekend?' });

  // ── Messages ──────────────────────────────────────────────────────────────
  const thread = async (a, b, property, unit, lines) => {
    const participants = [String(a._id), String(b._id)].sort();
    const t = await MessageThread.create({ property: property._id, unit: unit?._id || null, participants, participantKey: `${property._id}:${unit?._id || 'property'}:${participants.join(':')}`, lastMessageAt: at(lines.at(-1)[2]) });
    for (const [sender, body, when, read = true] of lines) {
      await WorkspaceMessage.create({ thread: t._id, sender: sender._id, body, createdAt: at(when), updatedAt: at(when), readBy: read ? [a._id, b._id] : [sender._id] });
    }
  };
  await thread(landlord, techRamil, alta, null, [
    [landlord, 'Ramil, can you check the aircon at Unit 22-01 today? Andrea says it is blowing warm air.', '2026-12-06T08:35:00'],
    [techRamil, 'Yes sir, I can be there by 3 PM. I will bring freon in case it needs recharging.', '2026-12-06T08:52:00'],
    [landlord, 'Thanks. Update the ticket when you are done.', '2026-12-06T08:55:00', false],
  ]);
  await thread(tenants.andrea, landlord, alta, units.alta2201, [
    [tenants.andrea, 'Good morning po. Just following up on the aircon, it is really hot in the bedroom.', '2026-12-06T08:20:00'],
    [landlord, 'Good morning Andrea. Ramil will be there around 3 PM today.', '2026-12-06T08:40:00'],
    [tenants.andrea, 'Salamat po!', '2026-12-06T08:41:00', false],
  ]);
  await thread(tenants.jerome, pmKristine, bayview, units.bay1503, [
    [tenants.jerome, 'Hi Ms. Kristine, I will pay the rest of November and December on the 10th, payday ko po.', '2026-12-05T19:30:00'],
    [pmKristine, 'Noted, Jerome. Please upload the receipt in the portal once paid.', '2026-12-05T20:05:00'],
  ]);
  await thread(pmJoaquin, techArnel, narra, null, [
    [pmJoaquin, 'Arnel, Unit 11-01 breaker keeps tripping. Can you check today?', '2026-12-05T09:50:00'],
    [techArnel, 'On it sir. I will check the load on the kitchen circuit.', '2026-12-05T10:05:00'],
  ]);

  // ── Notifications ─────────────────────────────────────────────────────────
  await Notification.insertMany([
    { user: landlord._id, title: 'Receipt to review', body: 'Paolo Mendoza uploaded a ₱52,000 GCash receipt for Unit 18-05.', type: 'payment', refModel: 'Payment', refId: invoices['paolo:2026-12']._id, createdAt: at('2026-12-04T10:15:00') },
    { user: landlord._id, title: 'Onsite payment to confirm', body: 'Carlo Navarro paid ₱24,000 cash for Unit 4-01.', type: 'payment', refModel: 'Payment', refId: invoices['carlo:2026-12']._id, createdAt: at('2026-12-04T11:00:00') },
    { user: landlord._id, title: 'New maintenance request', body: 'Leaking bathroom faucet at Lumina Heights, Studio 3-02.', type: 'maintenance', createdAt: at('2026-12-05T18:40:00') },
    { user: landlord._id, title: 'Lease ending soon', body: 'Camille Garcia’s lease for Unit 12-10 ends on 31 December 2026.', type: 'lease', createdAt: at('2026-12-01T08:00:00'), read: true },
    { user: tenants.andrea._id, title: 'Technician on the way', body: 'Ramil Tolentino is scheduled for today, 3:00 PM.', type: 'maintenance', createdAt: at('2026-12-06T09:00:00') },
    { user: tenants.jerome._id, title: 'Rent overdue', body: 'December rent of ₱41,500 was due on 5 December.', type: 'payment', refModel: 'Payment', refId: invoices['jerome:2026-12']._id, createdAt: at('2026-12-06T08:00:00') },
    { user: tenants.camille._id, title: 'Your lease ends soon', body: 'Your lease for Unit 12-10 ends on 31 December 2026. You can request a renewal from the Lease tab.', type: 'lease', createdAt: at('2026-12-01T08:00:00') },
  ]);

  // ── Land leased to businesses ─────────────────────────────────────────────
  await seedLand(landlord._id);

  console.log('  land companies     company@jptl.dev, company2@jptl.dev');
  console.log(`Full demo data created (${TODAY}). Password for every account: ${PASSWORD}`);
  console.log(`  landlord           ${landlord.email}`);
  console.log(`  property managers  ${pmKristine.email}, ${pmJoaquin.email}`);
  console.log(`  technicians        ${techRamil.email}, ${techArnel.email}`);
  console.log(`  residents          ${tenantDefs.map(([k]) => `${k}@jptl.dev`).join(', ')}`);
} finally {
  await mongoose.disconnect();
}
