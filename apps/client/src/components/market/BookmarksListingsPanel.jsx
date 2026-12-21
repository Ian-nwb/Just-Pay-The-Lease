import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowBigUp, Bookmark, BookmarkX, Building2, Car, Hotel, LogIn, Newspaper, Plus } from 'lucide-react';
import { useMarket } from './MarketContext';
import { EmptyState, Segmented, Spinner } from './MarketUI';
import { LISTING_TYPE_LABELS, STAY_TYPE_LABELS, formatCompact, formatDate } from './marketUtils';

const FADE = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.18, ease: 'easeOut' } };

/** One saved item: author, title and date added, nothing else. Click opens the detail modal. */
function BookmarkRow({ bookmark }) {
  const market = useMarket();
  const open = () => ({
    stay: () => market.openStay(bookmark.targetId),
    home: () => market.openHome(bookmark.targetId),
    land: () => market.openLand(bookmark.targetId),
    parking: () => market.openParking(bookmark.targetId),
  }[bookmark.targetType] || (() => market.openPost(bookmark.targetId)))();
  return (
    <li className="group relative">
      <button type="button" onClick={open} className="block w-full rounded-lg px-3 py-2.5 pr-11 text-left transition-colors hover:bg-surface-hover">
        <span className="block truncate text-xs text-ink-muted">{bookmark.authorName}</span>
        <span className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug text-ink-strong">{bookmark.title}</span>
        <span className="mt-0.5 block text-xs text-ink-muted">
          Added {formatDate(bookmark.createdAt)}
          {bookmark.targetType === 'stay' && <span> · {STAY_TYPE_LABELS[bookmark.stayType] || 'Stay'}</span>}
          {bookmark.targetType === 'home' && <span> · For rent</span>}
          {bookmark.targetType === 'land' && <span> · Land</span>}
          {bookmark.targetType === 'parking' && <span> · Parking</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => market.toggleBookmark(bookmark.targetType, { _id: bookmark.targetId, title: bookmark.title })}
        aria-label={`Remove ${bookmark.title} from bookmarks`}
        className="absolute right-1.5 top-2 flex h-9 w-9 items-center justify-center rounded-full text-ink-muted opacity-0 transition-opacity hover:bg-surface hover:text-ink-strong focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <BookmarkX className="h-4 w-4" />
      </button>
    </li>
  );
}

function BookmarksView() {
  const market = useMarket();
  if (market.bookmarksLoading && !market.bookmarks.length) return <div className="p-4"><Spinner label="Loading bookmarks" /></div>;
  if (!market.bookmarks.length) {
    return (
      <EmptyState icon={Bookmark} title="Nothing saved yet">
        Tap Bookmark on a post or stay to keep it here.
      </EmptyState>
    );
  }
  return <ul className="space-y-0.5 p-1.5">{market.bookmarks.map((bookmark) => <BookmarkRow key={bookmark._id} bookmark={bookmark} />)}</ul>;
}

