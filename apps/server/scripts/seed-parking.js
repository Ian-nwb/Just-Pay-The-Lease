/**
 * Demo parking spaces for rent on the Market, in landlord@jptl.dev's buildings.
 * Refuses to run if any parking space exists.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-parking.js --execute
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/shared/models/user.model.js';
import Property from '../src/shared/models/property.model.js';
import ParkingSpace from '../src/shared/models/parkingSpace.model.js';

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to add demo parking spaces.');
  process.exit(0);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  if (await ParkingSpace.exists({})) throw new Error('Parking spaces already exist. Nothing was changed.');
  const landlord = await User.findOne({ email: 'landlord@jptl.dev', role: 'landlord' }).lean();
  if (!landlord) throw new Error('landlord@jptl.dev not found. Run npm run seed:full first.');
  const buildings = await Property.find({ landlord: landlord._id }).sort({ createdAt: 1 }).limit(4).lean();
  if (!buildings.length) throw new Error('landlord@jptl.dev has no buildings.');
  const at = (i) => buildings[i % buildings.length];
  const where = (b) => [b.address, b.city].filter(Boolean).join(', ');
  const photo = (n) => ({ url: `/images/property-${n}.jpg`, publicId: '', width: 1376, height: 768 });
  const spaces = [
    { property: at(0)._id, title: `Covered slot at ${at(0).name}`, label: 'B2-14', location: where(at(0)), vehicle: 'car', covered: true, monthlyRate: 4500, description: 'Basement level 2, near the elevator. 24/7 access with a building sticker.', media: [photo(1)] },
    { property: at(1)._id, title: `Motorcycle slot at ${at(1).name}`, label: 'M-07', location: where(at(1)), vehicle: 'motorcycle', covered: true, monthlyRate: 1200, description: 'Ground-floor motorcycle bay with CCTV.' },
    { property: at(2)._id, title: `Open-air slot at ${at(2).name}`, label: 'P-03', location: where(at(2)), vehicle: 'car', covered: false, monthlyRate: 2500, description: 'Open-air lot beside the lobby. Guard on duty at night.', media: [photo(2)] },
    { property: at(3)._id, title: `SUV / van slot at ${at(3).name}`, label: 'B1-02', location: where(at(3)), vehicle: 'suv_van', covered: true, monthlyRate: 5500, description: 'Wide slot for SUVs and vans, 2.1 m height clearance.', media: [photo(3)] },
  ].map((space) => ({ ...space, hostId: landlord._id, createdBy: landlord._id }));
  await ParkingSpace.insertMany(spaces);
  console.log(`Added ${spaces.length} parking spaces for landlord@jptl.dev.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
