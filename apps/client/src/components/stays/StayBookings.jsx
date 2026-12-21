import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BedDouble, CalendarCheck, CalendarClock, Check, Hotel, Loader2, LogIn, Users, Wallet, X } from 'lucide-react';
import { marketApi } from '../../services/marketApi';
import { useToast } from '../../context/ToastContext';
import { useDialog } from '../../context/DialogContext';
import { formatPeso } from '../market/marketUtils';

/**
 * Quick Stay bookings outside the Market: the host's Guests page and the renter's My trips page.
 * Dates are calendar days (YYYY-MM-DD) in Manila time, as the API sends them.
 */
const todayYmd = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
const addDays = (ymd, days) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const shortDate = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const range = (b) => `${shortDate(b.checkIn)} – ${shortDate(b.checkOut)}`;

/** Which group a booking belongs in today. */
function phaseOf(booking, today) {
  if (booking.status === 'pending') return 'requests';
  if (booking.status !== 'approved') return 'closed';
  if (booking.checkOut <= today) return 'past';
  if (booking.checkIn <= today) return 'now';
  return 'upcoming';
}

const HOST_TABS = [
  { key: 'requests', label: 'Requests', empty: 'No booking requests waiting. New requests from the Market show up here.' },
  { key: 'upcoming', label: 'Upcoming', empty: 'No approved guests coming up.' },
  { key: 'now', label: 'Staying now', empty: 'Nobody is staying right now.' },
  { key: 'past', label: 'Past', empty: 'No past stays yet.' },
  { key: 'closed', label: 'Declined & cancelled', empty: 'Nothing declined or cancelled.' },
];
const GUEST_TABS = [
  { key: 'upcoming', label: 'Upcoming', empty: 'No upcoming stays. Find one on the Market.' },
  { key: 'requests', label: 'Waiting for host', empty: 'No requests waiting for a host.' },
  { key: 'now', label: 'Current', empty: 'You’re not staying anywhere right now.' },
  { key: 'past', label: 'Past', empty: 'No past stays yet.' },
  { key: 'closed', label: 'Declined & cancelled', empty: 'Nothing declined or cancelled.' },
];
const STATUS_BADGE = {
  pending: ['Waiting', 'badge-warning'],
  approved: ['Approved', 'badge-success'],
  declined: ['Declined', 'badge-danger'],
  cancelled: ['Cancelled', 'badge-neutral'],
};

function Stat({ icon: Icon, label, value, hint }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-ink-muted"><Icon className="h-4 w-4" aria-hidden="true" />{label}</div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-ink-strong">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

function BookingRow({ booking, mode, busy, onApprove, onDecline, onCancel, today }) {
  const person = mode === 'host' ? booking.tenant?.name || 'Guest' : null;
  const [label, badge] = STATUS_BADGE[booking.status] || [booking.status, 'badge-neutral'];
  const cancellable = mode === 'guest' && (booking.status === 'pending' || (booking.status === 'approved' && booking.checkIn > today));
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-hover">
          {booking.stay?.thumbnailUrl
            ? <img src={booking.stay.thumbnailUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
            : <span className="flex h-full w-full items-center justify-center text-ink-muted">{booking.stay?.stayType === 'hotel' ? <Hotel className="h-5 w-5" /> : <BedDouble className="h-5 w-5" />}</span>}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink-strong">{mode === 'host' ? person : booking.stay?.title || 'Stay no longer listed'}</p>
          <p className="truncate text-xs text-ink-muted">{mode === 'host' ? booking.stay?.title || 'Stay no longer listed' : booking.stay?.location}</p>
          <p className="mt-0.5 text-xs text-ink">
            {range(booking)} · {booking.nights} {booking.nights === 1 ? 'night' : 'nights'} · {booking.guests} {booking.guests === 1 ? 'guest' : 'guests'}
          </p>
          {booking.note && <p className="mt-1 line-clamp-2 text-xs italic text-ink-muted">“{booking.note}”</p>}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums text-ink-strong">{formatPeso(booking.totalPrice)}</p>
          <span className={`badge ${badge}`}>{label}</span>
        </div>
        {mode === 'host' && booking.status === 'pending' && (
          <div className="flex gap-1.5">
            <button type="button" disabled={busy} onClick={() => onDecline(booking)} className="btn btn-secondary btn-sm"><X className="h-4 w-4" aria-hidden="true" /> Decline</button>
            <button type="button" disabled={busy} onClick={() => onApprove(booking)} className="btn btn-brand btn-sm">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />} Approve
            </button>
          </div>
        )}
        {cancellable && (
          <button type="button" disabled={busy} onClick={() => onCancel(booking)} className="btn btn-secondary btn-sm">
            {booking.status === 'approved' ? 'Cancel booking' : 'Cancel request'}
          </button>
        )}
      </div>
    </li>
  );
}

function useBookings(mode) {
  const [state, setState] = useState({ items: [], loading: true, error: '' });
  const load = useCallback(async () => {
    try {
      const items = mode === 'host' ? await marketApi.listIncomingBookings() : await marketApi.listMyBookings();
      setState({ items: Array.isArray(items) ? items : items?.items || [], loading: false, error: '' });
    } catch (error) {
      setState((s) => ({ ...s, loading: false, error: error.message || 'Could not load bookings.' }));
    }
  }, [mode]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load, setItems: (fn) => setState((s) => ({ ...s, items: fn(s.items) })) };
}

