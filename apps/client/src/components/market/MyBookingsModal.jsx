import React, { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, RefreshCw } from 'lucide-react';
import { useMarket } from './MarketContext';
import { EmptyState, MarketModal, ModalHeader, SafeImage, Spinner } from './MarketUI';
import { BookingStatusBadge } from './StayDetailModal';
import { STAY_TYPE_LABELS, formatPeso, formatStayRange, manilaToday } from './marketUtils';
import { marketApi } from '../../services/marketApi';

/** A tenant's booking requests and their status (pending → approved / declined / cancelled). */
export function MyBookingsModal({ onClose }) {
  const market = useMarket();
  const [state, setState] = useState({ items: [], loading: true, error: '' });
  const [busyId, setBusyId] = useState('');
  const today = manilaToday();

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      setState({ items: await marketApi.listMyBookings(), loading: false, error: '' });
    } catch (error) {
      setState({ items: [], loading: false, error: error.message || 'Could not load your bookings.' });
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const cancel = async (booking) => {
    setBusyId(booking._id);
    try {
      const updated = await marketApi.cancelBooking(booking._id);
      setState((current) => ({ ...current, items: current.items.map((item) => (item._id === updated._id ? updated : item)) }));
      market.toast.success('Cancelled. The host has been told.');
    } catch (error) {
      market.toast.error(error.message || 'Could not cancel.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <MarketModal open onClose={onClose} labelledBy="my-bookings-title" size="lg">
      <ModalHeader id="my-bookings-title" title="My bookings" subtitle="Requests you’ve sent to hosts. You’ll get a notification when a host answers." onClose={onClose}>
        <button type="button" onClick={load} aria-label="Refresh" className="btn btn-ghost btn-icon h-10 w-10"><RefreshCw className="h-4 w-4" /></button>
      </ModalHeader>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {state.loading && !state.items.length && <Spinner label="Loading bookings" />}
        {state.error && <p role="alert" className="text-sm text-danger-ink">{state.error}</p>}
        {!state.loading && !state.error && !state.items.length && (
          <EmptyState icon={CalendarCheck} title="No booking requests yet">Open a Quick Stay, pick your dates and tap Request to book.</EmptyState>
        )}
        <ul className="space-y-2.5">
          {state.items.map((booking) => {
            const cancellable = booking.status === 'pending' || (booking.status === 'approved' && booking.checkIn > today);
            return (
              <li key={booking._id} className="flex gap-3 rounded-xl border border-line p-3">
                <button
                  type="button"
                  disabled={!booking.stay?.available}
                  onClick={() => { onClose(); market.openStay(booking.stay._id); }}
                  className="h-20 w-24 shrink-0 overflow-hidden rounded-lg disabled:cursor-default"
                  aria-label={`Open ${booking.stay?.title || 'stay'}`}
                >
                  <SafeImage src={booking.stay?.thumbnailUrl} width={240} className="h-full w-full object-cover" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-medium text-ink-strong">{booking.stay?.title || 'Stay'}</p>
                    <BookingStatusBadge status={booking.status} />
                  </div>
                  <p className="text-xs text-ink-muted">{STAY_TYPE_LABELS[booking.stay?.stayType] || 'Stay'} · {booking.stay?.location}{booking.stay && !booking.stay.available && ' · no longer listed'}</p>
                  <p className="mt-1 text-sm text-ink">{formatStayRange(booking.checkIn, booking.checkOut)} · {booking.guests} guest{booking.guests === 1 ? '' : 's'} · <span className="font-semibold">{formatPeso(booking.totalPrice)}</span></p>
                  {cancellable && (
                    <button type="button" disabled={busyId === booking._id} onClick={() => cancel(booking)} className="btn btn-ghost btn-sm mt-1 -ml-2">
                      {booking.status === 'approved' ? 'Cancel booking' : 'Cancel request'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex justify-end border-t border-line pt-4">
          <button type="button" onClick={() => { onClose(); market.navigate('/tenant-trips'); }} className="btn btn-secondary btn-sm">
            See all trips
          </button>
        </div>
      </div>
    </MarketModal>
  );
}
