/**
 * Adds seven more demo accounts next to the existing data: a landlord with a building,
 * a property manager, a technician, two residents with leases and two Market renters.
 * Nothing existing is changed. Refuses to run if any of these accounts exists, and
 * writes everything or nothing.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-more.js --execute
 * Every account gets its own random password, added to ACCOUNTS.md.
 */
import 'dotenv/config';
import { appendFile } from 'node:fs/promises';
import mongoose from 'mongoose';
import User from '../src/shared/models/user.model.js';
import Property from '../src/shared/models/property.model.js';
import Unit from '../src/shared/models/unit.model.js';
import TenantProfile from '../src/shared/models/tenantProfile.model.js';
import Lease from '../src/shared/models/lease.model.js';
import Payment from '../src/shared/models/payment.model.js';
import { generateTemporaryPassword } from '../src/shared/utils/temporaryPassword.js';

const ACCOUNTS_FILE = new URL('../../../ACCOUNTS.md', import.meta.url);
const d = (iso) => new Date(`${iso}T00:00:00.000Z`); // calendar date, UTC midnight

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to add the accounts.');
  process.exit(0);
}

const PEOPLE = {
  landlord: ['Teresa', 'Magsaysay', 'landlord2@jptl.dev', '09171235500', 'Landlord', 'Mango Grove Residences'],
  pm: ['Nico', 'Salazar', 'pm3@jptl.dev', '09171235501', 'Property manager', 'Mango Grove Residences'],
  tech: ['Dante', 'Robles', 'tech3@jptl.dev', '09171235502', 'Technician', 'Mango Grove Residences'],
  resident1: ['Isabel', 'Navarro', 'isabel@jptl.dev', '09181115501', 'Resident', 'Unit 2-01, January rent due'],
  resident2: ['Marco', 'Dela Rosa', 'marco@jptl.dev', '09181115502', 'Resident', 'Unit 3-04, January rent due'],
  renter1: ['Gian', 'Ocampo', 'gian@jptl.dev', '09181115503', 'Market renter', 'No lease'],
  renter2: ['Hannah', 'Uy', 'hannah@jptl.dev', '09181115504', 'Market renter', 'No lease'],
};
const passwords = Object.fromEntries(Object.keys(PEOPLE).map((key) => [key, generateTemporaryPassword()]));

await mongoose.connect(process.env.MONGO_URI);
try {
  const taken = await User.find({ email: { $in: Object.values(PEOPLE).map((p) => p[2]) } }).select('email').lean();
  if (taken.length) throw new Error(`Already added: ${taken.map((u) => u.email).join(', ')}. Nothing was changed.`);

  await mongoose.connection.transaction(async (session) => {
    const add = async (Model, doc) => (await Model.create([doc], { session }))[0];
    const person = (key, extra) => {
      const [firstName, lastName, email, phone] = PEOPLE[key];
      return add(User, { firstName, lastName, email, phone, password: passwords[key], status: 'active', timezone: 'Asia/Manila', ...extra });
    };

    const landlord = await person('landlord', {
      role: 'landlord', onboardingCompleted: true, company: 'Magsaysay Rentals', identity: { status: 'approved', verifiedAt: new Date() },
      preferences: { currency: 'PHP', timezone: 'Asia/Manila' },
    });
    const property = await add(Property, {
      name: 'Mango Grove Residences', address: '27 Mango Avenue', city: 'Cebu City', category: 'Residential', petsAllowed: true, parkingAvailable: true,
      landlord: landlord._id, timezone: 'Asia/Manila', renewalWindowDays: 60, status: 'active', unitsCount: 3, occupancyRate: 67,
    });
    const staff = { role: 'staff', landlord: landlord._id, propertyAssignments: [property._id] };
    await person('pm', { ...staff, staffType: 'property_manager' });
    await person('tech', { ...staff, staffType: 'technician' });

    for (const [key, label, monthlyRent, bedrooms] of [['resident1', 'Unit 2-01', 18000, 1], ['resident2', 'Unit 3-04', 24000, 2]]) {
      const tenant = await person(key, { role: 'tenant', landlord: landlord._id });
      const dates = { leaseStart: d('2026-12-05'), leaseType: 'fixed_term', leaseEnd: d('2027-12-04') };
      const unit = await add(Unit, { property: property._id, label, monthlyRent, bedrooms, bathrooms: 1, sqft: 30 + bedrooms * 12, tenant: tenant._id, status: 'occupied', ...dates });
      const terms = { property: property._id, unit: unit._id, monthlyRent, securityDeposit: monthlyRent * 2, ...dates };
      await add(TenantProfile, { user: tenant._id, landlord: landlord._id, status: 'active', ...terms });
      await add(Lease, { tenant: tenant._id, landlord: landlord._id, status: 'active', contractPdfUrl: null, covenants: [], ...terms });
      await add(Payment, { tenant: tenant._id, unit: unit._id, property: property._id, amount: monthlyRent, baseRent: monthlyRent, parkingFee: 0, utilityFee: 0, dueDate: d('2027-01-05'), period: 'Rent Due January 2027', status: 'pending', paidAmount: 0 });
    }
    await add(Unit, { property: property._id, label: 'Unit 4-02', monthlyRent: 20000, bedrooms: 1, bathrooms: 1, sqft: 42, status: 'vacant', leaseType: 'fixed_term' });

    const renter = { role: 'tenant', landlord: null, tenantApprovalStatus: 'not_required', selfRegistered: true };
    await person('renter1', renter);
    await person('renter2', renter);
  });

  const rows = Object.entries(PEOPLE).map(([key, [first, last, email, , role, note]]) => `| ${role} | ${first} ${last} | \`${email}\` | \`${passwords[key]}\` | ${note} |`);
  const section = `\n## Added accounts (npm run seed:more)\n\nSign in at \`/login\`. Each account has its own password.\n\n| Role | Name | Email | Password | Details |\n| --- | --- | --- | --- | --- |\n${rows.join('\n')}\n`;
  await appendFile(ACCOUNTS_FILE, section).catch((error) => {
    console.error(`ACCOUNTS.md could not be updated (${error.message}). Save these now:${section}`);
  });
  console.log(`Added ${rows.length} accounts. Passwords are in ACCOUNTS.md.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
