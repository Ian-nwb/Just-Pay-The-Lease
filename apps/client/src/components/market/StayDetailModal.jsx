import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Bookmark, BookmarkCheck, CalendarDays, Clock, Info, Loader2, MapPin, MessageCircle, Minus, PauseCircle, Pencil, PlayCircle, Plus, RefreshCw, ScrollText, UserRound } from 'lucide-react';
import { useMarket } from './MarketContext';
import { Avatar, EmptyState, FieldError, MarketModal, ModalHeader, PhotoCarousel, Spinner } from './MarketUI';
import { STAY_TYPE_LABELS, addDays, amenityIcon, formatPeso, formatStayRange, manilaToday, nightsBetween, staySpecs } from './marketUtils';
import { marketApi } from '../../services/marketApi';

const MAX_NIGHTS = 30;
const STATUS_BADGES = {
  pending: ['badge-warning', 'Pending'],
  approved: ['badge-success', 'Approved'],
  declined: ['badge-danger', 'Declined'],
  cancelled: ['badge-neutral', 'Cancelled'],
};

export function BookingStatusBadge({ status }) {
  const [className, label] = STATUS_BADGES[status] || ['badge-neutral', status];
  return <span className={`badge ${className}`}>{label}</span>;
}

function formatTime(value) {
  if (!/^\d{2}:\d{2}$/.test(value || '')) return value || '';
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(Date.UTC(2000, 0, 1, hours, minutes)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
}

const canCancel = (booking, today) => booking.status === 'pending' || (booking.status === 'approved' && booking.checkIn > today);

/** Host view: incoming requests for this stay with Approve / Decline. */
function HostBookingRequests({ stay }) {
  const market = useMarket();
  const [state, setState] = useState({ items: [], loading: true, error: '' });
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      setState({ items: await marketApi.listIncomingBookings({ stayId: stay._id }), loading: false, error: '' });
    } catch (error) {
      setState({ items: [], loading: false, error: error.message || 'Could not load booking requests.' });
    }
  }, [stay._id]);

  useEffect(() => { load(); }, [load]);

  const respond = async (booking, status) => {
    setBusyId(booking._id);
    try {
      const updated = await marketApi.respondToBooking(booking._id, status);
      setState((current) => ({ ...current, items: current.items.map((item) => (item._id === updated._id ? updated : item)) }));
      market.toast.success(status === 'approved' ? 'Booking approved. The guest has been notified.' : 'Request declined. The guest has been notified.');
      market.refreshListings();
    } catch (error) {
      market.toast.error(error.message || 'Could not update the request.');
      load();
    } finally {
      setBusyId('');
    }
  };

  const pendingFirst = [...state.items].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1));
  return (
    <section aria-labelledby="stay-requests-heading" className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 id="stay-requests-heading" className="font-semibold text-ink-strong">Booking requests</h3>
        <button type="button" onClick={load} className="btn btn-ghost btn-icon h-9 w-9" aria-label="Refresh booking requests"><RefreshCw className="h-4 w-4" /></button>
      </div>
      {state.loading && <Spinner label="Loading requests" />}
      {state.error && <p role="alert" className="text-sm text-danger-ink">{state.error}</p>}
      {!state.loading && !state.error && !state.items.length && <p className="text-sm text-ink-muted">No requests yet. They’ll appear here and in your notifications.</p>}
      <ul className="space-y-2.5">
        {pendingFirst.map((booking) => (
          <li key={booking._id} className="rounded-xl border border-line p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar size="sm" name={booking.tenant?.name} src={booking.tenant?.avatarUrl} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-strong">{booking.tenant?.name}</p>
                  <p className="text-xs text-ink-muted">{formatStayRange(booking.checkIn, booking.checkOut)} · {booking.guests} guest{booking.guests === 1 ? '' : 's'}</p>
                </div>
              </div>
              <BookingStatusBadge status={booking.status} />
            </div>
            <p className="mt-2 text-sm text-ink">{booking.nights} night{booking.nights === 1 ? '' : 's'} · <span className="font-semibold">{formatPeso(booking.totalPrice)}</span></p>
            {booking.note && <p className="mt-1.5 rounded-lg bg-surface-hover px-3 py-2 text-sm text-ink-soft">“{booking.note}”</p>}
            {booking.status === 'pending' && (
              <div className="mt-3 flex gap-2">
                <button type="button" disabled={busyId === booking._id} onClick={() => respond(booking, 'approved')} className="btn btn-primary btn-sm flex-1">Approve</button>
                <button type="button" disabled={busyId === booking._id} onClick={() => respond(booking, 'declined')} className="btn btn-secondary btn-sm flex-1">Decline</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Owner panel: status and Edit / Pause / Archive. */
function HostControls({ stay, onChanged }) {
  const market = useMarket();
  const [busy, setBusy] = useState(false);
  const paused = stay.status === 'paused';

  const togglePause = async () => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('status', paused ? 'active' : 'paused');
      const updated = await marketApi.updateStay(stay._id, form);
      onChanged(updated);
      market.toast.success(paused ? 'Your stay is visible again.' : 'Paused. It’s hidden from search and can’t be booked.');
      market.refreshStays();
      market.refreshListings();
    } catch (error) {
      market.toast.error(error.message || 'Could not update the stay.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-ink-strong">Your listing</p>
        <span className={`badge ${paused ? 'badge-warning' : 'badge-success'}`}>{paused ? 'Paused' : 'Active'}</span>
      </div>
      <p className="text-sm text-ink-muted">
        {formatPeso(stay.pricePerNight)} / night · Request to Book
      </p>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => market.openComposer({ kind: 'stay', item: stay })} className="btn btn-secondary btn-sm flex-col gap-1 py-2.5">
          <Pencil className="h-4 w-4" /> Edit
        </button>
        <button type="button" disabled={busy} onClick={togglePause} className="btn btn-secondary btn-sm flex-col gap-1 py-2.5">
          {paused ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />} {paused ? 'Resume' : 'Pause'}
        </button>
        <button type="button" onClick={() => market.confirmArchiveStay(stay)} className="btn btn-danger-soft btn-sm flex-col gap-1 py-2.5">
          <Archive className="h-4 w-4" /> Archive
        </button>
      </div>
      <HostBookingRequests stay={stay} />
    </div>
  );
}

/** Tenant booking box: dates, guests, price breakdown and Request to Book. */
function BookingBox({ stay, setStay, draft, autoSubmitToken, onChanged }) {
  const market = useMarket();
  const today = manilaToday();
  const [checkIn, setCheckIn] = useState(draft?.checkIn || '');
  const [checkOut, setCheckOut] = useState(draft?.checkOut || '');
  const [guests, setGuests] = useState(Math.min(Math.max(Number(draft?.guests) || 1, 1), stay.maxGuests));
  const [note, setNote] = useState(draft?.note || '');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [needsTenant, setNeedsTenant] = useState(false);
  const [cancellingId, setCancellingId] = useState('');
  const handledTokenRef = useRef(0);

  const nights = nightsBetween(checkIn, checkOut);
  const total = nights * stay.pricePerNight;
  const draftNow = { checkIn, checkOut, guests, note: note.trim() };

  const validate = (values) => {
    if (!values.checkIn || !values.checkOut) return 'Choose your check-in and check-out dates.';
    if (values.checkIn < today) return 'Check-in can’t be in the past.';
    const count = nightsBetween(values.checkIn, values.checkOut);
    if (count < 1) return 'Check-out must be after check-in.';
    if (count > MAX_NIGHTS) return `Quick Stays can be booked for up to ${MAX_NIGHTS} nights.`;
    if (values.guests > stay.maxGuests) return `This stay fits up to ${stay.maxGuests} guests.`;
    return '';
  };

  const submit = async (values = draftNow, { replay = false } = {}) => {
    setError('');
    if (!replay && !market.requireMember({ type: 'book', stayId: stay._id, bookingDraft: values })) return;
    if (!market.isTenant) {
      setNeedsTenant(true);
      return;
    }
    const problem = validate(values);
    if (problem) {
      setError(problem);
      return;
    }
    setSubmitting(true);
    try {
      const booking = await marketApi.requestBooking(stay._id, values);
      setStay((current) => ({ ...current, myBookings: [booking, ...(current.myBookings || [])] }));
      onChanged();
      setNote('');
      market.toast.success('Request sent. The host will approve or decline it.');
    } catch (requestError) {
      setError(requestError.message || 'Could not send your request.');
    } finally {
      setSubmitting(false);
    }
  };
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; });

  // Replayed "Request to Book" after signing in from the modal.
  useEffect(() => {
    if (!autoSubmitToken || handledTokenRef.current === autoSubmitToken) return;
    handledTokenRef.current = autoSubmitToken;
    if (draft) {
      setCheckIn(draft.checkIn || '');
      setCheckOut(draft.checkOut || '');
      setGuests(Math.min(Math.max(Number(draft.guests) || 1, 1), stay.maxGuests));
      setNote(draft.note || '');
    }
    submitRef.current({ checkIn: draft?.checkIn || '', checkOut: draft?.checkOut || '', guests: Number(draft?.guests) || 1, note: draft?.note || '' }, { replay: true });
  }, [autoSubmitToken, draft, stay.maxGuests]);

  const cancel = async (booking) => {
    setCancellingId(booking._id);
    try {
      const updated = await marketApi.cancelBooking(booking._id);
      setStay((current) => ({ ...current, myBookings: (current.myBookings || []).map((item) => (item._id === updated._id ? updated : item)) }));
      onChanged();
      market.toast.success('Request cancelled.');
    } catch (cancelError) {
      market.toast.error(cancelError.message || 'Could not cancel.');
    } finally {
      setCancellingId('');
    }
  };

  const myBookings = stay.myBookings || [];
  return (
    <div className="space-y-4">
      <form
        className="card space-y-4 p-5"
        onSubmit={(event) => { event.preventDefault(); submit(); }}
        aria-labelledby="booking-box-heading"
        noValidate
      >
        <p id="booking-box-heading" className="text-lg text-ink">
          <span className="font-semibold text-ink-strong">{formatPeso(stay.pricePerNight)}</span> / night
        </p>
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line-strong">
          <label className="border-r border-line-strong px-3 py-2">
            <span className="block text-xs font-medium text-ink-strong">Check in</span>
            <input
              type="date"
              required
              value={checkIn}
              min={today}
              onChange={(event) => {
                const value = event.target.value;
                setCheckIn(value);
                if (checkOut && value && checkOut <= value) setCheckOut('');
              }}
              className="h-7 w-full !border-0 !bg-transparent p-0 text-sm"
            />
          </label>
          <label className="px-3 py-2">
            <span className="block text-xs font-medium text-ink-strong">Check out</span>
            <input
              type="date"
              required
              value={checkOut}
              min={checkIn ? addDays(checkIn, 1) : addDays(today, 1)}
              max={checkIn ? addDays(checkIn, MAX_NIGHTS) : undefined}
              onChange={(event) => setCheckOut(event.target.value)}
              className="h-7 w-full !border-0 !bg-transparent p-0 text-sm"
            />
          </label>
          <div className="col-span-2 flex items-center justify-between border-t border-line-strong px-3 py-2">
            <span id="booking-guests" className="text-xs font-medium text-ink-strong">Guests <span className="font-normal text-ink-muted">(up to {stay.maxGuests})</span></span>
            <div className="flex items-center gap-1" role="group" aria-labelledby="booking-guests">
              <button type="button" onClick={() => setGuests((value) => Math.max(1, value - 1))} disabled={guests <= 1} aria-label="Fewer guests" className="btn btn-ghost btn-icon h-9 w-9 rounded-full"><Minus className="h-4 w-4" /></button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">{guests}</span>
              <button type="button" onClick={() => setGuests((value) => Math.min(stay.maxGuests, value + 1))} disabled={guests >= stay.maxGuests} aria-label="More guests" className="btn btn-ghost btn-icon h-9 w-9 rounded-full"><Plus className="h-4 w-4" /></button>
            </div>
          </div>
        </div>

        <label className="block">
          <span className="text-xs font-medium text-ink-strong">Message to the host <span className="font-normal text-ink-muted">(optional)</span></span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} rows={2} placeholder="Arrival time, who’s coming, questions" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
        </label>

        {nights > 0 && (
          <dl className="space-y-1.5 border-t border-line pt-3 text-sm">
            <div className="flex justify-between text-ink">
              <dt>{formatPeso(stay.pricePerNight)} × {nights} night{nights === 1 ? '' : 's'}</dt>
              <dd className="tabular-nums">{formatPeso(total)}</dd>
            </div>
            <div className="flex justify-between font-semibold text-ink-strong">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPeso(total)}</dd>
            </div>
          </dl>
        )}

        <FieldError>{error}</FieldError>

        {needsTenant ? (
          <div className="space-y-3 rounded-xl border border-[var(--info-soft-line)] bg-[var(--info-soft-bg)] p-3.5" role="status">
            <p className="flex gap-2 text-sm text-ink">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-info-text" aria-hidden="true" />
              <span>Booking needs a <strong>tenant</strong> account. You’re signed in as a host, and host accounts can’t book stays, including their own.</span>
            </p>
            <button type="button" onClick={() => market.switchToTenantAccount({ type: 'book', stayId: stay._id, bookingDraft: draftNow })} className="btn btn-brand btn-sm w-full">
              Sign out and use a tenant account
            </button>
          </div>
        ) : (
          <button type="submit" disabled={submitting} className="btn btn-primary w-full py-3 text-[15px]">
            {submitting ? <><Loader2 className="h-4 w-4 animate-spin" /> Sending request…</> : 'Request to book'}
          </button>
        )}
        <p className="text-center text-xs text-ink-muted">You won’t be charged. The host approves or declines your request.</p>
      </form>

      {myBookings.length > 0 && (
        <section className="card space-y-2.5 p-5" aria-labelledby="my-stay-requests">
          <h3 id="my-stay-requests" className="font-semibold text-ink-strong">Your requests</h3>
          <ul className="space-y-2">
            {myBookings.map((booking) => (
              <li key={booking._id} className="flex items-center justify-between gap-2 rounded-lg border border-line px-3 py-2">
                <div className="min-w-0">
                  <p className="text-sm text-ink-strong">{formatStayRange(booking.checkIn, booking.checkOut)}</p>
                  <p className="text-xs text-ink-muted">{booking.guests} guest{booking.guests === 1 ? '' : 's'} · {formatPeso(booking.totalPrice)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <BookingStatusBadge status={booking.status} />
                  {canCancel(booking, today) && (
                    <button type="button" disabled={cancellingId === booking._id} onClick={() => cancel(booking)} className="btn btn-ghost btn-sm">Cancel</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function StayDetailModal({ request, onClose }) {
  const market = useMarket();
  const { id, stay: preview, draft, autoSubmitToken } = request;
  const [stay, setStay] = useState(preview || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // Bumped after this viewer books or cancels, so a refetch already in flight can't hide the change.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    marketApi.getStay(id)
      .then((data) => { if (!cancelled) setStay(data); })
      .catch((loadError) => { if (!cancelled) setError(loadError.message || 'Could not load this stay.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, market.staysVersion, market.viewerKey, reloadKey]);

  const bookmarked = stay ? market.isBookmarked('stay', stay._id) : false;
  const searchDraft = market.staySearch;
  const initialDraft = draft || (searchDraft.checkIn || searchDraft.checkOut
    ? { checkIn: searchDraft.checkIn, checkOut: searchDraft.checkOut, guests: searchDraft.guests }
    : { guests: searchDraft.guests });

  return (
    <MarketModal open onClose={onClose} labelledBy="stay-detail-title" size="xl">
      <ModalHeader id="stay-detail-title" title={stay?.title || 'Stay'} subtitle={stay ? `${STAY_TYPE_LABELS[stay.stayType]} · ${stay.location}` : ''} onClose={onClose}>
        {stay && (
          <button
            type="button"
            onClick={() => market.toggleBookmark('stay', stay)}
            aria-pressed={bookmarked}
            className="btn btn-ghost btn-sm h-10 rounded-full"
          >
            {bookmarked ? <BookmarkCheck className="h-4 w-4 fill-current" /> : <Bookmark className="h-4 w-4" />}
            <span className="hidden sm:inline">{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>
        )}
      </ModalHeader>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!stay && loading && <div className="p-10 text-center"><Spinner label="Loading stay" /></div>}
        {!stay && error && <EmptyState title="This stay isn’t available">{error}</EmptyState>}
        {stay && (
          <div className="grid gap-8 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_340px]">
            <div className="min-w-0 space-y-6">
              <PhotoCarousel photos={stay.media} alt={stay.title} aspect="aspect-[16/10]" fit="contain" width={1400} />

              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-sm text-ink-muted"><MapPin className="h-4 w-4" aria-hidden="true" />{stay.location}</p>
                <p className="text-base font-medium text-ink-strong">{staySpecs(stay)}</p>
                {stay.status === 'paused' && <span className="badge badge-warning">Paused: hidden from search</span>}
              </div>

              {stay.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{stay.description}</p>}

              {stay.amenities?.length > 0 && (
                <section aria-labelledby="stay-amenities" className="space-y-3 border-t border-line pt-5">
                  <h3 id="stay-amenities" className="font-semibold text-ink-strong">What this place offers</h3>
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
                    {stay.amenities.map((amenity) => {
                      const Icon = amenityIcon(amenity);
                      return (
                        <li key={amenity} className="flex items-center gap-2 text-sm text-ink">
                          {Icon && <Icon className="h-4 w-4 text-ink-muted" aria-hidden="true" />}
                          {amenity}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}

              <section aria-labelledby="stay-times" className="grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
                <h3 id="stay-times" className="sr-only">Check-in and check-out</h3>
                <p className="flex items-start gap-2.5 text-sm text-ink"><Clock className="mt-0.5 h-4 w-4 text-ink-muted" aria-hidden="true" /><span><span className="block font-medium text-ink-strong">Check-in</span>From {formatTime(stay.checkInTime)}</span></p>
                <p className="flex items-start gap-2.5 text-sm text-ink"><CalendarDays className="mt-0.5 h-4 w-4 text-ink-muted" aria-hidden="true" /><span><span className="block font-medium text-ink-strong">Check-out</span>By {formatTime(stay.checkOutTime)}</span></p>
              </section>

              {stay.houseRules && (
                <section aria-labelledby="stay-rules" className="space-y-2 border-t border-line pt-5">
                  <h3 id="stay-rules" className="flex items-center gap-2 font-semibold text-ink-strong"><ScrollText className="h-4 w-4" aria-hidden="true" />House rules</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-ink">{stay.houseRules}</p>
                </section>
              )}

              <section aria-labelledby="stay-host" className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
                <div className="flex items-center gap-3">
                  <Avatar size="lg" name={stay.host?.name} src={stay.host?.avatarUrl} />
                  <div>
                    <h3 id="stay-host" className="font-semibold text-ink-strong">
                      {stay.stayType === 'hotel' && stay.host?.company ? stay.host.company : `Hosted by ${stay.host?.name}`}
                    </h3>
                    <p className="flex items-center gap-1 text-sm text-ink-muted">
                      <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                      {stay.stayType === 'hotel' && stay.host?.company ? stay.host?.name : stay.host?.company || 'Host'}
                      {stay.host?.memberSince && ` · on JPTL since ${new Date(stay.host.memberSince).getFullYear()}`}
                    </p>
                  </div>
                </div>
                {!stay.isOwner && (
                  <button type="button" onClick={() => market.messageAbout({ stayId: stay._id })} className="btn btn-secondary">
                    <MessageCircle className="h-4 w-4" /> {stay.stayType === 'hotel' ? 'Message hotel' : 'Message host'}
                  </button>
                )}
              </section>
            </div>

            <aside className="md:sticky md:top-0 md:self-start">
              {stay.isOwner
                ? <HostControls stay={stay} onChanged={(updated) => setStay((current) => ({ ...current, ...updated }))} />
                : <BookingBox key={stay._id} stay={stay} setStay={setStay} draft={initialDraft} autoSubmitToken={autoSubmitToken} onChanged={() => setReloadKey((value) => value + 1)} />}
            </aside>
          </div>
        )}
      </div>
    </MarketModal>
  );
}
