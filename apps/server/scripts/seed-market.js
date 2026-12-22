/**
 * Market demo data on top of an existing demo database (run seed:full or seed:demo first).
 * Adds feed posts and Quick Stays for landlord@jptl.dev, a hotel host and a Market-only
 * tenant, plus votes, bookmarks, an auto-reply, an inquiry thread and a pending booking.
 *
 * Refuses to run if any Market posts or stays exist.
 *   SEED_DEMO_CONFIRM=1 node scripts/seed-market.js --execute
 * New accounts use the password Password123!
 * Photos point at the client's bundled /images/property-*.jpg files.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import User from '../src/shared/models/user.model.js';
import MarketPost from '../src/shared/models/marketPost.model.js';
import MarketVote from '../src/shared/models/marketVote.model.js';
import MarketBookmark from '../src/shared/models/marketBookmark.model.js';
import MarketConversation from '../src/shared/models/marketConversation.model.js';
import MarketMessage from '../src/shared/models/marketMessage.model.js';
import MarketAutoReply from '../src/shared/models/marketAutoReply.model.js';
import QuickStay from '../src/shared/models/quickStay.model.js';
import StayBookingRequest from '../src/shared/models/stayBookingRequest.model.js';

const PASSWORD = 'Password123!';
const photo = (n) => ({ url: `/images/property-${n}.jpg`, publicId: '', width: 1376, height: 768 });
const daysAgo = (n) => new Date(Date.now() - n * 86400000);
const calendarDay = (offset) => {
  const date = new Date(Date.now() + offset * 86400000);
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00.000Z`);
};

if (!process.argv.includes('--execute') || process.env.SEED_DEMO_CONFIRM !== '1') {
  console.log('Dry run. Set SEED_DEMO_CONFIRM=1 and pass --execute to write Market demo data.');
  process.exit(0);
}

await mongoose.connect(process.env.MONGO_URI);
try {
  if (await MarketPost.exists({}) || await QuickStay.exists({})) throw new Error('Market data already exists. Nothing was changed.');
  const landlord = await User.findOne({ email: 'landlord@jptl.dev', role: 'landlord' });
  if (!landlord) throw new Error('landlord@jptl.dev not found. Run npm run seed:full (or seed:demo) first.');

  const hotelHost = await User.findOne({ email: 'hotel@jptl.dev' }) || await User.create({
    firstName: 'Marisol', lastName: 'Cruz', email: 'hotel@jptl.dev', phone: '09171230099', password: PASSWORD,
    role: 'landlord', company: 'Harbor View Hotel Manila', onboardingCompleted: true, status: 'active', identity: { status: 'approved', verifiedAt: new Date() }, timezone: 'Asia/Manila',
  });
  const guest = await User.findOne({ email: 'guest@jptl.dev' }) || await User.create({
    firstName: 'Lia', lastName: 'Santos', email: 'guest@jptl.dev', phone: '09171230088', password: PASSWORD,
    role: 'tenant', landlord: null, status: 'active', timezone: 'Asia/Manila',
  });
  const residents = await User.find({ role: 'tenant', status: 'active', _id: { $ne: guest._id } }).sort({ createdAt: 1 }).limit(4).lean();

  const posts = await MarketPost.insertMany([
    {
      authorId: landlord._id, title: 'Corner 1BR at Alta Vista Tower, ready for January move-in',
      body: 'Bright corner unit on the 22nd floor with a city view. Fully furnished, new split-type aircon, and one parking slot. Walk to Greenbelt and Paseo de Roxas.',
      media: [photo(1), photo(2)], location: 'Legaspi Village, Makati', listingType: 'renting', size: '45 sqm',
      contactPerson: 'Rafael Dizon, 0917-123-0001', createdAt: daysAgo(1), updatedAt: daysAgo(1),
    },
    {
      authorId: landlord._id, title: 'Studio at Lumina Heights near Katipunan for lease (12 months)',
      body: 'Ideal for Ateneo and UP students or young professionals. Water included; electricity sub-metered.',
      media: [photo(3)], location: 'Loyola Heights, QC', listingType: 'leasing', size: '24 sqm', createdAt: daysAgo(3), updatedAt: daysAgo(3),
    },
    {
      authorId: landlord._id, title: 'Bayview Suites 2BR for sale, clean title',
      body: 'Sea-view 2BR with balcony. Turnover with appliances. Message me for the price breakdown and viewing schedule.',
      media: [photo(2), photo(3), photo(1)], location: 'Roxas Boulevard, Pasay', listingType: 'selling', size: '68 sqm',
      contactPerson: 'Dizon Realty office, (02) 8123-4567', createdAt: daysAgo(6), updatedAt: daysAgo(6),
    },
    {
      authorId: hotelHost._id, title: 'December weekday promo: 15% off Deluxe Rooms',
      body: 'Book Sunday to Thursday stays until December 30 and get 15% off our Deluxe King rooms. See our Quick Stays listings for dates.',
      media: [photo(1)], location: 'Ermita, Manila', createdAt: daysAgo(2), updatedAt: daysAgo(2),
    },
    {
      authorId: landlord._id, title: 'Parking slot for rent at Narra Residences',
      body: 'Covered slot on B2, near the elevator. ₱3,500 a month, residents only.',
      media: [], location: 'Cebu IT Park, Cebu City', listingType: 'renting', size: '12.5 sqm slot', createdAt: daysAgo(9), updatedAt: daysAgo(9),
    },
  ]);

  const stays = await QuickStay.insertMany([
    {
      hostId: landlord._id, title: 'Alta Vista Tower studio with city view', stayType: 'condo', location: 'Makati City',
      description: 'A compact studio for business trips: queen bed, work desk, fast Wi-Fi and a kitchenette. Five minutes on foot to Ayala Avenue.',
      pricePerNight: 2800, maxGuests: 2, bedrooms: 0, amenities: ['Wi-Fi', 'Aircon', 'Kitchen', 'Workspace', 'Pool'],
      checkInTime: '14:00', checkOutTime: '12:00', houseRules: 'No smoking. No parties. Quiet hours 10 PM to 7 AM.',
      media: [photo(1), photo(3)], createdAt: daysAgo(4), updatedAt: daysAgo(4),
    },
    {
      hostId: landlord._id, title: 'Bayview Suites 1BR near the bay', stayType: 'condo', location: 'Pasay City',
      description: 'One-bedroom unit near the Mall of Asia and the airport. Sunset view from the living room.',
      pricePerNight: 3500, maxGuests: 4, bedrooms: 1, amenities: ['Wi-Fi', 'Aircon', 'Pool', 'Parking', 'Kitchen', 'TV'],
      checkInTime: '15:00', checkOutTime: '11:00', houseRules: 'Register all guests with the lobby. Pets are welcome with a deposit.',
      media: [photo(2), photo(1), photo(3)], createdAt: daysAgo(5), updatedAt: daysAgo(5),
    },
    {
      hostId: landlord._id, title: 'Narra Residences 2BR for families', stayType: 'condo', location: 'Cebu City',
      description: 'Two bedrooms, a full kitchen and a washer. Inside Cebu IT Park, walking distance to restaurants.',
      pricePerNight: 4200, maxGuests: 6, bedrooms: 2, amenities: ['Wi-Fi', 'Aircon', 'Kitchen', 'Washer', 'Parking', 'Pet-friendly'],
      checkInTime: '14:00', checkOutTime: '12:00', media: [photo(3), photo(2)], createdAt: daysAgo(7), updatedAt: daysAgo(7),
    },
    {
      hostId: hotelHost._id, title: 'Harbor View Hotel: Deluxe King', stayType: 'hotel', location: 'Ermita, Manila',
      description: 'Deluxe room with a king bed and harbor view. Breakfast for two, pool and gym access.',
      pricePerNight: 5600, maxGuests: 2, bedrooms: null, amenities: ['Wi-Fi', 'Aircon', 'Pool', 'Gym', 'TV', 'Parking'],
      checkInTime: '15:00', checkOutTime: '12:00', houseRules: 'Valid ID required at check-in. No smoking in rooms.',
      media: [photo(1), photo(2)], createdAt: daysAgo(2), updatedAt: daysAgo(2),
    },
    {
      hostId: hotelHost._id, title: 'Harbor View Hotel: Family Suite', stayType: 'hotel', location: 'Ermita, Manila',
      description: 'Two queen beds and a sofa bed, ideal for families. Breakfast for four.',
      pricePerNight: 8900, maxGuests: 5, bedrooms: 1, amenities: ['Wi-Fi', 'Aircon', 'Pool', 'Gym', 'TV'],
      checkInTime: '15:00', checkOutTime: '12:00', media: [photo(2), photo(3)], createdAt: daysAgo(1), updatedAt: daysAgo(1),
    },
  ]);

  // Votes from existing residents and the Market guest, kept in step with each post's counters.
  const voters = [guest, ...residents];
  const plan = [[0, [1, 1, 1, -1]], [1, [1, 1]], [2, [1, -1, 1]], [3, [1]], [4, [-1]]];
  for (const [postIndex, values] of plan) {
    const votes = values.slice(0, voters.length).map((value, i) => ({ postId: posts[postIndex]._id, userId: voters[i]._id, value }));
    if (!votes.length) continue;
    await MarketVote.insertMany(votes);
    const up = votes.filter((v) => v.value === 1).length;
    const down = votes.length - up;
    await MarketPost.updateOne({ _id: posts[postIndex]._id }, { $set: { upvoteCount: up, downvoteCount: down, score: up - down } });
  }

  await MarketBookmark.insertMany([
    { userId: guest._id, targetType: 'post', targetId: posts[0]._id, createdAt: daysAgo(1) },
    { userId: guest._id, targetType: 'stay', targetId: stays[1]._id, createdAt: daysAgo(0) },
    ...(residents[0] ? [{ userId: residents[0]._id, targetType: 'post', targetId: posts[2]._id, createdAt: daysAgo(2) }] : []),
  ]);

  const autoReplyText = "Thanks for reaching out! I'll review your inquiry and get back to you shortly.";
  await MarketAutoReply.create({ hostId: landlord._id, enabled: true, message: autoReplyText });

  // Lia asked about the Bayview 1BR; the auto-reply answered and Rafael hasn't opened it yet.
  const conversation = await MarketConversation.create({
    threadKey: `stay:${stays[1]._id}:${guest._id}`, contextType: 'stay', stayId: stays[1]._id, contextTitle: stays[1].title,
    inquirerId: guest._id, ownerId: landlord._id, autoReplySent: true,
  });
  await MarketMessage.create({ conversationId: conversation._id, senderId: guest._id, text: 'Hi! Is the unit free on the dates I requested? We are two adults and a toddler.' });
  const autoReply = await MarketMessage.create({ conversationId: conversation._id, senderId: landlord._id, text: autoReplyText, isAutomated: true });
  await MarketConversation.updateOne({ _id: conversation._id }, {
    $set: { lastMessageAt: autoReply.createdAt, lastMessagePreview: autoReplyText.slice(0, 140), ownerUnreadCount: 1, inquirerUnreadCount: 0 },
  });

  await StayBookingRequest.create({
    stayId: stays[1]._id, tenantId: guest._id, hostId: landlord._id,
    checkIn: calendarDay(14), checkOut: calendarDay(17), nights: 3, guests: 3,
    pricePerNight: stays[1].pricePerNight, totalPrice: stays[1].pricePerNight * 3,
    note: 'Arriving on an evening flight, around 9 PM.',
  });

  console.log(`Market demo data added: ${posts.length} posts, ${stays.length} stays, 1 inquiry thread, 1 pending booking.`);
  console.log('Accounts: landlord@jptl.dev (host), hotel@jptl.dev (hotel host), guest@jptl.dev (Market tenant). Password for new accounts: Password123!');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
