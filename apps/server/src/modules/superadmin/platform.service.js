import mongoose from 'mongoose';
import { getCloudinaryClient } from '../../shared/config/cloudinary.js';
import AuditLog from '../../shared/models/auditLog.model.js';
import { BusinessTenant, LandInquiry, LandLease, LandParcel, LandSite } from '../../shared/models/land.model.js';
import Notification from '../../shared/models/notification.model.js';
import Property from '../../shared/models/property.model.js';
import SessionLog from '../../shared/models/sessionLog.model.js';
import Ticket from '../../shared/models/ticket.model.js';
import Unit from '../../shared/models/unit.model.js';
import User from '../../shared/models/user.model.js';
import { createNotification } from '../../shared/services/notification.service.js';
import { alertPhones } from '../../shared/services/phonePush.service.js';
import { LandError as RequestError, choice, requireId, text } from '../landlord/land/landInput.js';
import { todayAsDate } from '../landlord/land/landShared.js';

export const auditSystem = (actor, action, reason, ipAddress = '', entityKind = 'System', entityId = null) => AuditLog.create({
  actor, actorRole: 'superadmin', action, entityKind, entityId, reason: reason.slice(0, 250), ipAddress,
});

/** Ask for the password again before every record on the platform is read or written. */
export async function confirmPassword(userId, password) {
  const user = await User.findById(userId).select('+password');
  if (typeof password !== 'string' || !await user.comparePassword(password)) throw new RequestError('That password isn’t right.', 403);
}

export async function getOverview() {
  const today = todayAsDate();
  const currentLease = { startDate: { $lte: today }, occupiedUntil: { $gte: today } };
  const [roles, suspended, properties, units, occupied, openTickets, sites, parcels, listed, landLeases, companies, newInquiries, signedIn, database] = await Promise.all([
    User.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$role', count: { $sum: 1 } } }]),
    User.countDocuments({ status: 'suspended' }),
    Property.countDocuments({ status: { $ne: 'inactive' } }),
    Unit.countDocuments({ isActive: { $ne: false } }),
    Unit.countDocuments({ isActive: { $ne: false }, status: 'occupied' }),
    Ticket.countDocuments({ status: { $nin: ['resolved', 'closed', 'rejected', 'cancelled'] } }),
    LandSite.countDocuments({ status: 'active' }),
    LandParcel.countDocuments({ status: 'active' }),
    LandParcel.countDocuments({ status: 'active', 'listing.published': true }),
    LandLease.countDocuments(currentLease),
    BusinessTenant.countDocuments(),
    LandInquiry.countDocuments({ stage: 'new' }),
    SessionLog.countDocuments({ loginAt: { $gte: new Date(Date.now() - 7 * 86400000) } }),
    mongoose.connection.db.stats(),
  ]);
  return {
    users: Object.fromEntries(roles.map(({ _id, count }) => [_id, count])),
    suspended,
    homes: { properties, units, occupied, openTickets },
    land: { sites, parcels, listed, leases: landLeases, companies, newInquiries },
    signInsThisWeek: signedIn,
    databaseBytes: database.dataSize,
    services: {
      'File storage (Cloudinary)': Boolean(getCloudinaryClient()),
      'Email (SMTP)': Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
      'Online payments (PayMongo)': Boolean(process.env.PAYMONGO_SECRET_KEY),
    },
  };
}

const formatParcel = (parcel, lease) => ({
  id: String(parcel._id),
  label: parcel.label,
  areaSqm: parcel.areaSqm,
  site: parcel.site?.name || '',
  city: parcel.site?.city || '',
  owner: parcel.owner ? { name: `${parcel.owner.firstName} ${parcel.owner.lastName}`.trim(), email: parcel.owner.email } : null,
  company: lease?.business ? lease.business.tradeName || lease.business.legalName : null,
  published: Boolean(parcel.listing?.published),
  headline: parcel.listing?.headline || '',
  blockedReason: parcel.listing?.blockedReason || '',
});

export async function getLand() {
  const today = todayAsDate();
  const [parcels, leases] = await Promise.all([
    LandParcel.find({ status: 'active' }).populate('site', 'name city').populate('owner', 'firstName lastName email').sort({ createdAt: -1 }).lean(),
    LandLease.find({ startDate: { $lte: today }, occupiedUntil: { $gte: today } }).select('parcel business').populate('business', 'legalName tradeName').lean(),
  ]);
  const byParcel = new Map(leases.map((lease) => [String(lease.parcel), lease]));
  return parcels.map((parcel) => formatParcel(parcel, byParcel.get(String(parcel._id))));
}

