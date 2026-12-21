/**
 * Adds photos to the demo homes and land listings that have none, so the public pages and the
 * landing page don't show empty placeholders. Run after seed:full. Safe to run again: a listing
 * that already has photos is left alone.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-listing-photos.js --execute
 *
 * Photos are free-licence Unsplash images (unsplash.com/license: free for commercial use, no
 * credit required), uploaded to Cloudinary like any owner's photo.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import Unit from '../src/shared/models/unit.model.js';
import '../src/shared/models/property.model.js';
import { LandParcel } from '../src/shared/models/land.model.js';
import { uploadListingPhotoToCloudinary } from '../src/shared/config/cloudinary.js';

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to add photos to the demo listings.');
  process.exit(0);
}

const unsplash = (id) => `https://images.unsplash.com/photo-${id}?w=1600&q=80&fm=jpg`;

// Homes, matched by city and home type.
const HOMES = [
  { city: 'Davao City', homeType: 'apartment', photos: ['1522708323590-d24dbb6b0267', '1554995207-c18c203602cb'] },
  { city: 'Davao City', homeType: 'room', photos: ['1502672260266-1c1ef2d93688'] },
  { city: 'Bacoor City', homeType: 'townhouse', photos: ['1564013799919-ab600027ffc6'] },
  { city: 'Cebu City', homeType: 'apartment', photos: ['1505691938895-1758d7feb511'] },
  { city: 'Quezon City', homeType: 'studio', photos: ['1493809842364-78817add7ffb'] },
  { city: 'Pasay City', homeType: 'condo', photos: ['1560448204-e02f11c3d0e2'] },
];

// Land, matched by the start of the listing headline.
const LAND = [
  { headline: 'Two hectares for greenhouses', photos: ['1500382017468-9049fed747ef'] },
  { headline: 'Three hectares of farmland', photos: ['1559884743-74a57598c6c7'] },
  { headline: '4,000 sqm commercial lot', photos: ['1519003722824-194d4455a60c'] },
  { headline: '3,000 sqm highway lot', photos: ['1473042904451-00171c69419d'] },
  { headline: '1,700 sqm commercial lot', photos: ['1541888946425-d81bb19240f5'] },
  { headline: '1,200 sqm corner lot', photos: ['1592982537447-7440770cbfc9'] },
  { headline: '9,000 sqm industrial yard', photos: ['1494412574643-ff11b0a5c1c3'] },
];

async function upload(ids, folder) {
  const stored = [];
  for (const id of ids) {
    const res = await fetch(unsplash(id), { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`photo ${id} could not be downloaded (${res.status})`);
    const result = await uploadListingPhotoToCloudinary(Buffer.from(await res.arrayBuffer()), folder);
    stored.push({ url: result.secure_url, publicId: result.public_id });
  }
  return stored;
}

await mongoose.connect(process.env.MONGO_URI);
try {
  let homes = 0;
  let land = 0;
  const units = await Unit.find({ 'listing.published': true }).populate('property', 'city');
  for (const plan of HOMES) {
    const unit = units.find((u) => u.property?.city === plan.city && u.listing?.homeType === plan.homeType && !u.listing.photos?.length);
    if (!unit) continue;
    unit.listing.photos = await upload(plan.photos, 'jptl_home_listings');
    await unit.save();
    homes += 1;
    console.log(`Home: ${plan.homeType} in ${plan.city}, ${plan.photos.length} photo(s)`);
  }
  for (const plan of LAND) {
    const parcel = await LandParcel.findOne({ 'listing.headline': { $regex: `^${plan.headline.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` }, 'listing.photos.0': { $exists: false } });
    if (!parcel) continue;
    parcel.listing.photos = await upload(plan.photos, 'jptl_land_listings');
    await parcel.save();
    land += 1;
    console.log(`Land: ${parcel.listing.headline}`);
  }
  console.log(`Added photos to ${homes} home(s) and ${land} land listing(s).`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
