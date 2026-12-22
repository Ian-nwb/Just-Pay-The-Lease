import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, Globe, House, LandPlot } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { getMyListings, homeListingApi, landApi } from '../../services/api';
import { HomeListingForm } from '../homes/HomeListingForm';
import { ListingForm } from '../land/LandListingForm';
import { peso, sqm } from '../land/landFormat';
import { ListingPhoto } from '../public/ListingCard';
import { VerifyIdentityNotice } from '../common/IdentityVerification';

const STATUS = { listed: ['Listed', 'badge-success'], unlisted: ['Not listed', 'badge-neutral'], blocked: ['Taken down by JPTL', 'badge-danger'] };
const FILTERS = [
  ['all', 'All', () => true],
  ['listed', 'Listed', (item) => item.status === 'listed'],
  ['unlisted', 'Not listed', (item) => item.status === 'unlisted'],
  ['blocked', 'Taken down', (item) => item.status === 'blocked'],
];
const KINDS = [['', 'Homes and land'], ['home', 'Homes only'], ['land', 'Land only']];
const publicPath = (item) => `/${item.kind === 'home' ? 'homes' : 'land'}/${item.id}`;
const inquiriesPath = (item) => (item.kind === 'home' ? `/dashboard-messages?q=${encodeURIComponent(`${item.name}, ${item.place}`)}` : '/dashboard-land?view=inquiries');

const Row = ({ item, busy, onEdit, onUnpublish, onNavigate }) => {
  const { listing, status, inquiries } = item;
  const [label, badge] = STATUS[status];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <ListingPhoto src={listing.photos[0]?.url} icon={item.kind === 'home' ? House : LandPlot} className="h-16 w-24 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <p className="flex flex-wrap items-center gap-2"><span className="font-medium text-ink-strong">{item.name}, {item.place}</span><span className={`badge ${badge}`}>{label}</span></p>
        {listing.headline && <p className="truncate text-ink-soft">{listing.headline}</p>}
        <p className="text-ink-muted">{[item.kind === 'home' ? 'Home' : `Land, ${sqm(item.areaSqm)}`, item.city, item.rent ? `${peso(item.rent)} a month` : 'Ask for price'].join(' · ')}</p>
        {listing.blockedReason && <p className="text-danger-ink">Reason: {listing.blockedReason} Contact JPTL to publish it again.</p>}
        {inquiries.total > 0 && <button type="button" onClick={() => onNavigate(inquiriesPath(item))} className="btn-link text-sm">{inquiries.total} {inquiries.total === 1 ? 'inquiry' : 'inquiries'}{inquiries.fresh > 0 && `, ${inquiries.fresh} new`}</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        {status === 'listed' && <a href={publicPath(item)} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm"><ExternalLink className="h-3.5 w-3.5" />View</a>}
        <button type="button" onClick={onEdit} className={`btn btn-sm ${status === 'unlisted' ? 'btn-primary' : 'btn-secondary'}`}>{status === 'unlisted' ? 'Publish' : 'Edit'}</button>
        {status === 'listed' && <button type="button" disabled={busy} onClick={onUnpublish} className="btn btn-secondary btn-sm">Unpublish</button>}
      </div>
    </li>
  );
};

/** Every vacant unit and free parcel, and whether the public can see it. */
export const ListingsTab = ({ onNavigate, onHomeSaved }) => {
  const toast = useToast();
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // { kind, id }
  const [busyId, setBusyId] = useState('');

  const load = useCallback(() => getMyListings()
    .then(({ data }) => { setItems(data); setError(''); })
    .catch((err) => setError(err.message || 'Could not load your listings.')), []);
  useEffect(() => { load(); }, [load]);

  const finish = async (message) => { await load(); setEditing(null); toast.success(message); };
  const unpublish = async (item) => {
    setBusyId(item.id);
    try {
      const body = { ...item.listing, published: false };
      if (item.kind === 'home') onHomeSaved(item.id, (await homeListingApi.save(item.id, body)).data);
      else await landApi.saveListing(item.id, body);
      await finish('Taken off the public site. Your text and photos are kept.');
    } catch (err) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      setBusyId('');
    }
  };

  const term = search.trim().toLowerCase();
  const inScope = (items || []).filter((item) => (!kind || item.kind === kind) && (!term || [item.name, item.place, item.city, item.listing.headline].some((value) => value?.toLowerCase().includes(term))));
  const shown = inScope.filter(FILTERS.find(([key]) => key === filter)[2]);
  const edited = editing && items?.find((item) => item.kind === editing.kind && item.id === editing.id);

  return (
    <div className="space-y-5">
      <header><h1 className="title-page">Listings</h1><p className="mt-1 text-sm text-ink-muted">Your vacant units and free land, and what the public can see. Rented places don’t appear here.</p></header>
      <VerifyIdentityNotice onOpenSettings={() => onNavigate('/dashboard-settings')} />
      {error && <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-danger-ink">{error}<button type="button" onClick={load} className="btn btn-secondary btn-sm">Try again</button></div>}
      {!items && !error && <p role="status" className="py-16 text-center text-sm text-ink-muted">Loading your listings…</p>}
      {items?.length === 0 && (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center text-sm">
          <Globe className="h-6 w-6 text-ink-muted" />
          <p className="max-w-sm text-ink-muted">Nothing to list yet. Vacant units and free parcels appear here once you add them.</p>
          <div className="flex flex-wrap justify-center gap-2"><button type="button" onClick={() => onNavigate('/dashboard-units')} className="btn btn-primary">Go to units</button><button type="button" onClick={() => onNavigate('/dashboard-land')} className="btn btn-secondary">Go to land</button></div>
        </div>
      )}
      {items?.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="segmented max-w-full overflow-x-auto" role="group" aria-label="Status">{FILTERS.map(([key, label, match]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)} className={`tab ${filter === key ? 'is-active' : ''}`}>{label} ({inScope.filter(match).length})</button>)}</div>
            <select aria-label="Type" value={kind} onChange={(event) => setKind(event.target.value)} className="input w-full sm:w-44">{KINDS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <input type="search" aria-label="Search listings" placeholder="Unit, building, site or city" value={search} onChange={(event) => setSearch(event.target.value)} className="input w-full sm:w-64" />
          </div>
          <ul className="card divide-y divide-line">
            {shown.length === 0 && <li className="p-8 text-center text-sm text-ink-muted">Nothing matches.</li>}
            {shown.map((item) => <Row key={`${item.kind}:${item.id}`} item={item} busy={busyId === item.id} onEdit={() => setEditing(item)} onUnpublish={() => unpublish(item)} onNavigate={onNavigate} />)}
          </ul>
        </>
      )}
      {edited?.kind === 'home' && (
        <HomeListingForm
          unit={{ id: edited.id, label: edited.name, propertyName: edited.place, monthlyRent: edited.rent }} onClose={() => { setEditing(null); load(); }}
          onSaved={(listing) => { onHomeSaved(edited.id, listing); return finish(listing.published ? 'Your home is listed.' : 'Saved. This home is not public.'); }}
        />
      )}
      {edited?.kind === 'land' && <ListingForm site={{ name: edited.place, city: edited.city, province: edited.province, zoning: edited.zoning }} parcel={{ id: edited.id, label: edited.name, areaSqm: edited.areaSqm, listing: edited.listing }} reload={load} onClose={() => setEditing(null)} onSaved={finish} />}
    </div>
  );
};
