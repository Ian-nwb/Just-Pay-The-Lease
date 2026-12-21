import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkCheck, MapPin, MessageCircle } from 'lucide-react';
import { useMarket } from './MarketContext';
import { EmptyState, MarketModal, ModalHeader, PhotoCarousel, Spinner } from './MarketUI';
import { asPhotos, landPrice } from './PlaceCards';
import { HOME_TYPE_LABELS, formatPeso, formatSqm, homeSpecs } from './marketUtils';
import { UTILITIES, ZONING } from '../land/landFormat';
import { marketApi } from '../../services/marketApi';

function Facts({ items }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-3">
      {items.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-ink-muted">{label}</dt>
          <dd className="mt-0.5 text-sm font-medium text-ink-strong">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A home for rent or a land parcel, opened from the Market. Bookmark and Message work like the rest
 * of the Market (guests get the sign-in modal). Messages about a home continue in the landlord's
 * Messages inbox; messages about land also add a lead to the landowner's land inquiries.
 */
export function PlaceDetailModal({ request, onClose }) {
  const market = useMarket();
  const { kind, id, item: preview } = request;
  const [item, setItem] = useState(preview || null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setError('');
    (kind === 'home' ? marketApi.getHome(id) : marketApi.getLand(id))
      .then((data) => { if (!cancelled) setItem(data); })
      .catch((loadError) => { if (!cancelled) setError(loadError.message || 'This listing is no longer available.'); });
    return () => { cancelled = true; };
  }, [kind, id]);

  const bookmarked = market.isBookmarked(kind, id);
  const isHome = kind === 'home';
  const place = item && (isHome ? item.city : [item.city, item.province].filter(Boolean).join(', '));
  const price = item && !isHome ? landPrice(item) : null;

  return (
    <MarketModal open onClose={onClose} labelledBy="place-detail-title" size="xl">
      <ModalHeader id="place-detail-title" title={item?.headline || (isHome ? 'Home for rent' : 'Land for lease')} subtitle={item ? `${isHome ? HOME_TYPE_LABELS[item.homeType] || 'Home for rent' : 'Land for lease'} · ${place}` : ''} onClose={onClose}>
        {item && (
          <button type="button" onClick={() => market.toggleBookmark(kind, { _id: id, title: item.headline, author: { name: item.listedBy } })} aria-pressed={bookmarked} className="btn btn-ghost btn-sm h-10 rounded-full">
            {bookmarked ? <BookmarkCheck className="h-4 w-4 fill-current" /> : <Bookmark className="h-4 w-4" />}
            <span className="hidden sm:inline">{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>
        )}
      </ModalHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!item && !error && <div className="p-10 text-center"><Spinner label="Loading listing" /></div>}
        {!item && error && <EmptyState title="This listing isn’t available">{error}</EmptyState>}
        {item && (
          <div className="grid gap-8 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-5">
              <PhotoCarousel photos={asPhotos(item.photos)} alt={item.headline} aspect="aspect-[16/10]" fit="contain" width={1400} />
              <p className="flex items-center gap-1.5 text-sm text-ink-muted"><MapPin className="h-4 w-4" aria-hidden="true" />{item.address || place}</p>
              {isHome ? (
                <Facts items={[
                  ['Monthly rent', formatPeso(item.monthlyRent)],
                  ['Home', homeSpecs(item)],
                  ['Bathrooms', item.bathrooms ?? null],
                  ['Pets', item.petsAllowed ? 'Allowed' : 'Not allowed'],
                  ['Parking', item.hasParking ? (item.parkingFee ? `${formatPeso(item.parkingFee)} / month` : 'Included') : 'None'],
                  ['Listed by', item.listedBy],
                ]} />
              ) : (
                <Facts items={[
                  ['Asking rent', price.main],
                  ['Area', formatSqm(item.areaSqm)],
                  ['Zoning', ZONING[item.zoning] || item.zoning],
                  ['Road frontage', item.roadFrontageM ? `${item.roadFrontageM} m` : null],
                  // utilities is { power: true, water: false, ... }, as on the public land page.
                  ['Utilities', Object.entries(UTILITIES).filter(([key]) => item.utilities?.[key]).map(([, label]) => label).join(', ') || 'Ask the owner'],
                  ['Listed by', item.listedBy],
                ]} />
              )}
              {item.description && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{item.description}</p>}
            </div>
            <aside className="md:sticky md:top-0 md:self-start">
              <div className="card space-y-4 p-5">
                <p className="text-lg text-ink">
                  {isHome
                    ? <><span className="font-semibold text-ink-strong">{formatPeso(item.monthlyRent)}</span> / month</>
                    : <span className="font-semibold text-ink-strong">{price.main}</span>}
                </p>
                {price?.note && <p className="-mt-3 text-sm text-ink-muted">{price.note}</p>}
                <button type="button" onClick={() => market.messageAbout(isHome ? { homeId: id } : { landId: id })} className="btn btn-primary w-full py-3">
                  <MessageCircle className="h-4 w-4" /> {isHome ? 'Message the landlord' : 'Ask about this land'}
                </button>
                <p className="text-xs text-ink-muted">
                  {isHome
                    ? `Your message goes to ${item.listedBy}. Replies arrive in your Market messages.`
                    : `Your message goes to ${item.listedBy} and is added to their land inquiries. Replies arrive in your Market messages.`}
                </p>
              </div>
            </aside>
          </div>
        )}
      </div>
    </MarketModal>
  );
}
