import React, { useMemo, useState } from 'react';
import { ArrowRight, Banknote, CheckCircle2 } from 'lucide-react';

const UNPAID = ['pending', 'partially_paid', 'overdue'];
const peso = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;
const shortDate = (value) => (value ? new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' }) : '');
const dayMs = 86400000;

/**
 * Who has paid and who hasn't, this month, on the dashboard. Built from the rent roll the
 * dashboard already loads: every bill due by the end of this month (older unpaid bills included).
 */
export const RentStatusPanel = ({ payments = [], onOpenPayments }) => {
  const [view, setView] = useState('unpaid');
  // Fixed for this visit, so the month doesn't shift between renders.
  const [now] = useState(() => new Date());
  const monthLabel = now.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });

  const { unpaid, paid, stillDue } = useMemo(() => {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const byTenant = new Map();
    for (const p of payments) {
      if (!p || ['draft', 'failed'].includes(p.status)) continue;
      const due = p.dueDate ? new Date(p.dueDate) : null;
      const open = UNPAID.includes(p.status);
      const counts = open ? (!due || due < monthEnd) : (due && due >= monthStart && due < monthEnd);
      if (!counts) continue;
      const key = String(p.tenant?.id || p.tenantName || p.id);
      const row = byTenant.get(key) || {
        key, name: p.tenant?.name || p.tenantName || 'Tenant', place: [p.propertyName, p.unitLabel].filter(Boolean).join(' · '),
        owed: 0, paidTotal: 0, earliestDue: null, overdue: false, inReview: false, lastPaidAt: null, open: 0,
      };
      if (open) {
        row.open += 1;
        row.owed += Number(p.outstandingBalance ?? p.amount ?? 0);
        if (p.isOverdue || p.status === 'overdue') row.overdue = true;
        if (p.reviewStatus === 'pending_review') row.inReview = true;
        if (due && (!row.earliestDue || due < row.earliestDue)) row.earliestDue = due;
      } else {
        row.paidTotal += Number(p.paidAmount || p.amount || 0);
        const paidAt = p.paidAt ? new Date(p.paidAt) : null;
        if (paidAt && (!row.lastPaidAt || paidAt > row.lastPaidAt)) row.lastPaidAt = paidAt;
      }
      byTenant.set(key, row);
    }
    const rows = [...byTenant.values()];
    const unpaidRows = rows.filter((r) => r.open > 0)
      .sort((a, b) => (b.overdue - a.overdue) || ((a.earliestDue || 0) - (b.earliestDue || 0)));
    const paidRows = rows.filter((r) => r.open === 0).sort((a, b) => (b.lastPaidAt || 0) - (a.lastPaidAt || 0));
    return { unpaid: unpaidRows, paid: paidRows, stillDue: unpaidRows.reduce((sum, r) => sum + r.owed, 0) };
  }, [payments, now]);

  const total = unpaid.length + paid.length;
  const shown = view === 'unpaid' ? unpaid : paid;

  const statusOf = (row) => {
    if (row.open === 0) return <span className="badge badge-success">Paid{row.lastPaidAt ? ` ${shortDate(row.lastPaidAt)}` : ''}</span>;
    if (row.inReview) return <span className="badge badge-info">Receipt to review</span>;
    if (row.overdue) {
      const days = row.earliestDue ? Math.max(1, Math.floor((now - row.earliestDue) / dayMs)) : null;
      return <span className="badge badge-danger">Overdue{days ? ` ${days} ${days === 1 ? 'day' : 'days'}` : ''}</span>;
    }
    return <span className="badge badge-warning">Due {shortDate(row.earliestDue)}</span>;
  };

  return (
    <section className="card overflow-hidden" aria-labelledby="rent-status-title">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h2 id="rent-status-title" className="title-card flex items-center gap-2"><Banknote className="h-4 w-4 text-brand" aria-hidden="true" /> Rent this month</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            {total === 0 ? `No bills due in ${monthLabel}.` : `${monthLabel} · ${paid.length} of ${total} ${total === 1 ? 'tenant' : 'tenants'} paid${stillDue > 0 ? ` · ${peso(stillDue)} still due` : ''}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="segmented" role="group" aria-label="Show">
            <button type="button" aria-pressed={view === 'unpaid'} onClick={() => setView('unpaid')} className={`tab ${view === 'unpaid' ? 'is-active' : ''}`}>Not paid ({unpaid.length})</button>
            <button type="button" aria-pressed={view === 'paid'} onClick={() => setView('paid')} className={`tab ${view === 'paid' ? 'is-active' : ''}`}>Paid ({paid.length})</button>
          </div>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 px-5 py-8 text-center text-sm text-ink-muted">
          {view === 'unpaid' && total > 0 && <CheckCircle2 className="h-5 w-5 text-success-ink" aria-hidden="true" />}
          {view === 'unpaid' ? (total > 0 ? 'Everyone has paid this month.' : 'Bills you send tenants show up here.') : 'Nobody has paid yet this month.'}
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {shown.slice(0, 8).map((row) => (
            <li key={row.key}>
              <button type="button" onClick={onOpenPayments} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-left hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-ink-strong">{row.name}</span>
                  <span className="block truncate text-xs text-ink-muted">{row.place}</span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-sm font-semibold tabular-nums text-ink-strong">{peso(row.open ? row.owed : row.paidTotal)}</span>
                  {statusOf(row)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-line px-5 py-3 text-right">
        <button type="button" onClick={onOpenPayments} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
          {shown.length > 8 ? `See all ${shown.length} in Rent Roll` : 'Open Rent Roll'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
