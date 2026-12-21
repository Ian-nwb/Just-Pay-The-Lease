import React, { useEffect, useState } from 'react';
import { Archive, Bookmark, BookmarkCheck, CheckCircle2, MapPin, MessageCircle, Pencil, RotateCcw } from 'lucide-react';
import { useMarket } from './MarketContext';
import { EmptyState, MarketModal, ModalHeader, PhotoCarousel, Spinner } from './MarketUI';
import { PARKING_VEHICLE_LABELS, formatPeso } from './marketUtils';
import { marketApi } from '../../services/marketApi';

/** A parking space: details, bookmark and message for renters; edit / rented / archive for its host. */
export function ParkingDetailModal({ request, onClose }) {
  const market = useMarket();
  const [space, setSpace] = useState(request.item || null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    marketApi.getParking(request.id)
      .then((data) => { if (!cancelled) setSpace(data); })
      .catch((loadError) => { if (!cancelled) setError(loadError.message || 'This parking space is no longer available.'); });
    return () => { cancelled = true; };
  }, [request.id, market.parkingVersion]);

  const bookmarked = market.isBookmarked('parking', request.id);
  const rented = space?.status === 'rented';

  const setRented = async (next) => {
    setBusy(true);
    try {
      const form = new FormData();
      form.append('status', next ? 'rented' : 'available');
      setSpace(await marketApi.updateParking(space._id, form));
      market.toast.success(next ? 'Marked as rented. It no longer shows on the Market.' : 'Available again on the Market.');
      market.onParkingSaved();
    } catch (saveError) {
      market.toast.error(saveError.message || 'Could not update the parking space.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <MarketModal open onClose={onClose} labelledBy="parking-detail-title" size="lg">
      <ModalHeader id="parking-detail-title" title={space?.title || 'Parking space'} subtitle={space ? `Parking for rent · ${space.location}` : ''} onClose={onClose}>
        {space && !space.isOwner && (
          <button type="button" onClick={() => market.toggleBookmark('parking', space)} aria-pressed={bookmarked} className="btn btn-ghost btn-sm h-10 rounded-full">
            {bookmarked ? <BookmarkCheck className="h-4 w-4 fill-current" /> : <Bookmark className="h-4 w-4" />}
            <span className="hidden sm:inline">{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>
        )}
      </ModalHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!space && !error && <div className="p-10 text-center"><Spinner label="Loading parking space" /></div>}
        {!space && error && <EmptyState title="This parking space isn’t available">{error}</EmptyState>}
        {space && (
          <div className="space-y-5 p-5 sm:p-6">
            {space.media?.length > 0 && <PhotoCarousel photos={space.media} alt={space.title} fit="contain" aspect="aspect-[16/10]" width={1200} />}
            <p className="flex items-center gap-1.5 text-sm text-ink-muted"><MapPin className="h-4 w-4" aria-hidden="true" />{space.location}{space.property ? ` · ${space.property.name}` : ''}</p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-4">
              {[
                ['Monthly rate', formatPeso(space.monthlyRate)],
                ['For', PARKING_VEHICLE_LABELS[space.vehicle] || 'Car'],
                ['Type', space.covered ? 'Covered' : 'Open-air'],
                ['Slot', space.label || '—'],
              ].map(([label, value]) => (
                <div key={label}><dt className="text-xs text-ink-muted">{label}</dt><dd className="mt-0.5 text-sm font-medium text-ink-strong">{value}</dd></div>
              ))}
            </dl>
            {space.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{space.description}</p>}

            {space.isOwner ? (
              <div className="card space-y-3 p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-ink-strong">Your parking space</p>
                  <span className={`badge ${rented ? 'badge-neutral' : 'badge-success'}`}>{rented ? 'Rented' : 'Available'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => market.openComposer({ kind: 'parking', item: space })} className="btn btn-secondary btn-sm flex-col gap-1 py-2.5"><Pencil className="h-4 w-4" /> Edit</button>
                  <button type="button" disabled={busy} onClick={() => setRented(!rented)} className="btn btn-secondary btn-sm flex-col gap-1 py-2.5">
                    {rented ? <RotateCcw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />} {rented ? 'Mark available' : 'Mark rented'}
                  </button>
                  <button type="button" onClick={() => market.confirmArchiveParking(space)} className="btn btn-danger-soft btn-sm flex-col gap-1 py-2.5"><Archive className="h-4 w-4" /> Archive</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-4">
                <div>
                  <p className="text-lg text-ink"><span className="font-semibold text-ink-strong">{formatPeso(space.monthlyRate)}</span> / month</p>
                  <p className="text-xs text-ink-muted">Listed by {space.host?.company || space.host?.name}</p>
                </div>
                <button type="button" onClick={() => market.messageAbout({ parkingId: space._id })} className="btn btn-primary">
                  <MessageCircle className="h-4 w-4" /> Message the landlord
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </MarketModal>
  );
}
