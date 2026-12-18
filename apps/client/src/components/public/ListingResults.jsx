import React, { useEffect, useState } from 'react';
import { useDebounce } from '../../hooks/useDebounce';

/** Filters, paging and loading for a public search page. `request` and `empty` must not change between renders. */
export function useListingSearch(request, empty) {
  const [filters, setFilters] = useState(empty);
  const [page, setPage] = useState(1);
  const [retries, setRetries] = useState(0);
  const [result, setResult] = useState(null);
  const query = useDebounce(JSON.stringify({ ...filters, page }), 300);

  useEffect(() => {
    let current = true;
    request(JSON.parse(query))
      .then(({ data }) => { if (current) setResult(data); })
      .catch((err) => { if (current) setResult({ error: err.message || 'Could not load the listings.' }); });
    return () => { current = false; };
  }, [request, query, retries]);

  return {
    result, page, setPage,
    filtered: Object.values(filters).some(Boolean),
    bind: (name) => ({ value: filters[name], onChange: (event) => { setPage(1); setFilters((f) => ({ ...f, [name]: event.target.value })); } }),
    clear: () => { setPage(1); setFilters(empty); },
    retry: () => setRetries((n) => n + 1),
  };
}

export const ListingResults = ({ search, noneText, noMatchText, Card, onNavigate }) => {
  const { result, page, setPage, filtered, clear, retry } = search;
  return (
    <div aria-live="polite" className="space-y-6">
      {!result && <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading listings…</p>}
      {result?.error && <div className="card space-y-3 p-8 text-center text-sm"><p className="text-danger-ink">{result.error}</p><button type="button" onClick={retry} className="btn btn-secondary btn-sm">Try again</button></div>}
      {result?.items && result.total === 0 && (
        <div className="card space-y-3 p-10 text-center text-sm text-ink-muted">
          <p>{filtered ? noMatchText : noneText}</p>
          {filtered && <button type="button" onClick={clear} className="btn btn-secondary btn-sm">Clear filters</button>}
        </div>
      )}
      {result?.total > 0 && (
        <>
          <p className="text-sm text-ink-muted">{result.total} {result.total === 1 ? 'listing' : 'listings'}</p>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{result.items.map((listing) => <li key={listing.id}><Card listing={listing} onNavigate={onNavigate} /></li>)}</ul>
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
  );
};
