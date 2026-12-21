import React from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useMarket } from './MarketContext';
import { PhotoCarousel } from './MarketUI';
import { HOME_TYPE_LABELS, formatPeso, formatSqm, homeSpecs, parkingSpecs } from './marketUtils';
import { ZONING } from '../land/landFormat';

/** Public listings give photo URLs as strings; the carousel takes { url }. */
export const asPhotos = (photos = []) => photos.map((url, index) => ({ _id: `${index}`, url }));

/** Land asks a rate per sqm a month; shows the rate and the monthly total for the whole parcel. */
export function landPrice(land) {
  if (!land?.askingRate) return { main: 'Ask for price', note: '' };
  return { main: `${formatPeso(land.askingRate)} / sqm a month`, note: land.areaSqm ? `about ${formatPeso(land.askingRate * land.areaSqm)} a month` : '' };
}

function PlaceCard({ kind, item, badge, title, line2, price, note }) {
  const market = useMarket();
  const bookmarked = market.isBookmarked(kind, item.id);
  const open = () => ({ home: market.openHome, land: market.openLand, parking: market.openParking }[kind])(item);
  const titleId = `market-${kind}-${item.id}`;
  return (
    <article className="group relative" aria-labelledby={titleId}>
      <div className="relative">
        <PhotoCarousel photos={asPhotos(item.photos)} alt={item.headline} aspect="aspect-[4/3]" width={720} onOpen={open} />
        <span className="badge pointer-events-none absolute left-3 top-3 z-20 border-line bg-surface/95 text-ink-strong">{badge}</span>
        <button
          type="button"
          onClick={() => market.toggleBookmark(kind, { _id: item.id, title: item.headline, author: { name: item.listedBy } })}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? `Remove ${item.headline} from bookmarks` : `Bookmark ${item.headline}`}
          className="absolute right-2 top-2 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface/95 text-ink-strong shadow-[var(--shadow-card)] transition-transform hover:scale-105 active:scale-95"
        >
          {bookmarked ? <BookmarkCheck className="h-5 w-5 fill-current" /> : <Bookmark className="h-5 w-5" />}
        </button>
      </div>
      <button type="button" onClick={open} className="mt-2.5 block w-full rounded-md text-left">
        <h3 id={titleId} className="truncate font-semibold text-ink-strong group-hover:underline">{title}</h3>
        <p className="truncate text-sm text-ink-muted">{line2}</p>
        <p className="mt-0.5 truncate text-sm text-ink">
          <span className="font-semibold text-ink-strong">{price}</span>
          {note && <span className="text-ink-muted"> · {note}</span>}
        </p>
      </button>
    </article>
  );
}

/** A vacant unit the landlord published for rent. Disappears once a tenant moves in. */
export function HomeCard({ home }) {
  return (
    <PlaceCard
      kind="home"
      item={home}
      badge={HOME_TYPE_LABELS[home.homeType] || 'For rent'}
      title={<>{home.headline} <span className="font-normal text-ink-muted">• {home.city}</span></>}
      line2={homeSpecs(home)}
      price={<>{formatPeso(home.monthlyRent)} <span className="font-normal text-ink">/ month</span></>}
      note={home.listedBy}
    />
  );
}

/** A land parcel offered for lease. */
export function LandCard({ land }) {
  const price = landPrice(land);
  return (
    <PlaceCard
      kind="land"
      item={land}
      badge="Land"
      title={<>{land.headline} <span className="font-normal text-ink-muted">• {[land.city, land.province].filter(Boolean).join(', ')}</span></>}
      line2={[formatSqm(land.areaSqm), ZONING[land.zoning]].filter(Boolean).join(' • ')}
      price={price.main}
      note={price.note}
    />
  );
}

/** A parking slot for rent by the month. Leaves the Market once the host marks it rented. */
export function ParkingCard({ space }) {
  const item = { ...space, id: space._id, headline: space.title, photos: (space.media || []).map((photo) => photo.url), listedBy: space.host?.company || space.host?.name };
  return (
    <PlaceCard
      kind="parking"
      item={item}
      badge="Parking"
      title={<>{space.title} <span className="font-normal text-ink-muted">• {space.location}</span></>}
      line2={parkingSpecs(space)}
      price={<>{formatPeso(space.monthlyRate)} <span className="font-normal text-ink">/ month</span></>}
      note={space.status === 'rented' ? 'Rented' : item.listedBy}
    />
  );
}
