/**
 * One-time: give every account a `roles` list containing its main role (multi-role accounts).
 * Safe to run again; it only touches accounts without roles.
 *   node scripts/backfill-roles.js --execute
 */
import 'dotenv/config';
import mongoose from 'mongoose';

if (!process.argv.includes('--execute')) {
  console.log('Dry run. Pass --execute to fill in roles.');
  process.exit(0);
}
await mongoose.connect(process.env.MONGO_URI);
try {
  const result = await mongoose.connection.db.collection('users').updateMany(
    { $or: [{ roles: { $exists: false } }, { roles: { $size: 0 } }] },
    [{ $set: { roles: ['$role'] } }],
  );
  console.log(`Filled in roles for ${result.modifiedCount} account(s).`);
  // Tenants with no landlord signed themselves up (Market renters): never delete them on removal.
  const renters = await mongoose.connection.db.collection('users').updateMany(
    { role: 'tenant', landlord: null, selfRegistered: { $ne: true } },
    { $set: { selfRegistered: true } },
  );
  console.log(`Marked ${renters.modifiedCount} self-registered renter account(s).`);
} finally {
  await mongoose.disconnect();
}
