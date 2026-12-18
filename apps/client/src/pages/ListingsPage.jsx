import React, { useEffect, useState } from 'react';
import { Field } from '../components/land/LandDialog';
import { LandLeaseNote } from '../components/land/LandLeaseNote';
import { ZONING } from '../components/land/landFormat';
import { ListingCard } from '../components/public/ListingCard';
import { PublicPage } from '../components/public/PublicPage';
import { useDebounce } from '../hooks/useDebounce';
import { listingApi } from '../services/api';

const EMPTY = { q: '', zoning: '', minSqm: '', maxSqm: '' };

/** Public search of land that owners are offering for lease. */
export const ListingsPage = ({ onNavigate }) => {
  const [filters, setFilters] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [retries, setRetries] = useState(0);
  const [result, setResult] = useState(null);
  const query = useDebounce(JSON.stringify({ ...filters, page }), 300);

  useEffect(() => {
    let current = true;
    listingApi.search(JSON.parse(query))
      .then(({ data }) => { if (current) setResult(data); })
      .catch((err) => { if (current) setResult({ error: err.message || 'Could not load the listings.' }); });
    return () => { current = false; };
  }, [query, retries]);

  const bind = (name) => ({ value: filters[name], onChange: (event) => { setPage(1); setFilters((f) => ({ ...f, [name]: event.target.value })); } });
  const filtered = Object.values(filters).some(Boolean);

  return (
    <PublicPage title="Land for lease" onNavigate={onNavigate}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h1 className="font-grotesk text-3xl font-semibold tracking-tight text-ink-strong sm:text-4xl">Land for lease</h1>
          <p className="mt-2 text-ink-muted">Commercial lots, yards and pads in the Philippines, offered by their owners.</p>
        </div>
        <LandLeaseNote />
        <form role="search" onSubmit={(event) => event.preventDefault()} className="card grid grid-cols-2 gap-3 p-4 lg:grid-cols-[2fr_1fr_1fr_1fr]">
          <Field label="City, province or keyword" type="search" maxLength={100} className="col-span-2 lg:col-span-1" {...bind('q')} />
          <Field label="Zoning" as="select" className="col-span-2 sm:col-span-2 lg:col-span-1" {...bind('zoning')}>
            <option value="">Any</option>
            {Object.entries(ZONING).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Field>
          <Field label="From (sqm)" type="number" min="0" {...bind('minSqm')} />
          <Field label="Up to (sqm)" type="number" min="0" {...bind('maxSqm')} />
        </form>

        <div aria-live="polite" className="space-y-6">
          {!result && <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading listings…</p>}
          {result?.error && <div className="card space-y-3 p-8 text-center text-sm"><p className="text-danger-ink">{result.error}</p><button type="button" onClick={() => setRetries((n) => n + 1)} className="btn btn-secondary btn-sm">Try again</button></div>}
          {result?.items && result.total === 0 && (
            <div className="card space-y-3 p-10 text-center text-sm text-ink-muted">
              <p>{filtered ? 'No land matches your search.' : 'No land is listed right now. Please check again soon.'}</p>
              {filtered && <button type="button" onClick={() => { setPage(1); setFilters(EMPTY); }} className="btn btn-secondary btn-sm">Clear filters</button>}
            </div>
          )}
          {result?.total > 0 && (
            <>
              <p className="text-sm text-ink-muted">{result.total} {result.total === 1 ? 'listing' : 'listings'}</p>
              <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{result.items.map((listing) => <li key={listing.id}><ListingCard listing={listing} onNavigate={onNavigate} /></li>)}</ul>
              {result.pages > 1 && (
                <nav aria-label="Pages" className="flex items-center justify-center gap-3 text-sm">
                  <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn btn-secondary btn-sm">Previous</button>
                  <span>Page {result.page} of {result.pages}</span>
                  <button type="button" disabled={page >= result.pages} onClick={() => setPage(page + 1)} className="btn btn-secondary btn-sm">Next</button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </PublicPage>
  );
};
