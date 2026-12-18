import Lease from '../models/lease.model.js';
import TenantProfile from '../models/tenantProfile.model.js';
import { addCalendarDays, calendarDateAsUTCDate, propertyToday } from '../utils/propertyDatePolicy.js';

/** A calendar date relative to today, so tests don't start failing as time passes. */
export const daysFromToday = (days) => calendarDateAsUTCDate(addCalendarDays(propertyToday(), days));

/**
 * Give a test resident the current lease that tenant actions (tickets, documents,
 * payments, renewals) require. It ends in 30 days, inside the default renewal window.
 */
export async function createActiveTenancy({ tenant, landlord, property, unit }) {
  const terms = { leaseStart: daysFromToday(-335), leaseEnd: daysFromToday(30), monthlyRent: unit.monthlyRent };
  await TenantProfile.create({ user: tenant._id, property: property._id, unit: unit._id, status: 'active', ...terms });
  return Lease.create({ tenant: tenant._id, landlord: landlord._id, property: property._id, unit: unit._id, status: 'active', ...terms });
}
