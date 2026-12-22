/**
 * Minimal demo data: one account per role (landlord, property manager,
 * technician, resident) with one property, two units, an active lease, rent
 * invoices and a ticket. Superadmin accounts are not touched.
 *
 * Expects an empty (reset) database. Refuses to run if any landlord exists.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-minimal.js --execute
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

const PASSWORD = 'Password123!';
const d = (iso) => new Date(`${iso}T00:00:00.000Z`);

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to write demo data.');
  process.exit(0);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  if (await User.exists({ role: 'landlord' })) throw new Error('Landlord accounts already exist. Reset the database first.');

  const landlord = await User.create({
    firstName: 'Alexander', lastName: 'Vance', email: 'landlord@jptl.dev', phone: '09171234500',
    password: PASSWORD, role: 'landlord', plan: 'pro', onboardingCompleted: true, status: 'active', identity: { status: 'approved', verifiedAt: new Date() },
    company: 'Vance Realty Holdings', timezone: 'Asia/Manila',
    preferences: { currency: 'PHP', timezone: 'Asia/Manila', alerts: { newTicket: true, overduePayment: true, leaseExpiration: true, dailySummaryEmail: false } },
  });

  const property = await Property.create({
    name: 'Aura Sky Towers & Residences', address: '88 Ayala Avenue', city: 'Makati City', category: 'Residential',
    petsAllowed: true, parkingAvailable: true, landlord: landlord._id, timezone: 'Asia/Manila', renewalWindowDays: 60, status: 'active',
  });

  const pm = await User.create({
    firstName: 'Maria', lastName: 'Santos', email: 'pm@jptl.dev', phone: '09171234501', password: PASSWORD,
    role: 'staff', staffType: 'property_manager', landlord: landlord._id, propertyAssignments: [property._id], status: 'active',
  });
  const tech = await User.create({
    firstName: 'Ramon', lastName: 'Cruz', email: 'tech@jptl.dev', phone: '09171234502', password: PASSWORD,
    role: 'staff', staffType: 'technician', landlord: landlord._id, propertyAssignments: [property._id], status: 'active',
  });
  const tenant = await User.create({
    firstName: 'Sophia', lastName: 'Lim', email: 'sophia@jptl.dev', phone: '09181110001', password: PASSWORD,
    role: 'tenant', landlord: landlord._id, status: 'active', timezone: 'Asia/Manila',
    emergencyContact: { name: 'Rosa Lim', relationship: 'Mother', phone: '09190000000' },
    preferences: { privacy: { showPhoneToLandlord: true, showEmergencyContactToLandlord: true, showVehiclesToLandlord: true, vendorDataSharing: true } },
  });

  const lease = { monthlyRent: 45000, parkingFee: 5000, leaseStart: '2026-01-15', leaseEnd: '2027-01-14' };
  const occupied = await Unit.create({
    property: property._id, label: 'Unit 14B', monthlyRent: lease.monthlyRent, bedrooms: 2, bathrooms: 2, sqft: 85,
    hasParking: true, parkingSpot: 'B2-14', parkingFee: lease.parkingFee, tenant: tenant._id, status: 'occupied',
    leaseStart: d(lease.leaseStart), leaseType: 'fixed_term', leaseEnd: d(lease.leaseEnd),
  });
  await Unit.create({ property: property._id, label: 'Unit 9C', monthlyRent: 38000, bedrooms: 1, bathrooms: 1, sqft: 55, status: 'vacant', leaseType: 'fixed_term' });
  await Property.updateOne({ _id: property._id }, { $set: { unitsCount: 2, occupancyRate: 50 } });

  const common = {
    property: property._id, unit: occupied._id, monthlyRent: lease.monthlyRent, hasParking: true, parkingSpot: 'B2-14', parkingFee: lease.parkingFee,
    securityDeposit: lease.monthlyRent * 2, leaseStart: d(lease.leaseStart), leaseType: 'fixed_term', leaseEnd: d(lease.leaseEnd),
  };
  await TenantProfile.create({ user: tenant._id, landlord: landlord._id, status: 'active', ...common });
  await Lease.create({ tenant: tenant._id, landlord: landlord._id, status: 'active', contractPdfUrl: null, covenants: [], ...common });

  const amount = lease.monthlyRent + lease.parkingFee;
  const base = { tenant: tenant._id, unit: occupied._id, property: property._id, amount, baseRent: lease.monthlyRent, parkingFee: lease.parkingFee, utilityFee: 0 };
  await Payment.create({
    ...base, dueDate: d('2026-11-05'), period: 'Rent Due November 2026', status: 'paid', paidAmount: amount, paidAt: d('2026-11-05'),
    paymentChannel: 'bank_transfer', paymentMethod: 'Bank Transfer', receiptNumber: 'RCP-SOPHIA-NOV',
    paymentAllocations: [{ amount, channel: 'bank_transfer', confirmedAt: d('2026-11-05'), confirmedBy: landlord._id, reference: 'TRX-SOPHIA-NOV2026' }],
  });
  await Payment.create({ ...base, dueDate: d('2026-12-05'), period: 'Rent Due December 2026', status: 'pending', paidAmount: 0 });

  await Ticket.create({
    title: 'Aircon not cooling', description: 'The bedroom split-type aircon blows warm air since yesterday.', category: 'HVAC', priority: 'high',
    status: 'in_progress', tenant: tenant._id, unit: occupied._id, assignedStaff: tech._id,
    assignedTechnician: { name: 'Ramon Cruz', phone: '09171234502', company: 'JPTL Technician', eta: 'Today, 3:00 PM' }, entryPreference: 'ok_if_not_home',
  });

  console.log('Minimal demo data created. Password for every account: Password123!');
  for (const u of [landlord, pm, tech, tenant]) console.log(`  ${u.role === "staff" ? u.staffType : u.role}  ${u.email}`);
} finally {
  await mongoose.disconnect();
}
