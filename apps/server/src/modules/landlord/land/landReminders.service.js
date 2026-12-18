import User from '../../../shared/models/user.model.js';
import { BusinessAccess, LandLease } from '../../../shared/models/land.model.js';
import { calendarDaysBetween, propertyToday } from '../../../shared/utils/propertyDatePolicy.js';
import { getPortfolio } from './land.service.js';

const peso = (value) => `₱${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const PERMIT_NAMES = {
  business_permit: 'Business permit', fire_safety: 'Fire safety certificate', locational_clearance: 'Locational clearance', building_permit: 'Building permit',
  occupancy_permit: 'Occupancy permit', ecc: 'Environmental certificate (ECC)', insurance: 'Insurance',
};
const KEY_DATES = {
  rent_increase: { days: [30, 7], title: 'Land rent increases', body: (e) => `Rent goes up to ${peso(e.amount)} a month, before taxes` },
  renewal_notice: { days: [30, 7], title: 'Renewal notice is due', body: () => 'Last day for the company to ask for its renewal' },
  lease_end: { days: [180, 60, 30, 7], title: 'Land lease ends', body: () => 'The lease ends' },
  permit_expiry: { days: [60, 30, 7, 0], title: 'Permit expires', body: (e) => `${e.name || PERMIT_NAMES[e.permitType]} expires` },
};
const when = (days) => (days === 0 ? 'today' : `in ${days} days`);

/**
 * Create due bills for every land owner and list the reminders for today. The scheduler
 * sends each one once, by dedupeKey.
 */
export async function collectLandReminders(now = new Date()) {
  const today = propertyToday(now);
  const owners = await User.find({ _id: { $in: await LandLease.distinct('owner') }, role: 'landlord', status: { $ne: 'suspended' } }).select('preferences').lean();
  const reminders = [];
  for (const { _id: owner, preferences } of owners) {
    const { leases, bills, keyDates } = await getPortfolio(owner, today);
    const place = (leaseId) => {
      const lease = leases.find((l) => l.id === leaseId);
      return `${lease.businessName}, ${lease.parcelLabel} at ${lease.siteName}`;
    };
    const access = await BusinessAccess.find({ owner }).select('user business').lean();
    const addForCompany = (leaseId, reminder) => {
      const businessId = leases.find((l) => l.id === leaseId).businessId;
      for (const { user } of access.filter((a) => String(a.business) === businessId)) {
        reminders.push({ ...reminder, userId: user, url: '/company', dedupeKey: `${reminder.dedupeKey}:${user}` });
      }
    };
    const add = (reminder) => reminders.push({ userId: owner, url: '/dashboard-land', ...reminder });

    for (const bill of bills) {
      const refs = { type: 'payment', refModel: 'LandBill', refId: bill.id };
      if (bill.status === 'open' && bill.dueDate >= today) {
        add({ ...refs, dedupeKey: `land-bill:${bill.id}`, title: 'Land bill ready to send', body: `${peso(bill.amountDue)} from ${place(bill.leaseId)} is due on ${bill.dueDate}.` });
        addForCompany(bill.leaseId, { ...refs, dedupeKey: `land-bill:${bill.id}`, title: 'New land rent bill', body: `${peso(bill.balance)} for ${place(bill.leaseId)} is due on ${bill.dueDate}.` });
      }
      const daysLate = calendarDaysBetween(bill.dueDate, today);
      if (bill.status === 'overdue' && (daysLate - 1) % 7 === 0) {
        addForCompany(bill.leaseId, { ...refs, dedupeKey: `land-overdue:${bill.id}:${daysLate}`, title: 'Land rent is overdue', body: `${peso(bill.balance)} for ${place(bill.leaseId)} was due on ${bill.dueDate}.` });
      }
      if (bill.status === 'overdue' && (daysLate - 1) % 7 === 0 && preferences?.alerts?.overduePayment !== false) {
        add({ ...refs, dedupeKey: `land-overdue:${bill.id}:${daysLate}`, title: 'Land rent is overdue', body: `${peso(bill.balance)} from ${place(bill.leaseId)} was due on ${bill.dueDate}.` });
      }
    }
    for (const entry of keyDates) {
      const rule = KEY_DATES[entry.type];
      const days = calendarDaysBetween(today, entry.date);
      if (!rule?.days.includes(days) || (entry.type === 'lease_end' && preferences?.alerts?.leaseExpiration === false)) continue;
      add({
        type: entry.type === 'permit_expiry' ? 'compliance' : 'lease',
        refModel: 'LandLease',
        refId: entry.leaseId,
        dedupeKey: `land-${entry.type}:${entry.permitId || entry.leaseId}:${entry.date}:${days}`,
        title: `${rule.title} ${when(days)}`,
        body: `${rule.body(entry)} on ${entry.date}: ${place(entry.leaseId)}.`,
      });
    }
  }
  return reminders;
}
