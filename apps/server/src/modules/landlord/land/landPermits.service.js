import { LandLease, LandPermit, PERMIT_TYPES } from '../../../shared/models/land.model.js';
import { addCalendarDays, calendarDateAsUTCDate, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import { LandError, choice, date, text } from './landInput.js';
import { asDate, audit, findOwned } from './landShared.js';

const EXPIRING_DAYS = 60;

function permitStatus({ issuedOn, expiresOn }, today) {
  if (!issuedOn) return 'needed';
  if (!expiresOn) return 'valid';
  if (expiresOn < today) return 'expired';
  return expiresOn <= addCalendarDays(today, EXPIRING_DAYS) ? 'expiring' : 'valid';
}

export function formatPermit(permit, today = propertyToday()) {
  const dates = { issuedOn: asDate(permit.issuedOn), expiresOn: asDate(permit.expiresOn) };
  return { id: String(permit._id), leaseId: String(permit.lease), type: permit.type, name: permit.name, reference: permit.reference, notes: permit.notes, ...dates, status: permitStatus(dates, today) };
}

export const listPermits = async (owner, today) =>
  (await LandPermit.find({ owner }).sort({ expiresOn: 1, _id: 1 }).lean()).map((permit) => formatPermit(permit, today));

function readPermit(body = {}) {
  const type = choice(body.type, 'permit type', PERMIT_TYPES);
  const issuedOn = body.issuedOn ? date(body.issuedOn, 'issue date') : null;
  const expiresOn = body.expiresOn ? date(body.expiresOn, 'expiry date') : null;
  if (expiresOn && !issuedOn) throw new LandError('Enter the issue date too.');
  if (expiresOn && expiresOn < issuedOn) throw new LandError('The expiry date can’t be before the issue date.');
  return {
    type,
    name: type === 'other' ? text(body.name, 'Permit name', { required: true, max: 120 }) : '',
    reference: text(body.reference, 'Permit number', { max: 120 }),
    issuedOn: calendarDateAsUTCDate(issuedOn),
    expiresOn: calendarDateAsUTCDate(expiresOn),
    notes: text(body.notes, 'Notes', { max: 1000 }),
  };
}

export async function createPermit(owner, leaseId, body) {
  const lease = await findOwned(LandLease, owner, leaseId, 'Lease');
  const permit = await LandPermit.create({ owner, lease: lease._id, ...readPermit(body) });
  await audit(owner, 'LAND_PERMIT_CREATED', 'LandPermit', permit._id, permit.name || permit.type);
  return formatPermit(permit);
}

export async function updatePermit(owner, id, body) {
  const permit = await findOwned(LandPermit, owner, id, 'Permit');
  permit.set(readPermit(body));
  await permit.save();
  await audit(owner, 'LAND_PERMIT_UPDATED', 'LandPermit', permit._id, permit.name || permit.type);
  return formatPermit(permit);
}

export async function removePermit(owner, id) {
  const permit = await findOwned(LandPermit, owner, id, 'Permit');
  await permit.deleteOne();
  await audit(owner, 'LAND_PERMIT_REMOVED', 'LandPermit', permit._id, permit.name || permit.type);
}