/** Bookings board shared by both pages. */
export function StayBookings({ mode = 'host', onNavigate = () => {} }) {
  const toast = useToast();
  const dialog = useDialog();
  const { items, loading, error, reload, setItems } = useBookings(mode);
  const today = todayYmd();
  const tabs = mode === 'host' ? HOST_TABS : GUEST_TABS;
  const groups = useMemo(() => {
    const out = Object.fromEntries(tabs.map((t) => [t.key, []]));
    for (const b of items) out[phaseOf(b, today)]?.push(b);
    out.upcoming.sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    out.now.sort((a, b) => a.checkOut.localeCompare(b.checkOut));
    return out;
  }, [items, today, tabs]);
  const [tab, setTab] = useState(null);
  // Open on the first group that has something in it.
  const firstWithItems = tabs.find((t) => groups[t.key]?.length)?.key;
  const activeTab = tab || firstWithItems || tabs[0].key;
  const [busyId, setBusyId] = useState('');

  const replace = (updated) => setItems((list) => list.map((b) => (b._id === updated._id ? { ...b, ...updated } : b)));
  const respond = async (booking, status) => {
    if (status === 'declined' && !await dialog.confirm({ title: `Decline ${booking.tenant?.name || 'this guest'}’s request?`, message: `${range(booking)} at ${booking.stay?.title || 'your stay'}. They’ll be told the dates aren’t available.`, confirmLabel: 'Decline', danger: true })) return;
    setBusyId(booking._id);
    try {
      const updated = await marketApi.respondToBooking(booking._id, status);
      replace(updated || { _id: booking._id, status });
      toast.success(status === 'approved' ? 'Booking approved. The guest has been told.' : 'Request declined.');
    } catch (err) {
      toast.error(err.message || 'Could not update the booking.');
      reload();
    } finally {
      setBusyId('');
    }
  };
  const cancel = async (booking) => {
    if (!await dialog.confirm({ title: booking.status === 'approved' ? 'Cancel this booking?' : 'Cancel this request?', message: `${booking.stay?.title || 'Stay'}, ${range(booking)}. The host will be told.`, confirmLabel: 'Cancel it', cancelLabel: 'Keep it', danger: true })) return;
    setBusyId(booking._id);
    try {
      const updated = await marketApi.cancelBooking(booking._id);
      replace(updated || { _id: booking._id, status: 'cancelled' });
      toast.success('Cancelled.');
    } catch (err) {
      toast.error(err.message || 'Could not cancel.');
    } finally {
      setBusyId('');
    }
  };

  const thisMonth = today.slice(0, 7);
  const earned = items.filter((b) => b.status === 'approved' && b.checkIn.slice(0, 7) === thisMonth).reduce((sum, b) => sum + (b.totalPrice || 0), 0);
  const arriving = groups.upcoming.filter((b) => b.checkIn <= addDays(today, 7)).length;
  const list = groups[activeTab] || [];
  const tabMeta = tabs.find((t) => t.key === activeTab);

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-strong">{mode === 'host' ? 'Guests' : 'My trips'}</h1>
          <p className="text-sm text-ink-muted">
            {mode === 'host' ? 'Quick Stay booking requests and the guests staying at your places.' : 'Your Quick Stay bookings and requests.'}
          </p>
        </div>
        <button type="button" onClick={() => onNavigate('/market')} className="btn btn-secondary btn-sm">
          {mode === 'host' ? 'Manage stays on the Market' : 'Find a stay'}
        </button>
      </header>

      {mode === 'host' && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat icon={CalendarClock} label="Requests waiting" value={groups.requests.length} hint="Approve or decline below" />
          <Stat icon={LogIn} label="Arriving this week" value={arriving} hint="Next 7 days" />
          <Stat icon={Users} label="Staying now" value={groups.now.length} />
          <Stat icon={Wallet} label="Booked this month" value={formatPeso(earned)} hint="Approved stays starting this month" />
        </div>
      )}

      <div className="card overflow-hidden">
        <div role="tablist" aria-label="Bookings" className="flex gap-1 overflow-x-auto border-b border-line px-2 pt-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={t.key === activeTab}
              onClick={() => setTab(t.key)}
              className={`shrink-0 whitespace-nowrap rounded-t-lg px-3 py-2 text-sm font-medium transition-colors ${t.key === activeTab ? 'border-b-2 border-cta-fill text-ink-strong' : 'text-ink-muted hover:text-ink-strong'}`}
            >
              {t.label}
              {groups[t.key]?.length > 0 && <span className="ml-1.5 rounded-full bg-surface-hover px-1.5 text-xs tabular-nums">{groups[t.key].length}</span>}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading bookings…</div>
        ) : error ? (
          <div className="p-8 text-center text-sm">
            <p className="text-danger-ink">{error}</p>
            <button type="button" onClick={reload} className="btn btn-secondary btn-sm mt-3">Try again</button>
          </div>
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-ink-muted">
            <CalendarCheck className="h-6 w-6" aria-hidden="true" />
            {tabMeta?.empty}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((booking) => (
              <BookingRow
                key={booking._id}
                booking={booking}
                mode={mode}
                today={today}
                busy={busyId === booking._id}
                onApprove={(b) => respond(b, 'approved')}
                onDecline={(b) => respond(b, 'declined')}
                onCancel={cancel}
              />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