/** Take a public listing down with a reason, or let the owner publish it again. */
export async function blockListing(actor, parcelId, body = {}, ip) {
  const blocked = body.blocked === true;
  const reason = text(body.reason, 'Reason', { required: blocked, max: 250 });
  const parcel = await LandParcel.findOneAndUpdate(
    { _id: requireId(parcelId, 'Parcel'), status: 'active' },
    { $set: { 'listing.blockedReason': blocked ? reason : '', ...(blocked && { 'listing.published': false }) } },
    { returnDocument: 'after' },
  ).lean();
  if (!parcel) throw new RequestError('Parcel not found.', 404);
  await auditSystem(actor, blocked ? 'LAND_LISTING_BLOCKED' : 'LAND_LISTING_ALLOWED', reason || parcel.label, ip, 'LandParcel', parcel._id);
  await createNotification({
    userId: parcel.owner,
    title: blocked ? 'Listing taken down' : 'Listing allowed again',
    body: blocked ? `JPTL took down the listing for ${parcel.label}. Reason: ${reason}` : `You can publish the listing for ${parcel.label} again.`,
  });
  return { id: String(parcel._id), published: parcel.listing.published, blockedReason: parcel.listing.blockedReason };
}

const formatHome = (unit) => ({
  id: String(unit._id),
  label: unit.label,
  site: unit.property.name,
  city: unit.property.city,
  monthlyRent: unit.monthlyRent,
  owner: unit.property.landlord ? { name: `${unit.property.landlord.firstName} ${unit.property.landlord.lastName}`.trim(), email: unit.property.landlord.email } : null,
  headline: unit.listing.headline,
  published: unit.listing.published,
  blockedReason: unit.listing.blockedReason || '',
});

/** Homes that are advertised now, or that were taken down. */
export async function getHomes() {
  const units = await Unit.find({ $or: [{ 'listing.published': true }, { 'listing.blockedReason': { $gt: '' } }] })
    .populate({ path: 'property', select: 'name city landlord', populate: { path: 'landlord', select: 'firstName lastName email' } })
    .sort({ 'listing.publishedAt': -1 }).lean();
  return units.filter((unit) => unit.property).map(formatHome);
}

export async function blockHome(actor, unitId, body = {}, ip) {
  const blocked = body.blocked === true;
  const reason = text(body.reason, 'Reason', { required: blocked, max: 250 });
  const unit = await Unit.findOneAndUpdate(
    { _id: requireId(unitId, 'Home') },
    { $set: { 'listing.blockedReason': blocked ? reason : '', ...(blocked && { 'listing.published': false }) } },
    { returnDocument: 'after' },
  ).populate('property', 'landlord').lean();
  if (!unit) throw new RequestError('Home not found.', 404);
  await auditSystem(actor, blocked ? 'HOME_LISTING_BLOCKED' : 'HOME_LISTING_ALLOWED', reason || unit.label, ip, 'Unit', unit._id);
  if (unit.property) {
    await createNotification({
      userId: unit.property.landlord,
      title: blocked ? 'Listing taken down' : 'Listing allowed again',
      body: blocked ? `JPTL took down the listing for ${unit.label}. Reason: ${reason}` : `You can publish the listing for ${unit.label} again.`,
    });
  }
  return { id: String(unit._id), published: unit.listing.published, blockedReason: unit.listing.blockedReason };
}

const AUDIENCES = ['all', 'landlord', 'staff', 'tenant', 'business'];

/** An in-app notice to every active user, or to one role. */
export async function sendNotice(actor, body = {}, ip) {
  const audience = choice(body.audience, 'audience', AUDIENCES);
  const title = text(body.title, 'Title', { required: true, max: 120 });
  const message = text(body.body, 'Message', { required: true, max: 1000 });
  const users = await User.find({ status: 'active', role: audience === 'all' ? { $ne: 'superadmin' } : audience }).select('_id').lean();
  if (!users.length) throw new RequestError('Nobody active has that role yet.', 409);
  await Notification.insertMany(users.map(({ _id }) => ({ user: _id, title, body: message, type: 'system' })));
  alertPhones(users.map(({ _id }) => _id), { title, body: message, type: 'system' });
  await auditSystem(actor, 'NOTICE_SENT', `${audience}: ${title}`, ip);
  return { sent: users.length };
}
