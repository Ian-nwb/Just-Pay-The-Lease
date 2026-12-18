import { billAmounts, billingPeriods, buildSchedule, describeLease, earlyEndCredit, leaseEndDate, nextBill } from './landRent.js';

const terms = (over = {}) => {
  const base = { startDate: '2026-01-01', termMonths: 36, rentBasis: 'fixed', rentRate: 100000, billedAreaSqm: 500, billingFrequency: 'monthly', escalationPercent: 5, escalationEveryMonths: 12, rentFreeMonths: 0, renewalYears: 0, renewalNoticeDays: 180, terminatedOn: null, ...over };
  const endDate = leaseEndDate(base.startDate, base.termMonths);
  return { endDate, occupiedUntil: endDate, ...base };
};

describe('land rent schedule', () => {
  it('compounds the increase on each anniversary', () => {
    expect(buildSchedule(terms())).toEqual([
      { from: '2026-01-01', to: '2026-12-31', months: 12, monthlyRent: 100000, total: 1200000 },
      { from: '2027-01-01', to: '2027-12-31', months: 12, monthlyRent: 105000, total: 1260000 },
      { from: '2028-01-01', to: '2028-12-31', months: 12, monthlyRent: 110250, total: 1323000 },
    ]);
  });

  it('charges nothing in rent-free months, which still count toward the first increase', () => {
    expect(buildSchedule(terms({ termMonths: 18, rentFreeMonths: 6 })).map((s) => [s.from, s.months, s.monthlyRent]))
      .toEqual([['2026-01-01', 6, 0], ['2026-07-01', 6, 100000], ['2027-01-01', 6, 105000]]);
  });

  it('works out rent per sqm to the centavo', () => {
    expect(buildSchedule(terms({ termMonths: 1, rentBasis: 'per_sqm', rentRate: 85.35, billedAreaSqm: 333.33 }))[0].monthlyRent).toBe(28449.72);
  });

  it('keeps month-end start dates in order', () => {
    expect(leaseEndDate('2027-01-31', 1)).toBe('2027-02-27');
    expect(leaseEndDate('2027-01-31', 12)).toBe('2028-01-30');
  });

  it('adds up a billing period that spans rent-free months, an increase or the end of the term', () => {
    expect(nextBill(terms({ billingFrequency: 'quarterly', rentFreeMonths: 4 }), '2026-01-01')).toEqual({ date: '2026-04-01', amount: 200000 });
    expect(nextBill(terms({ billingFrequency: 'yearly', escalationEveryMonths: 6 }), '2026-01-01')).toEqual({ date: '2026-01-01', amount: 1230000 });
    expect(nextBill(terms({ termMonths: 14, billingFrequency: 'yearly', escalationPercent: 0 }), '2026-06-01')).toEqual({ date: '2027-01-01', amount: 200000 });
  });

  it('does not bill or raise rent after an early end', () => {
    const lease = describeLease(terms({ terminatedOn: '2026-11-30', occupiedUntil: '2026-11-30', renewalYears: 5 }), '2026-11-15');
    expect(lease).toMatchObject({ state: 'active', nextBill: null, nextIncrease: null, renewalNoticeBy: null, daysRemaining: 15 });
    expect(describeLease(terms({ terminatedOn: '2026-11-30', occupiedUntil: '2026-11-30' }), '2026-12-01')).toMatchObject({ state: 'terminated', currentMonthlyRent: 0 });
  });

  it('adds VAT to the rent and takes withholding off the rent before VAT', () => {
    expect(billAmounts({ vatPercent: 12, withholdingPercent: 5 }, 28449.72)).toMatchObject({ vat: 3413.97, withholding: 1422.49, amountDue: 30441.2 });
  });

  it('splits the term into periods with a shorter last one', () => {
    expect(billingPeriods(terms({ termMonths: 14, billingFrequency: 'yearly', escalationPercent: 0 }))).toEqual([
      { start: '2026-01-01', end: '2026-12-31', rent: 1200000 }, { start: '2027-01-01', end: '2027-02-28', rent: 200000 },
    ]);
  });

  it('credits only the unused share the owner agreed to when a lease ends early', () => {
    const bill = { start: '2026-06-01', end: '2026-06-30', ...billAmounts({ vatPercent: 12, withholdingPercent: 5 }, 30000) }; // due 32,100
    expect(earlyEndCredit(bill, '2026-06-30', 100, 32100)).toBe(0);
    expect(earlyEndCredit(bill, '2026-06-20', 100, 0)).toBe(10700); // 10 of 30 days
    expect(earlyEndCredit(bill, '2026-06-20', 50, 32100)).toBe(5350);
    expect(earlyEndCredit(bill, '2026-06-20', 0, 32100)).toBe(0);
    expect(earlyEndCredit(bill, '2026-05-31', 100, 32100)).toBe(32100); // never started: all of it
    expect(earlyEndCredit(bill, '2026-05-31', 0, 5000)).toBe(27100); // keeps the 5,000, asks for no more
  });

  it('describes a running lease', () => {
    expect(describeLease(terms({ renewalYears: 5 }), '2026-12-18')).toMatchObject({
      state: 'active', currentMonthlyRent: 100000, totalRent: 3783000,
      nextBill: { date: '2027-01-01', amount: 105000 },
      nextIncrease: { date: '2027-01-01', monthlyRent: 105000 },
      renewalNoticeBy: '2028-07-04',
    });
  });
});
