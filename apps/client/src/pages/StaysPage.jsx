import React, { useEffect, useState } from 'react';
import { BedDouble, CalendarCheck, Hotel, IdCard, Loader2, Luggage, Moon, Plus, Store, Sun, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../hooks/useTheme';
import { AppBrand } from '../components/common/AppBrand';
import { SpaceSwitcher } from '../components/common/SpaceSwitcher';
import { StayBookings } from '../components/stays/StayBookings';
import { marketApi } from '../services/marketApi';
import { verificationApi } from '../services/api';
import { IdentityVerification } from '../components/common/IdentityVerification';
import { formatPeso } from '../components/market/marketUtils';

/**
 * The Quick Stays space: one dashboard for stays, whichever side the person is on.
 *   My trips  (renters)  : their bookings and requests
 *   Guests    (hosts)    : requests to answer and guests staying
 *   My stays  (hosts)    : the stays they list, with requests waiting
 * Trips use the renter role and the host tabs use the host role, so changing tabs switches the
 * session's active role when needed.
 */
const HOST_ROLES = ['landlord', 'business'];

function MyStays({ onNavigate }) {
  const [state, setState] = useState({ items: [], loading: true, error: '' });
  useEffect(() => {
    let alive = true;
    marketApi.listMyStays()
      .then((items) => { if (alive) setState({ items: items || [], loading: false, error: '' }); })
      .catch((error) => { if (alive) setState({ items: [], loading: false, error: error.message || 'Could not load your stays.' }); });
    return () => { alive = false; };
  }, []);

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-strong">My stays</h1>
          <p className="text-sm text-ink-muted">The condos and hotel rooms you list on the Market.</p>
        </div>
        <button type="button" onClick={() => onNavigate('/market')} className="btn btn-brand btn-sm"><Plus className="h-4 w-4" aria-hidden="true" /> List a stay</button>
      </header>
      {state.loading ? (
        <div className="card flex items-center justify-center gap-2 p-10 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading your stays…</div>
      ) : state.error ? (
        <div className="card p-8 text-center text-sm text-danger-ink">{state.error}</div>
      ) : state.items.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-10 text-center text-sm text-ink-muted">
          <BedDouble className="h-6 w-6" aria-hidden="true" />
          You don’t list any stays yet. Add one from the Market with “+ New”, then “Quick Stay”.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {state.items.map((stay) => (
            <li key={stay._id} className="card overflow-hidden">
              <div className="relative aspect-[16/10] bg-surface-hover">
                {stay.media?.[0]?.url
                  ? <img src={stay.media[0].url} alt="" className="h-full w-full object-cover" loading="lazy" />
                  : <span className="flex h-full items-center justify-center text-ink-muted">{stay.stayType === 'hotel' ? <Hotel className="h-6 w-6" /> : <BedDouble className="h-6 w-6" />}</span>}
                {stay.pendingRequestCount > 0 && (
                  <span className="absolute left-3 top-3 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white">
                    {stay.pendingRequestCount} {stay.pendingRequestCount === 1 ? 'request' : 'requests'} waiting
                  </span>
                )}
              </div>
              <div className="space-y-1 p-4">
                <p className="truncate text-sm font-semibold text-ink-strong">{stay.title}</p>
                <p className="truncate text-xs text-ink-muted">{stay.location}</p>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-sm"><span className="font-semibold tabular-nums text-ink-strong">{formatPeso(stay.pricePerNight)}</span> <span className="text-ink-muted">a night</span></span>
                  <span className={`badge ${stay.status === 'active' ? 'badge-success' : 'badge-neutral'}`}>{stay.status === 'active' ? 'Listed' : 'Paused'}</span>
                </div>
                <p className="text-xs text-ink-muted">{stay.stayType === 'hotel' ? 'Hotel room' : 'Condo'} · up to {stay.maxGuests} guests</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function StaysPage({ onNavigate = () => {} }) {
  const { user, switchRole } = useAuth();
  const toast = useToast();
  const { theme, toggleTheme } = useTheme();
  const roles = user?.roles?.length ? user.roles : [user?.role].filter(Boolean);
  // Trips are booked as a renter, or as a landlord when the account has no renter role.
  const tripRole = roles.includes('tenant') ? 'tenant' : roles.includes('landlord') ? 'landlord' : null;
  const canBook = Boolean(tripRole);
  const hostRole = HOST_ROLES.find((role) => roles.includes(role) && !(role === 'landlord' && user?.hostingPending));
  // Host tabs stay hidden until JPTL approves the host's ID check (the API refuses them too).
  const [identity, setIdentity] = useState(null);
  useEffect(() => {
    if (!hostRole) return undefined;
    let alive = true;
    verificationApi.getMine().then((res) => { if (alive) setIdentity(res.data); }).catch(() => { if (alive) setIdentity({ required: false }); });
    return () => { alive = false; };
  }, [hostRole]);
  const checkingHost = Boolean(hostRole) && !identity;
  const hostLocked = Boolean(hostRole) && Boolean(identity?.required) && identity?.status !== 'approved';
  const canHost = Boolean(hostRole) && !checkingHost && !hostLocked;

  const tabs = [
    canBook && { key: 'trips', label: 'My trips', icon: Luggage, role: tripRole },
    canHost && { key: 'guests', label: 'Guests', icon: Users, role: hostRole },
    canHost && { key: 'stays', label: 'My stays', icon: BedDouble, role: hostRole },
    // Until the ID check is approved, hosting is one tab with the verification form.
    hostLocked && { key: 'hosting', label: 'Become a host', icon: IdCard, role: null },
  ].filter(Boolean);
  const initial = new URLSearchParams(window.location.search).get('view');
  const [tab, setTab] = useState(() => initial || (HOST_ROLES.includes(user?.role) && hostRole ? 'guests' : (canBook ? 'trips' : null)));
  const current = tabs.find((t) => t.key === tab) || tabs[0];
  const [switching, setSwitching] = useState(false);

  // Make sure the session's active role matches the tab before it loads anything.
  useEffect(() => {
    if (!current || !current.role || user?.role === current.role) return;
    let alive = true;
    setSwitching(true);
    switchRole(current.role)
      .catch((error) => toast.error(error.message || 'Could not open this section.'))
      .finally(() => { if (alive) setSwitching(false); });
    return () => { alive = false; };
  }, [current?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (key) => {
    setTab(key);
    window.history.replaceState({}, '', `/stays?view=${key}`);
  };
  const name = [user?.firstName, user?.lastName].filter(Boolean).join(' ');

  return (
    <div className="min-h-screen bg-app text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <AppBrand label="Quick Stays" />
          <div className="flex items-center gap-2">
            <button type="button" onClick={toggleTheme} className="btn btn-ghost btn-icon btn-sm" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <SpaceSwitcher onNavigate={onNavigate} />
            <button type="button" onClick={() => onNavigate('/market')} className="btn btn-primary btn-sm h-9 rounded-full px-3"><Store className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">Market</span></button>
            {name && <span className="hidden text-sm font-medium text-ink-strong md:inline">{name}</span>}
          </div>
        </div>
        {tabs.length > 1 && (
          <nav aria-label="Quick Stays" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button key={key} type="button" onClick={() => choose(key)} aria-current={key === current?.key ? 'page' : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${key === current?.key ? 'border-cta-fill text-ink-strong' : 'border-transparent text-ink-muted hover:text-ink-strong'}`}>
                <Icon className="h-4 w-4" aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
        {checkingHost ? (
          <div className="card flex items-center justify-center gap-2 p-10 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Opening…</div>
        ) : !current ? (
          <div className="card flex flex-col items-center gap-2 p-10 text-center text-sm text-ink-muted">
            <CalendarCheck className="h-6 w-6" aria-hidden="true" />
            Quick Stays is for renters and hosts.
          </div>
        ) : current.key === 'hosting' ? (
          <div className="space-y-4">
            <div>
              <h1 className="title-page">{identity?.status === 'pending' ? 'We’re checking your ID' : 'Become a host'}</h1>
              <p className="mt-1 max-w-prose text-sm text-ink-muted">
                {identity?.status === 'pending'
                  ? 'Guests and My stays open here as soon as JPTL approves your ID check. We’ll send you a notification.'
                  : 'Every host on JPTL is checked before they can list stays or take bookings. Send a photo of a government ID and a selfie; Guests and My stays open once JPTL approves it.'}
              </p>
            </div>
            <IdentityVerification onChange={setIdentity} />
          </div>
        ) : switching || (current.role && user?.role !== current.role) ? (
          <div className="card flex items-center justify-center gap-2 p-10 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Opening…</div>
        ) : current.key === 'trips' ? (
          <StayBookings mode="guest" onNavigate={onNavigate} />
        ) : current.key === 'guests' ? (
          <StayBookings mode="host" onNavigate={onNavigate} />
        ) : (
          <MyStays onNavigate={onNavigate} />
        )}
      </main>
    </div>
  );
}

export default StaysPage;
