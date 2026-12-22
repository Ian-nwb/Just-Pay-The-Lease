/** Today in the Philippines, as YYYY-MM-DD. */
export const manilaToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const monthOf = (value) => new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' }).slice(0, 7);

/**
 * Rent the landlord expects this month: every rent bill due this month, plus the monthly rent of
 * occupied units that have no bill for it yet. Utility bills are left out, since those are pass-through costs.
 */
export function rentThisMonth(units = [], payments = []) {
  const month = manilaToday().slice(0, 7);
  const bills = payments.filter((p) => p.chargeType !== 'utility' && !['draft', 'failed'].includes(p.status) && p.dueDate && monthOf(p.dueDate) === month);
  const billed = new Set(bills.map((p) => String(p.unit?.id || p.unit?._id || '')));
  const unbilled = units.filter((u) => u.status === 'occupied' && !billed.has(String(u.id || u._id))).reduce((sum, u) => sum + (Number(u.monthlyRent) || 0), 0);
  const unpaid = bills.reduce((sum, p) => sum + p.outstandingBalance, 0) + unbilled;
  const target = bills.reduce((sum, p) => sum + p.amount, 0) + unbilled;
  return { target, unpaid, collected: Math.max(0, target - unpaid) };
}
