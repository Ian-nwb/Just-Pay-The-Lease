import { CompanyLease } from '../../shared/models/land.model.js';
import { LandError, date, number, requireId, text } from '../landlord/land/landInput.js';
import { asDate } from '../landlord/land/landShared.js';

/*
 * Leases a company records itself, for land it leases from someone who isn't on JPTL.
 * They belong to the login that added them. No landowner sees them, and they never create bills.
 */
const MAX_LEASES = 200;

const format = (lease, today) => {
  const startDate = asDate(lease.startDate);
  const endDate = asDate(lease.endDate);
  return {
    id: String(lease._id),
    location: lease.location, landowner: lease.landowner, landownerContact: lease.landownerContact,
    areaSqm: lease.areaSqm, monthlyRent: lease.monthlyRent, notes: lease.notes, startDate, endDate,
    status: today < startDate ? 'upcoming' : today > endDate ? 'ended' : 'active',
  };
};

function readLease(body = {}) {
  const startDate = date(body.startDate, 'start date');
  const endDate = date(body.endDate, 'end date');
  if (endDate <= startDate) throw new LandError('The end date must be after the start date.');
  return {
    location: text(body.location, 'Location', { required: true, max: 300 }),
    landowner: text(body.landowner, 'Landowner', { required: true, max: 200 }),
    landownerContact: text(body.landownerContact, 'Landowner contact', { max: 200 }),
    areaSqm: number(body.areaSqm, 'Area', { min: 0.01, max: 1e8, fallback: null }),
    monthlyRent: number(body.monthlyRent, 'Monthly rent', { max: 1e9, fallback: null }),
    notes: text(body.notes, 'Notes', { max: 2000 }),
    startDate, endDate,
  };
}

export const listOwnLeases = async (user, today) => (await CompanyLease.find({ user }).sort({ endDate: 1 }).lean()).map((lease) => format(lease, today));

export async function addOwnLease(user, body, today) {
  const data = readLease(body);
  if (await CompanyLease.countDocuments({ user }) >= MAX_LEASES) throw new LandError(`You can record up to ${MAX_LEASES} leases.`, 409);
  return format((await CompanyLease.create({ user, ...data })).toObject(), today);
}

export async function updateOwnLease(user, id, body, today) {
  const lease = await CompanyLease.findOneAndUpdate({ _id: requireId(id, 'Lease'), user }, { $set: readLease(body) }, { returnDocument: 'after' }).lean();
  if (!lease) throw new LandError('Lease not found.', 404);
  return format(lease, today);
}

export async function removeOwnLease(user, id) {
  const { deletedCount } = await CompanyLease.deleteOne({ _id: requireId(id, 'Lease'), user });
  if (!deletedCount) throw new LandError('Lease not found.', 404);
}
