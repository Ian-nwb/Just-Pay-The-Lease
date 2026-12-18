import React, { useEffect, useState } from 'react';
import { homesApi, landApi } from '../services/superadminApi';

const HOME_FILTERS = { all: 'All', listed: 'Listed', blocked: 'Taken down' };
const FILTERS = { all: 'All', listed: 'Listed', leased: 'Leased', blocked: 'Taken down' };
const MATCH = { all: () => true, listed: (parcel) => parcel.published, leased: (parcel) => parcel.company, blocked: (parcel) => parcel.blockedReason };

/** Public listings that can be taken down with a reason. */
const Listings = ({ api, filters, title, about, searchLabel, emptyText }) => {
  const [parcels, setParcels] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [blocking, setBlocking] = useState(null); // { id, reason }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { api.list().then(setParcels).catch((err) => setError(err.message)); }, [api]);
  const save = async (id, body) => {
    setBusy(true);
    setError('');
    try {
      const saved = await api.setListing(id, body);
      setParcels((list) => list.map((parcel) => (parcel.id === id ? { ...parcel, ...saved } : parcel)));
      setBlocking(null);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  if (!parcels) return error ? <p role="alert" className="text-sm text-danger-ink">{error}</p> : <p className="text-sm text-ink-muted">Loading…</p>;
  const term = search.trim().toLowerCase();
  const shown = parcels.filter((parcel) => MATCH[filter](parcel) && (!term || [parcel.label, parcel.site, parcel.city, parcel.headline, parcel.company, parcel.owner?.name, parcel.owner?.email].some((value) => value?.toLowerCase().includes(term))));
  return (
    <div className="space-y-4 text-sm">
      <div><h2 className="title-section">{title}</h2><p className="text-ink-muted">{about}</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="segmented max-w-full overflow-x-auto" role="group" aria-label="Show">{Object.entries(filters).map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`tab ${filter === key ? 'is-active' : ''}`}>{label} ({parcels.filter(MATCH[key]).length})</button>)}</div>
        <input type="search" aria-label={searchLabel} placeholder="Owner, place or headline" value={search} onChange={(event) => setSearch(event.target.value)} className="input w-full sm:w-72" />
      </div>
      {error && <p role="alert" className="text-danger-ink">{error}</p>}
      <ul className="card divide-y divide-line">
        {shown.length === 0 && <li className="p-6 text-center text-ink-muted">{emptyText}</li>}
        {shown.map((parcel) => (
          <li key={parcel.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4">
            <div className="min-w-0">
              <p className="font-medium text-ink-strong">{parcel.site}, {parcel.label} {parcel.published && <span className="badge badge-success ml-1">Listed</span>}{parcel.company && <span className="badge badge-info ml-1">Leased</span>}{parcel.blockedReason && <span className="badge badge-danger ml-1">Taken down</span>}</p>
              <p className="text-ink-muted">{[parcel.city, parcel.areaSqm && `${parcel.areaSqm.toLocaleString('en-PH')} sqm`, parcel.monthlyRent && `₱${parcel.monthlyRent.toLocaleString('en-PH')} a month`, parcel.owner && `${parcel.owner.name} (${parcel.owner.email})`, parcel.company && `Leased by ${parcel.company}`].filter(Boolean).join(' · ')}</p>
              {parcel.headline && <p className="text-ink-soft">“{parcel.headline}”</p>}
              {parcel.blockedReason && <p className="text-danger-ink">Reason: {parcel.blockedReason}</p>}
            </div>
            {blocking?.id === parcel.id ? (
              <form onSubmit={(event) => { event.preventDefault(); save(parcel.id, { blocked: true, reason: blocking.reason }); }} className="flex w-full flex-wrap gap-2 sm:w-auto">
                <input autoFocus required maxLength={250} aria-label="Reason, shown to the owner" placeholder="Reason, shown to the owner" value={blocking.reason} onChange={(event) => setBlocking({ ...blocking, reason: event.target.value })} className="input w-full sm:w-72" />
                <button disabled={busy} className="btn btn-danger btn-sm">Take down</button><button type="button" onClick={() => setBlocking(null)} className="btn btn-secondary btn-sm">Cancel</button>
              </form>
            ) : parcel.blockedReason ? <button type="button" disabled={busy} onClick={() => save(parcel.id, { blocked: false })} className="btn btn-secondary btn-sm">Allow listing again</button>
              : parcel.published && <button type="button" onClick={() => setBlocking({ id: parcel.id, reason: '' })} className="btn btn-danger-soft btn-sm">Take down listing</button>}
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Every parcel on the platform. */
export const LandTab = () => <Listings key="land" api={landApi} filters={FILTERS} title="Land" about="Every parcel and its public listing. Land leases only, not home rentals." searchLabel="Search land" emptyText="No land matches." />;

/** Homes that are advertised, or were taken down. */
export const HomesTab = () => <Listings key="homes" api={homesApi} filters={HOME_FILTERS} title="Homes" about="Vacant homes that landlords advertise to the public." searchLabel="Search homes" emptyText="No listed homes match." />;
