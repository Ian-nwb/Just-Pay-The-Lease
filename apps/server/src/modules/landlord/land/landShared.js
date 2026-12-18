import AuditLog from '../../../shared/models/auditLog.model.js';
import { calendarDateAsUTCDate, parseCalendarDate, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import { LandError, requireId } from './landInput.js';

export const asDate = (value) => parseCalendarDate(value);
export const todayAsDate = () => calendarDateAsUTCDate(propertyToday());

export const audit = (owner, action, entityKind, entityId, reason = '') =>
  AuditLog.create({ actor: owner, actorRole: 'landlord', action, entityKind, entityId, reason: reason.slice(0, 250) });

export async function findOwned(Model, owner, id, label, filter = {}) {
  const doc = await Model.findOne({ _id: requireId(id, label), owner, ...filter });
  if (!doc) throw new LandError(`${label} not found.`, 404);
  return doc;
}

/** A stored lease's terms with plain YYYY-MM-DD dates, ready for landRent.js. */
export const leaseTerms = (lease) => ({
  rentBasis: lease.rentBasis,
  rentRate: lease.rentRate,
  billedAreaSqm: lease.billedAreaSqm,
  billingFrequency: lease.billingFrequency,
  billingFrom: asDate(lease.billingFrom),
  vatPercent: lease.vatPercent,
  withholdingPercent: lease.withholdingPercent,
  escalationPercent: lease.escalationPercent,
  escalationEveryMonths: lease.escalationEveryMonths,
  rentFreeMonths: lease.rentFreeMonths,
  termMonths: lease.termMonths,
  renewalYears: lease.renewalYears,
  renewalNoticeDays: lease.renewalNoticeDays,
  startDate: asDate(lease.startDate),
  endDate: asDate(lease.endDate),
  occupiedUntil: asDate(lease.occupiedUntil),
  terminatedOn: asDate(lease.terminatedOn),
});
