import React from 'react';
import { LandLeaseNote } from './LandLeaseNote';
import { ScheduleTable } from './LandForms';
import { FREQUENCY, LEASE_STATE, day, duration, peso, sqm } from './landFormat';

export const LeaseBadge = ({ lease }) => {
  const [label, tone] = LEASE_STATE[lease.state];
  return <span className={`badge ${tone}`}>{label}</span>;
};

/** The agreed terms and rent schedule, as both the owner and the company see them. */
export const LeaseFacts = ({ lease }) => {
  const { depositReturn } = lease;
  const rows = [
    ['Term', `${day(lease.startDate)} – ${day(lease.endDate)} (${duration(lease.termMonths)})`],
    lease.terminatedOn && ['Ended early', [day(lease.terminatedOn), lease.terminationReason].filter(Boolean).join(': ')],
    lease.terminatedOn && lease.refundPercent != null && ['Unused rent', lease.refundPercent ? `${lease.refundPercent}% given back` : 'No refund'],
    ['Rent', lease.rentBasis === 'per_sqm' ? `${peso(lease.rentRate)} per sqm × ${sqm(lease.billedAreaSqm)}` : `${peso(lease.rentRate)} a month`],
    ['Increase', lease.escalationPercent ? `${lease.escalationPercent}% every ${duration(lease.escalationEveryMonths).replace(/^1 (year|month)$/, '$1')}` : 'None'],
    ['Billed', FREQUENCY[lease.billingFrequency]],
    ['Taxes', [lease.vatPercent > 0 && `${lease.vatPercent}% VAT added`, lease.withholdingPercent > 0 && `${lease.withholdingPercent}% withheld`].filter(Boolean).join(', ') || 'None'],
    lease.nextBill && ['Next bill', `${peso(lease.nextBill.amount)} on ${day(lease.nextBill.date)}`],
    ['Deposit', lease.depositAmount ? peso(lease.depositAmount) : 'None'],
    depositReturn && ['Deposit returned', `${peso(depositReturn.amount)} on ${day(depositReturn.returnedOn)}${depositReturn.note ? `. Kept the rest: ${depositReturn.note}` : ''}`],
    ['Renewal option', lease.renewalYears ? `${duration(lease.renewalYears * 12)}${lease.renewalNoticeBy ? `, notice by ${day(lease.renewalNoticeBy)}` : ''}` : 'None'],
    lease.permittedUse && ['Permitted use', lease.permittedUse],
    lease.notes && ['Notes', lease.notes],
  ].filter(Boolean);
  return (
    <>
      <LeaseBadge lease={lease} />
      <LandLeaseNote />
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => <div key={label}><dt className="text-ink-muted">{label}</dt><dd className="break-words font-medium text-ink-strong">{value}</dd></div>)}
      </dl>
      <section className="space-y-2">
        <h3 className="title-card">Rent schedule</h3>
        <p className="text-sm text-ink-muted">{peso(lease.totalRent)} over the full term, before taxes</p>
        <ScheduleTable schedule={lease.schedule} />
      </section>
    </>
  );
};
