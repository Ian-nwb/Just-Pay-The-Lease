/**
 * Demo accounts that hold several roles (one account: renter / resident, host, company).
 * Run after seed:full, seed:market and migrate:roles. Safe to run again.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-roles.js --execute
 *
 * - andrea@jptl.dev: resident of Alta Vista Tower + host (lists her own parking slot)
 * - guest@jptl.dev: Market renter + company login (if a company exists in the land demo data)
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import User, { rolesOf } from '../src/shared/models/user.model.js';
import ParkingSpace from '../src/shared/models/parkingSpace.model.js';
import { BusinessAccess, BusinessTenant } from '../src/shared/models/land.model.js';

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to add the multi-role demo accounts.');
  process.exit(0);
}

const addRoles = async (email, extra, set = {}) => {
  const user = await User.findOne({ email });
  if (!user) return null;
  user.roles = [...new Set([...rolesOf(user), ...extra])];
  Object.assign(user, set);
  await user.save();
  return user;
};

await mongoose.connect(process.env.MONGO_URI);
try {
  const lines = [];

  const andrea = await addRoles('andrea@jptl.dev', ['landlord']);
  if (andrea) {
    if (!await ParkingSpace.exists({ hostId: andrea._id })) {
      await ParkingSpace.create({
        hostId: andrea._id, createdBy: andrea._id, title: 'Spare covered slot in Makati', label: 'B3-22',
        location: 'Legaspi Village, Makati City', vehicle: 'car', covered: true, monthlyRate: 4000,
        description: 'My extra slot while I don’t have a car. Building sticker needed.',
      });
    }
    lines.push(`andrea@jptl.dev   roles: ${rolesOf(andrea).join(', ')} (resident, also hosts a parking slot)`);
  }

  const company = await BusinessTenant.findOne({}).sort({ createdAt: 1 }).lean();
  const guest = await addRoles('guest@jptl.dev', company ? ['business'] : []);
  if (guest && company && !await BusinessAccess.exists({ user: guest._id, business: company._id })) {
    await BusinessAccess.create({ owner: company.owner, business: company._id, user: guest._id });
  }
  if (guest) lines.push(`guest@jptl.dev    roles: ${rolesOf(guest).join(', ')}${company ? ` (company: ${company.tradeName || company.legalName})` : ' (no company in the data to join)'}`);


  console.log(lines.length ? `Multi-role demo accounts (password Password123!):\n${lines.join('\n')}` : 'No demo accounts found. Run seed:full and seed:market first.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
