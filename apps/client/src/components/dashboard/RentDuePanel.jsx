import React, { useEffect, useState } from 'react';
import { ArrowRight, BellRing, Check, CircleCheck, MessageCircle } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { landlordApi, workspaceMessagesApi } from '../../services/api';
import { openChat, refreshInbox } from '../../services/inbox';
import { formatPhp } from '../../utils/currency';
import { DUE_BADGE, dueBills } from '../../utils/dueBills';

const count = (days) => `${days} ${days === 1 ? 'day' : 'days'}`;
const when = (days) => (days < 0 ? `${count(-days)} late` : days === 0 ? 'today' : `in ${count(days)}`);
const dueDate = (value) => new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });

/**
 * Tenants to chase for rent (see dueBills). Message opens their chat in the floating popover.
 */
export function RentDuePanel({ payments = [], onPaymentsChange, onViewAll }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');

  // Payments may have been reviewed on another page since the dashboard loaded.
  useEffect(() => {
    let current = true;
    landlordApi.getRentRoll().then((res) => { if (current && Array.isArray(res?.data)) onPaymentsChange(res.data); }).catch(() => {});
    return () => { current = false; };
  }, [onPaymentsChange]);

  const due = dueBills(payments);
  const overdue = due.filter((p) => p.dueState === 'overdue').length;

  const run = async (key, action) => {
    setBusy(key);
    try { await action(); } catch (error) { toast.error(error.message || 'Something went wrong'); } finally { setBusy(''); }
  };
  const notify = (p) => run(`notify:${p.id}`, async () => {
    const { data } = await landlordApi.remindTenant(p.id);
    onPaymentsChange((list) => list.map((item) => (item.id === p.id ? { ...item, ...data.payment } : item)));
    if (data.chatSent) toast.success(`${p.tenantName} was notified and messaged.`);
    else toast.warning(`${p.tenantName} was notified, but the chat message couldn’t be sent.`);
  });
  const message = (p) => run(`message:${p.id}`, async () => {
    const { data } = await workspaceMessagesApi.createThread({ participantId: p.tenant.id, propertyId: p.property?.id, ...(p.unit ? { unitId: p.unit.id } : {}) });
    await refreshInbox();
    openChat(data._id);
  });

  return (
    <section aria-labelledby="rent-due-title" className="card flex max-h-[75dvh] min-h-0 min-w-0 flex-col overflow-hidden min-[1440px]:max-h-none">
      <header className="shrink-0 space-y-2 border-b border-line px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="rent-due-title" className="title-card">Rent to collect</h2>
          <button type="button" onClick={onViewAll} className="btn-link text-xs">Rent Roll <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></button>
        </div>
        {due.length > 0 && (
          <p className="flex flex-wrap gap-2">
            {overdue > 0 && <span className="badge badge-danger">{overdue} overdue</span>}
            {due.length > overdue && <span className="badge badge-warning">{due.length - overdue} near due</span>}
          </p>
        )}
      </header>

      {due.length === 0 ? (
        <div className="px-4 py-8 text-center text-xs text-ink-muted">
          <CircleCheck className="mx-auto mb-3 h-6 w-6 text-[var(--success-ink)]" aria-hidden="true" />
          Nobody is overdue or due in the next 7 days.
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto min-[1440px]:pb-16">
          {due.map((p) => {
            const [badge, label] = DUE_BADGE[p.dueState];
            return (
              <li key={p.id} className="space-y-2.5 px-4 py-3.5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="break-words text-sm font-semibold text-ink-strong">{p.tenantName}</h3>
                    <p className="mt-0.5 text-xs text-ink-muted">{p.property && p.propertyName}{p.property && p.unit && ' · '}{p.unit && <span className="whitespace-nowrap">{p.unitLabel}</span>}</p>
                    <p className="text-xs text-ink-muted">{p.period?.replace(/^Rent Due\s+/i, 'Rent for ')}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-ink-strong">{formatPhp(p.outstandingBalance)}</p>
                    {p.paidAmount > 0 && <p className="mt-0.5 text-xs tabular-nums text-ink-muted">of {formatPhp(p.amount)}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className={`badge ${badge}`}>{label}</span>
                  <span className="text-ink-soft">Due {dueDate(p.dueDate)}, {when(p.daysUntilDue)}</span>
                </div>
                <div className="grid max-w-sm grid-cols-2 gap-2">
                  <button type="button" disabled={Boolean(busy) || p.remindedToday} onClick={() => notify(p)} aria-label={`${p.remindedToday ? 'Already notified today' : 'Notify'}: ${p.tenantName}, ${p.period}`} className="btn btn-primary btn-sm min-h-8">
                    {p.remindedToday ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <BellRing className="h-3.5 w-3.5" aria-hidden="true" />}
                    {p.remindedToday ? 'Notified today' : busy === `notify:${p.id}` ? 'Sending…' : 'Notify'}
                  </button>
                  <button type="button" disabled={Boolean(busy)} onClick={() => message(p)} aria-label={`Message ${p.tenantName}`} className="btn btn-secondary btn-sm min-h-8">
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" /> Message
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