function ListingsView() {
  const market = useMarket();
  const { myPosts, myStays, myParking = [], listingsLoading } = market;
  if (listingsLoading && !myPosts.length && !myStays.length && !myParking.length) return <div className="p-4"><Spinner label="Loading your listings" /></div>;
  if (!myPosts.length && !myStays.length && !myParking.length) {
    return (
      <EmptyState icon={Building2} title="You haven’t listed anything">
        Post a rental, lease or sale to the feed, or list a condo or hotel room in Quick Stays.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-3 p-1.5">
      {myStays.length > 0 && (
        <section aria-label="Your Quick Stays">
          <h3 className="px-3 pb-1 pt-1.5 text-xs font-semibold text-ink-muted">Quick Stays</h3>
          <ul className="space-y-0.5">
            {myStays.map((stay) => (
              <li key={stay._id}>
                <button type="button" onClick={() => market.openStay(stay)} className="block w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-hover">
                  <span className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-medium leading-snug text-ink-strong">{stay.title}</span>
                    {stay.pendingRequestCount > 0 && <span className="badge badge-warning shrink-0">{stay.pendingRequestCount} pending</span>}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                    <Hotel className="h-3.5 w-3.5" aria-hidden="true" />
                    {STAY_TYPE_LABELS[stay.stayType]} · {formatDate(stay.createdAt)}
                    {stay.status === 'paused' && <span className="text-warning-ink"> · Paused</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {myParking.length > 0 && (
        <section aria-label="Your parking spaces">
          <h3 className="px-3 pb-1 pt-1.5 text-xs font-semibold text-ink-muted">Parking</h3>
          <ul className="space-y-0.5">
            {myParking.map((space) => (
              <li key={space._id}>
                <button type="button" onClick={() => market.openParking(space)} className="block w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-hover">
                  <span className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-medium leading-snug text-ink-strong">{space.title}</span>
                    <span className={`badge shrink-0 ${space.status === 'rented' ? 'badge-neutral' : 'badge-success'}`}>{space.status === 'rented' ? 'Rented' : 'Available'}</span>
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted"><Car className="h-3.5 w-3.5" aria-hidden="true" />{space.label ? `Slot ${space.label} · ` : ''}{formatDate(space.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {myPosts.length > 0 && (
        <section aria-label="Your feed posts">
          <h3 className="px-3 pb-1 pt-1.5 text-xs font-semibold text-ink-muted">Feed posts</h3>
          <ul className="space-y-0.5">
            {myPosts.map((post) => (
              <li key={post._id}>
                <button type="button" onClick={() => market.openPost(post)} className="block w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-hover">
                  <span className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-medium leading-snug text-ink-strong">{post.title}</span>
                    {post.listingType && <span className="badge badge-info shrink-0">{LISTING_TYPE_LABELS[post.listingType]}</span>}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                    <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                    {formatDate(post.createdAt)} ·
                    <ArrowBigUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">{formatCompact(post.score)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function BookmarksListingsPanel({ className = '' }) {
  const market = useMarket();
  const [view, setView] = useState('bookmarks');
  // Property managers have no bookmarks of their own: they see their landlord's listings.
  const listingsOnly = market.isHost && !market.isMember;
  const showingListings = market.isHost && (listingsOnly || view === 'listings');

  return (
    <section aria-labelledby="market-saved-heading" className={`card flex min-h-0 flex-col overflow-hidden ${className}`}>
      <header className="flex min-h-[3.25rem] items-center justify-between gap-2 border-b border-line px-4 py-2">
        {market.isHost ? (
          <>
            <h2 id="market-saved-heading" className={listingsOnly ? 'font-semibold text-ink-strong' : 'sr-only'}>{listingsOnly ? 'Landlord’s listings' : showingListings ? 'My Listings' : 'Bookmarks'}</h2>
            {!listingsOnly && <Segmented label="Show" value={view} onChange={setView} options={[{ value: 'bookmarks', label: 'Bookmarks' }, { value: 'listings', label: 'My Listings' }]} />}
            {showingListings && (
              <div className="flex gap-1">
                <button type="button" onClick={() => market.openComposer({ kind: 'post' })} className="btn btn-ghost btn-sm h-9 px-2" title="New feed post"><Plus className="h-4 w-4" /> Post</button>
                <button type="button" onClick={() => market.openComposer({ kind: 'stay' })} className="btn btn-ghost btn-sm h-9 px-2" title="New Quick Stay"><Plus className="h-4 w-4" /> Stay</button>
                <button type="button" onClick={() => market.openComposer({ kind: 'parking' })} className="btn btn-ghost btn-sm h-9 px-2" title="New parking space"><Plus className="h-4 w-4" /> Parking</button>
              </div>
            )}
          </>
        ) : (
          <h2 id="market-saved-heading" className="flex items-center gap-2 font-semibold text-ink-strong">
            <Bookmark className="h-4 w-4" aria-hidden="true" /> Bookmarks
          </h2>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {!market.isAuthenticated ? (
          <EmptyState
            icon={Bookmark}
            title="Save posts and stays"
            action={<button type="button" onClick={() => market.openAuth()} className="btn btn-brand btn-sm"><LogIn className="h-4 w-4" /> Sign in</button>}
          >
            Sign in to bookmark listings and find them here later.
          </EmptyState>
        ) : !market.isMember && !market.isHost ? (
          <EmptyState icon={Bookmark} title="Browsing only">Bookmarks are for tenant, landlord and company accounts.</EmptyState>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={showingListings ? 'listings' : 'bookmarks'} {...FADE}>
              {showingListings ? <ListingsView /> : <BookmarksView />}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
