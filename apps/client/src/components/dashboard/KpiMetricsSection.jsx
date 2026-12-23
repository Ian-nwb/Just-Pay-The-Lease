import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, ChevronRight, FileCheck, Plus, Wrench } from 'lucide-react';
import { landlordApi } from '../../services/api';
import { formatPhp } from '../../utils/currency';
import { rentThisMonth } from '../../utils/monthMoney';
import { ExpensesDialog } from './ExpensesDialog';

const EXPIRING_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const CLOSED_TICKETS = ['resolved', 'closed', 'cancelled', 'rejected'];
const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const Alert = ({ icon: Icon, count, text, badge, onClick }) => (
  <li>
    <button type="button" onClick={onClick} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-surface-hover">
      <Icon className={`h-4 w-4 shrink-0 ${count ? 'text-[var(--warning-ink)]' : 'text-ink-muted'}`} aria-hidden="true" />
      <span className={count ? 'font-semibold text-ink-strong' : 'text-ink-muted'}>{text}</span>
      {badge && <span className="badge badge-danger">{badge}</span>}
      <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
    </button>
  </li>
);

const Amount = ({ dot, label, value }) => (
  <div>
    <dt className="flex items-center gap-1.5 text-xs text-ink-muted"><span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />{label}</dt>
    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-ink-strong">{value}</dd>
  </div>
);

export const KpiMetricsSection = ({ units = [], tickets = [], payments = [], documents = [], onNavigate }) => {
  const [expenses, setExpenses] = useState(null); // null until loaded
  const [showExpenses, setShowExpenses] = useState(false);
  const loadExpenses = useCallback(async () => { const { data } = await landlordApi.getExpenses(); setExpenses(data); }, []);
  useEffect(() => { loadExpenses().catch(() => {}); }, [loadExpenses]);

  const occupied = units.filter((unit) => unit.status === 'occupied');
  const vacant = units.filter((unit) => unit.status === 'vacant').length;
  const occupancy = units.length ? Math.round((occupied.length / units.length) * 100) : 0;
  const { target, unpaid, collected } = rentThisMonth(units, payments);
  const collectedShare = target ? Math.round((collected / target) * 100) : 0;

  const openTickets = tickets.filter((ticket) => !CLOSED_TICKETS.includes(ticket.status));
  const urgent = openTickets.filter((ticket) => ['high', 'emergency'].includes(ticket.priority)).length;
  const [now] = useState(() => Date.now());
  const leaseEnds = occupied.filter((unit) => unit.leaseEnd).map((unit) => new Date(unit.leaseEnd).getTime());
  const expired = leaseEnds.filter((end) => end < now).length;
  const expiring = leaseEnds.filter((end) => end <= now + EXPIRING_DAYS * DAY).length;
  const toVerify = documents.filter((doc) => doc.status === 'Pending Review').length;

  return (
    <section aria-label="Portfolio overview" className="card shrink-0">
      <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-[1.5fr_1fr_1.2fr] md:divide-x md:divide-y-0">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-semibold text-ink-muted">Expected rent this month</p>
          <p className="mt-1 text-2xl font-bold font-grotesk tabular-nums text-ink-strong">{formatPhp(target)}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--danger-line)]" role="progressbar" aria-label="Rent collected this month" aria-valuemin={0} aria-valuemax={100} aria-valuenow={collectedShare}>
            <div className="h-full bg-[var(--success-ink)] transition-[width] duration-200" style={{ width: `${collectedShare}%` }} />
          </div>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
            <Amount dot="bg-[var(--success-ink)]" label="Collected" value={formatPhp(collected)} />
            <Amount dot="bg-[var(--danger-line)]" label="Not paid yet" value={formatPhp(unpaid)} />
            <Amount
              dot="bg-[var(--warning-ink)]" label="Expenses"
              value={(
                <button type="button" disabled={!expenses} onClick={() => setShowExpenses(true)} aria-label="View or add business expenses" className="btn-link inline-flex items-center gap-1 text-sm font-semibold tabular-nums">
                  {expenses ? formatPhp(expenses.total) : '—'}<Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            />
          </dl>
        </div>

        <div className="p-4 sm:p-5">
          <p className="text-xs font-semibold text-ink-muted">Occupancy</p>
          <p className="mt-1 text-2xl font-bold font-grotesk tabular-nums text-ink-strong">{occupancy}%</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="progressbar" aria-label="Occupied units" aria-valuemin={0} aria-valuemax={units.length || 1} aria-valuenow={occupied.length}>
            <div className="h-full rounded-full bg-indigo-500 transition-[width] duration-200" style={{ width: `${occupancy}%` }} />
          </div>
          <p className="mt-3 text-xs text-ink-muted">{occupied.length} of {units.length} units occupied</p>
          {vacant > 0 && <button type="button" onClick={() => onNavigate('units')} className="btn-link mt-0.5 text-xs">Fill {plural(vacant, 'vacant unit', 'vacant units')}</button>}
        </div>

        <div className="p-4 sm:p-5">
          <h2 className="text-xs font-semibold text-ink-muted">Alerts</h2>
          <ul className="mt-1.5">
            <Alert icon={Wrench} count={openTickets.length} text={openTickets.length ? plural(openTickets.length, 'open repair', 'open repairs') : 'No open repairs'} badge={urgent > 0 && `${urgent} urgent`} onClick={() => onNavigate('tickets')} />
            <Alert icon={CalendarClock} count={expiring} text={expiring ? plural(expiring, 'lease ending soon', 'leases ending soon') : 'No leases ending soon'} badge={expired > 0 && `${expired} expired`} onClick={() => onNavigate('tenants')} />
            <Alert icon={FileCheck} count={toVerify} text={toVerify ? plural(toVerify, 'file to verify', 'files to verify') : 'No files to verify'} onClick={() => onNavigate('documents')} />
          </ul>
        </div>
      </div>
      {showExpenses && expenses && <ExpensesDialog expenses={expenses} onChanged={loadExpenses} onClose={() => setShowExpenses(false)} />}
    </section>
  );
};
