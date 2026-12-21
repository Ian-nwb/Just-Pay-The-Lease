import React from 'react';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useMarket } from './MarketContext';
import { PhotoCarousel } from './MarketUI';
import { STAY_TYPE_LABELS, formatPeso, staySpecs } from './marketUtils';

/** Airbnb-style stay card: 4:3 photo carousel, type badge, bookmark, and a three-line footer. */
export function QuickStayCard({ stay, nights = 0 }) {
  const market = useMarket();
  const bookmarked = market.isBookmarked('stay', stay._id);
  const open = () => market.openStay(stay);
  const titleId = `market-stay-${stay._id}`;

  return (
    <article className="group relative" aria-labelledby={titleId}>
      <div className="relative">
        <PhotoCarousel photos={stay.media} alt={stay.title} aspect="aspect-[4/3]" width={720} onOpen={open} />
        <span className="badge pointer-events-none absolute left-3 top-3 z-20 border-line bg-surface/95 text-ink-strong">
          {STAY_TYPE_LABELS[stay.stayType]}
        </span>
        <button
          type="button"
          onClick={() => market.toggleBookmark('stay', stay)}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? `Remove ${stay.title} from bookmarks` : `Bookmark ${stay.title}`}
          className="absolute right-2 top-2 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface/95 text-ink-strong shadow-[var(--shadow-card)] transition-transform hover:scale-105 active:scale-95"
        >
          {bookmarked ? <BookmarkCheck className="h-5 w-5 fill-current" /> : <Bookmark className="h-5 w-5" />}
        </button>
        {stay.status === 'paused' && (
          <span className="badge badge-warning pointer-events-none absolute bottom-3 left-3 z-20">Paused</span>
        )}
      </div>

      <button type="button" onClick={open} className="mt-2.5 block w-full rounded-md text-left">
        <h3 id={titleId} className="truncate font-semibold text-ink-strong group-hover:underline">
          {stay.title} <span className="font-normal text-ink-muted">• {stay.location}</span>
        </h3>
        <p className="truncate text-sm text-ink-muted">{staySpecs(stay)}</p>
        <p className="mt-0.5 text-sm text-ink">
          <span className="font-semibold text-ink-strong">{formatPeso(stay.pricePerNight)}</span> / night
          {nights > 0 && <span className="text-ink-muted"> · {formatPeso(stay.pricePerNight * nights)} for {nights} night{nights === 1 ? '' : 's'}</span>}
        </p>
      </button>
    </article>
  );
}

export function QuickStayCardSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="aspect-[4/3] w-full animate-pulse rounded-xl bg-surface-hover" />
      <div className="mt-3 h-4 w-3/4 animate-pulse rounded bg-surface-hover" />
      <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-surface-hover" />
      <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-surface-hover" />
    </div>
  );
}
