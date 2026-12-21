import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Car, Home, LandPlot, RefreshCw } from 'lucide-react';
import { EmptyState } from './MarketUI';
import { HomeCard, LandCard, ParkingCard } from './PlaceCards';
import { QuickStayCardSkeleton } from './QuickStayCard';
import { marketApi } from '../../services/marketApi';

const COPY = {
  home: { title: 'Homes for rent', empty: 'No homes for rent match your search', emptyHint: 'Landlords list vacant units here; a unit leaves the list once it is rented.', icon: Home },
  parking: { title: 'Parking for rent', empty: 'No parking spaces match your search', emptyHint: 'Landlords list car and motorcycle slots here; a slot leaves the list once it is rented.', icon: Car },
  land: { title: 'Land for lease', empty: 'No land matches your search', emptyHint: 'Landowners list parcels here for companies to lease.', icon: LandPlot },
};

/**
 * Homes for rent (published vacant units) or land for lease, from the public listing APIs.
 * `preview` shows the first few as a row in "All" with a See all link.
 */
export function PlaceResults({ kind, filters, preview = false, onSeeAll }) {
  const [state, setState] = useState({ items: [], page: 0, pages: 1, total: 0, cursor: null, loading: true, error: '' });
  const requestRef = useRef(0);
  const filtersKey = JSON.stringify(filters);

  // Homes and land page by number; parking (a Market list) pages by cursor.
  const load = async (page) => {
    const requestId = ++requestRef.current;
    setState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const filters = JSON.parse(filtersKey);
      const result = kind === 'parking'
        ? await marketApi.searchParking({ ...filters, cursor: page > 1 ? state.cursor : undefined })
        : await (kind === 'home' ? marketApi.searchHomes : marketApi.searchLand)({ ...filters, page });
      if (requestId !== requestRef.current) return;
      const items = (Array.isArray(result?.items) ? result.items : []).map((item) => ({ ...item, id: item.id || item._id }));
      setState((current) => ({
        items: page > 1 ? [...current.items, ...items.filter((item) => !current.items.some((existing) => existing.id === item.id))] : items,
        page,
        pages: kind === 'parking' ? (result?.nextCursor ? page + 1 : page) : result?.pages || 1,
        total: kind === 'parking' ? (page > 1 ? current.items.length : 0) + items.length : result?.total || items.length,
        cursor: result?.nextCursor || null,
        loading: false,
        error: '',
      }));
    } catch (error) {
      if (requestId !== requestRef.current) return;
      setState((current) => ({ ...current, loading: false, error: error.message || 'Could not load listings.' }));
    }
  };
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; });
  useEffect(() => { loadRef.current(1); }, [filtersKey, kind]);

  const copy = COPY[kind];
  const shown = preview ? state.items.slice(0, 3) : state.items;
  const renderCard = (item) => (kind === 'home' ? <HomeCard key={item.id} home={item} /> : kind === 'land' ? <LandCard key={item.id} land={item} /> : <ParkingCard key={item.id} space={item} />);
  if (preview && !state.loading && !state.error && !state.items.length) return null;

  return (
    <section aria-label={copy.title} className="space-y-4">
      {preview && (
        <div className="flex items-end justify-between gap-3 border-t border-line pt-6">
          <h2 className="text-lg font-semibold text-ink-strong">{copy.title}</h2>
          {state.total > 0 && (
            <button type="button" onClick={onSeeAll} className="btn btn-ghost btn-sm">
              See all{kind === 'parking' && state.cursor ? '' : ` ${state.total}`} <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      {state.error && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
          <p className="text-sm text-danger-ink">{state.error}</p>
          <button type="button" onClick={() => loadRef.current(1)} className="btn btn-secondary btn-sm"><RefreshCw className="h-4 w-4" /> Try again</button>
        </div>
      )}
      <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 xl:grid-cols-3" aria-busy={state.loading}>
        {shown.map(renderCard)}
        {state.loading && Array.from({ length: state.items.length ? 3 : preview ? 3 : 6 }, (_, i) => <QuickStayCardSkeleton key={`skeleton-${i}`} />)}
      </div>
      {!preview && !state.loading && !state.error && !state.items.length && (
        <div className="card"><EmptyState icon={copy.icon} title={copy.empty}>{copy.emptyHint}</EmptyState></div>
      )}
      {!preview && state.page < state.pages && !state.loading && (
        <div className="flex justify-center">
          <button type="button" onClick={() => loadRef.current(state.page + 1)} className="btn btn-secondary btn-sm">Show more</button>
        </div>
      )}
    </section>
  );
}
