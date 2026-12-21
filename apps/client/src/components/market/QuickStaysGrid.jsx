import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BedSingle, Building, Building2, CalendarCheck, DoorOpen, Home, Hotel, House, LandPlot, LayoutGrid, Minus, Plus, RefreshCw, Search, SlidersHorizontal, SquareParking, Warehouse, X } from 'lucide-react';
import { useMarket } from './MarketContext';
import { QuickStayCard, QuickStayCardSkeleton } from './QuickStayCard';
import { EmptyState } from './MarketUI';
import { EMPTY_STAY_SEARCH, FILTER_AMENITIES, amenityIcon, formatPeso, manilaToday, nightsBetween } from './marketUtils';
import { PlaceResults } from './PlaceResults';
import { DateRangePicker, Dropdown } from './MarketControls';
import { ZONING } from '../land/landFormat';
import { marketApi } from '../../services/marketApi';
import { useDebounce } from '../../hooks/useDebounce';


function GuestStepper({ value, onChange, max = 16, id }) {
  return (
    <div className="flex h-10 items-center gap-1" role="group" aria-labelledby={id}>
      <button type="button" onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} aria-label="Fewer guests" className="btn btn-ghost btn-icon h-9 w-9 rounded-full">
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums text-ink-strong" aria-live="polite">{value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="More guests" className="btn btn-ghost btn-icon h-9 w-9 rounded-full">
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

function PriceFilter({ minPrice, maxPrice, onChange, per = 'night', showMin = true }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const active = minPrice !== '' || maxPrice !== '';
  const label = active
    ? `${minPrice !== '' ? formatPeso(minPrice) : 'Any'} – ${maxPrice !== '' ? formatPeso(maxPrice) : 'Any'}`
    : per === 'month' ? 'Rent / month' : 'Price / night';

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const numeric = (value) => value.replace(/[^\d]/g, '').slice(0, 7);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors ${active ? 'border-ink-strong bg-ink-strong text-surface' : 'border-line bg-surface text-ink hover:border-line-strong'}`}
      >
        <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        {label}
      </button>
      {open && (
        <div className="card-pop absolute left-0 top-11 z-30 w-64 space-y-3 p-4">
          <p className="text-sm font-medium text-ink-strong">{per === 'month' ? 'Monthly rent' : 'Price per night'}</p>
          <div className={`grid gap-2 ${showMin ? 'grid-cols-2' : ''}`}>
            {showMin && <label className="text-xs text-ink-muted">
              Minimum (₱)
              <input inputMode="numeric" value={minPrice} onChange={(event) => onChange({ minPrice: numeric(event.target.value) })} placeholder="0" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" />
            </label>}
            <label className="text-xs text-ink-muted">
              Maximum (₱)
              <input inputMode="numeric" value={maxPrice} onChange={(event) => onChange({ maxPrice: numeric(event.target.value) })} placeholder="Any" className="mt-1 h-10 w-full rounded-lg border px-3 text-sm" />
            </label>
          </div>
          <div className="flex justify-between">
            <button type="button" onClick={() => onChange({ minPrice: '', maxPrice: '' })} className="btn btn-ghost btn-sm">Clear</button>
            <button type="button" onClick={() => setOpen(false)} className="btn btn-brand btn-sm">Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** What to browse: nightly stays, homes for rent by type, or land. Land sits apart as its own group. */
const TYPE_GROUPS = [
  { items: [{ value: 'all', label: 'All types', hint: 'Stays, rentals and land', icon: LayoutGrid }] },
  { label: 'Quick Stays · per night', items: [
    { value: 'condo', label: 'Condo', hint: 'Condo units for a few nights', icon: Building2 },
    { value: 'hotel', label: 'Hotel', hint: 'Hotel rooms', icon: Hotel },
    { value: 'apartment', label: 'Apartment', hint: 'Apartment units for a few nights', icon: Building },
    { value: 'house', label: 'House', hint: 'Whole houses and townhouses', icon: House },
  ] },
  { label: 'Homes for rent · per month', items: [
    { value: 'home', label: 'All homes for rent', hint: 'Every vacant unit', icon: Home },
    { value: 'home:apartment', label: 'Apartment', icon: Building },
    { value: 'home:house', label: 'House', icon: House },
    { value: 'home:townhouse', label: 'Townhouse', icon: Warehouse },
    { value: 'home:condo', label: 'Condo', icon: Building2 },
    { value: 'home:studio', label: 'Studio', icon: BedSingle },
    { value: 'home:room', label: 'Room', icon: DoorOpen },
  ] },
  { label: 'Parking · per month', items: [{ value: 'parking', label: 'Parking spaces', hint: 'Car and motorcycle slots', icon: SquareParking }] },
  { label: 'Land · per month', items: [{ value: 'land', label: 'Land for lease', hint: 'Parcels for businesses', icon: LandPlot }] },
];

export function QuickStaysGrid() {
  const market = useMarket();
  const search = market.staySearch;
  const update = (patch) => market.setStaySearch((current) => ({ ...current, ...patch }));
  const today = manilaToday();

  const location = useDebounce(search.location, 350);
  // A place a member settles on (not each keystroke) teaches their For you feed.
  const settledPlace = useDebounce(search.location, 1500).trim();
  useEffect(() => {
    if (!market.isMember || settledPlace.length < 3) return;
    marketApi.recordActivity({ kind: 'search', query: settledPlace }).catch(() => {});
  }, [settledPlace, market.isMember]);
  const minPrice = useDebounce(search.minPrice, 400);
  const maxPrice = useDebounce(search.maxPrice, 400);
  const nights = nightsBetween(search.checkIn, search.checkOut);
  // all / condo / hotel show Quick Stays; home and land show rentals and land for lease.
  const kind = search.stayType;
  const staysMode = ['all', 'condo', 'hotel', 'apartment', 'house'].includes(kind);
  const homeFilters = useMemo(() => ({ q: location.trim(), homeType: search.homeType, maxRent: maxPrice }), [location, search.homeType, maxPrice]);
  const landFilters = useMemo(() => ({ q: location.trim(), zoning: search.zoning }), [location, search.zoning]);
  const parkingFilters = useMemo(() => ({ q: location.trim(), vehicle: search.vehicle, covered: search.covered, maxRate: maxPrice, v: market.parkingVersion }), [location, search.vehicle, search.covered, maxPrice, market.parkingVersion]);
  const params = useMemo(() => ({
    location: location.trim(),
    checkIn: nights ? search.checkIn : '',
    checkOut: nights ? search.checkOut : '',
    guests: search.guests > 1 ? search.guests : '',
    stayType: search.stayType === 'all' ? '' : search.stayType,
    minPrice,
    maxPrice,
    amenities: search.amenities,
  }), [location, nights, search.checkIn, search.checkOut, search.guests, search.stayType, minPrice, maxPrice, search.amenities]);
  const paramsKey = JSON.stringify(params);

  const [results, setResults] = useState({ items: [], nextCursor: null, loading: true, error: '', loaded: false });
  const requestRef = useRef(0);
  const noteBookmarksRef = useRef(market.noteBookmarks);
  useEffect(() => { noteBookmarksRef.current = market.noteBookmarks; });

  const load = async ({ cursor } = {}) => {
    const requestId = ++requestRef.current;
    setResults((current) => ({ ...current, loading: true, error: '' }));
    try {
      const page = await marketApi.searchStays({ ...JSON.parse(paramsKey), cursor });
      if (requestId !== requestRef.current) return;
      const items = Array.isArray(page?.items) ? page.items : [];
      noteBookmarksRef.current('stay', items);
      setResults((current) => ({
        items: cursor ? [...current.items, ...items.filter((item) => !current.items.some((existing) => existing._id === item._id))] : items,
        nextCursor: page?.nextCursor || null,
        loading: false,
        error: '',
        loaded: true,
      }));
    } catch (error) {
      if (requestId !== requestRef.current) return;
      setResults((current) => ({ ...current, loading: false, error: error.message || 'Could not load stays.', loaded: true }));
    }
  };
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; });

  useEffect(() => {
    if (staysMode) loadRef.current();
  }, [paramsKey, market.staysVersion, staysMode]);

  const sentinelRef = useRef(null);
  const stateRef = useRef(results);
  useEffect(() => { stateRef.current = results; });
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver((entries) => {
      const state = stateRef.current;
      if (entries.some((entry) => entry.isIntersecting) && state.nextCursor && !state.loading && !state.error) {
        loadRef.current({ cursor: state.nextCursor });
      }
    }, { rootMargin: '600px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const filtersActive = JSON.stringify({ ...search, location: search.location.trim() }) !== JSON.stringify(EMPTY_STAY_SEARCH);
  const toggleAmenity = (value) => update({ amenities: search.amenities.includes(value) ? search.amenities.filter((item) => item !== value) : [...search.amenities, value] });

  return (
    <section aria-labelledby="market-stays-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="market-stays-heading" className="text-xl font-semibold tracking-tight text-ink-strong">Stays &amp; Rentals</h1>
          <p className="text-sm text-ink-muted">
            {kind === 'home' ? 'Vacant homes and units for monthly rent, straight from their landlords.'
              : kind === 'parking' ? 'Car and motorcycle slots for rent by the month.'
              : kind === 'land' ? 'Land parcels for lease to businesses.'
                : 'Condos and hotel rooms for a few nights, homes, parking and land for rent.'}
          </p>
        </div>
        <div className="flex gap-2">
          {market.isTenant && (
            <button type="button" onClick={market.openMyBookings} className="btn btn-secondary btn-sm h-9">
              <CalendarCheck className="h-4 w-4" /> My bookings
            </button>
          )}
          {market.isHost && (
            <button type="button" onClick={() => market.openComposer({ kind: kind === 'parking' ? 'parking' : 'stay' })} className="btn btn-brand btn-sm h-9">
              <Plus className="h-4 w-4" /> {kind === 'parking' ? 'List parking' : 'List a stay'}
            </button>
          )}
        </div>
      </div>

      {/* Search and filter bar */}
      <div className="relative z-30 -mx-3 space-y-3 border-y border-line bg-app/95 px-3 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6 md:sticky md:top-16">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            // Results already follow the fields; submitting just closes the mobile keyboard.
            document.activeElement?.blur?.();
          }}
          className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow-card)] md:grid-cols-[minmax(0,1.6fr)_repeat(2,minmax(0,1fr))_auto] md:items-center md:gap-0 md:rounded-full md:p-1.5"
        >
          <label className="market-field col-span-2 flex min-w-0 flex-col rounded-xl px-3 py-1 md:col-span-1 md:rounded-full">
            <span className="text-xs font-medium text-ink-strong">Where</span>
            <input
              type="search"
              value={search.location}
              onChange={(event) => update({ location: event.target.value })}
              placeholder={['home', 'land', 'parking'].includes(kind) ? 'City or area' : 'City, building or hotel'}
              className="h-7 w-full !border-0 !bg-transparent p-0 text-sm !shadow-none focus:!shadow-none"
              aria-label="Where: city, building or hotel"
            />
          </label>
          {staysMode && <>
          <DateRangePicker
            checkIn={search.checkIn}
            checkOut={search.checkOut}
            min={today}
            onChange={(range) => update(range)}
          />
          </>}
          <div className={`col-span-2 flex items-center justify-between gap-2 px-3 md:col-span-1 md:pl-3 md:pr-1 ${staysMode ? '' : 'md:col-start-4'}`}>
            {staysMode ? (
              <div>
                <span id="stay-search-guests" className="block text-xs font-medium text-ink-strong">Guests</span>
                <GuestStepper id="stay-search-guests" value={search.guests} onChange={(guests) => update({ guests })} />
              </div>
            ) : <span />}
            <button type="submit" aria-label="Search stays" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cta-fill text-white transition-colors hover:bg-[var(--cta-fill-hover)]">
              <Search className="h-5 w-5" />
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <Dropdown
            variant="pill"
            label="Type of place"
            menuWidth={280}
            groups={TYPE_GROUPS}
            value={kind === 'home' && search.homeType ? `home:${search.homeType}` : kind}
            onChange={(value) => (value.startsWith('home:')
              ? update({ stayType: 'home', homeType: value.slice(5) })
              : update({ stayType: value, homeType: '' }))}
          />
          {kind !== 'land' && <PriceFilter minPrice={kind === 'home' ? '' : search.minPrice} maxPrice={search.maxPrice} onChange={update} per={['home', 'parking'].includes(kind) ? 'month' : 'night'} showMin={!['home', 'parking'].includes(kind)} />}
          {kind === 'parking' && [['car', 'Car'], ['motorcycle', 'Motorcycle'], ['suv_van', 'SUV / van'], ['covered', 'Covered only']].map(([value, label]) => {
            const active = value === 'covered' ? search.covered === 'true' : search.vehicle === value;
            return (
              <button key={value} type="button" aria-pressed={active}
                onClick={() => update(value === 'covered' ? { covered: active ? '' : 'true' } : { vehicle: active ? '' : value })}
                className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors ${active ? 'border-ink-strong bg-ink-strong text-surface' : 'border-line bg-surface text-ink hover:border-line-strong'}`}>
                {label}
              </button>
            );
          })}
          {kind === 'land' && Object.entries(ZONING).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={search.zoning === value} onClick={() => update({ zoning: search.zoning === value ? '' : value })}
              className={`inline-flex h-9 items-center rounded-full border px-3.5 text-sm transition-colors ${search.zoning === value ? 'border-ink-strong bg-ink-strong text-surface' : 'border-line bg-surface text-ink hover:border-line-strong'}`}>
              {label}
            </button>
          ))}
          {staysMode && FILTER_AMENITIES.map((value) => {
            const Icon = amenityIcon(value);
            const active = search.amenities.includes(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => toggleAmenity(value)}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors ${active ? 'border-ink-strong bg-ink-strong text-surface' : 'border-line bg-surface text-ink hover:border-line-strong'}`}
              >
                {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
                {value}
              </button>
            );
          })}
          {filtersActive && (
            <button type="button" onClick={() => market.setStaySearch(EMPTY_STAY_SEARCH)} className="btn btn-ghost btn-sm h-9">
              <X className="h-4 w-4" /> Clear
            </button>
          )}
        </div>
      </div>

      {staysMode && (
        <>
      {results.error && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
          <p className="text-sm text-danger-ink">{results.error}</p>
          <button type="button" onClick={() => loadRef.current()} className="btn btn-secondary btn-sm"><RefreshCw className="h-4 w-4" /> Try again</button>
        </div>
      )}

      <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 xl:grid-cols-3" aria-busy={results.loading}>
        {results.items.map((stay) => <QuickStayCard key={stay._id} stay={stay} nights={nights} />)}
        {results.loading && Array.from({ length: results.items.length ? 3 : 6 }, (_, i) => <QuickStayCardSkeleton key={`skeleton-${i}`} />)}
      </div>

      {!results.loading && !results.error && results.loaded && !results.items.length && (
        <div className="card">
          <EmptyState
            icon={Hotel}
            title={filtersActive ? 'No stays match your search' : 'No stays listed yet'}
            action={filtersActive
              ? <button type="button" onClick={() => market.setStaySearch(EMPTY_STAY_SEARCH)} className="btn btn-secondary btn-sm">Clear filters</button>
              : market.isHost ? <button type="button" onClick={() => market.openComposer({ kind: 'stay' })} className="btn btn-brand btn-sm">List a stay</button> : null}
          >
            {filtersActive ? 'Try other dates, fewer filters or a nearby area.' : 'Condos and hotel rooms will show up here once hosts list them.'}
          </EmptyState>
        </div>
      )}

      {/* In "All", stays load page by page from the button so the rentals and land rows stay reachable. */}
      <div ref={kind === 'all' ? undefined : sentinelRef} aria-hidden="true" className="h-px" />
      {results.nextCursor && !results.loading && !results.error && (
        <div className="flex justify-center">
          <button type="button" onClick={() => loadRef.current({ cursor: results.nextCursor })} className="btn btn-secondary btn-sm">Show more stays</button>
        </div>
      )}
        </>
      )}

      {(kind === 'all' || kind === 'home') && <PlaceResults kind="home" filters={homeFilters} preview={kind === 'all'} onSeeAll={() => update({ stayType: 'home' })} />}
      {(kind === 'all' || kind === 'parking') && <PlaceResults kind="parking" filters={parkingFilters} preview={kind === 'all'} onSeeAll={() => update({ stayType: 'parking' })} />}
      {(kind === 'all' || kind === 'land') && <PlaceResults kind="land" filters={landFilters} preview={kind === 'all'} onSeeAll={() => update({ stayType: 'land' })} />}
    </section>
  );
}
