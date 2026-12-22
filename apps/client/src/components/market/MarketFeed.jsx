import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, Newspaper, RefreshCw, Search, X } from 'lucide-react';
import { useMarket } from './MarketContext';
import { MarketPostCard } from './MarketPostCard';
import { Avatar, EmptyState, Segmented } from './MarketUI';

function PostSkeleton() {
  return (
    <div className="card space-y-3 p-5" aria-hidden="true">
      <div className="flex items-center gap-3">
        <div className="h-10 w-10 animate-pulse rounded-full bg-surface-hover" />
        <div className="space-y-2">
          <div className="h-3 w-32 animate-pulse rounded bg-surface-hover" />
          <div className="h-3 w-16 animate-pulse rounded bg-surface-hover" />
        </div>
      </div>
      <div className="h-4 w-3/4 animate-pulse rounded bg-surface-hover" />
      <div className="aspect-[16/10] w-full animate-pulse rounded-xl bg-surface-hover" />
    </div>
  );
}

/** "Share a listing…" trigger at the top of the feed; hosts only. */
function ComposerTrigger() {
  const market = useMarket();
  const name = [market.user?.firstName, market.user?.lastName].filter(Boolean).join(' ');
  return (
    <div className="card flex items-center gap-3 p-3 sm:p-4">
      <Avatar name={name} src={market.user?.avatarUrl} />
      <button
        type="button"
        onClick={() => market.openComposer({ kind: 'post' })}
        className="h-11 flex-1 rounded-full border border-line bg-surface-hover px-4 text-left text-sm text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
      >
        Share a listing or update…
      </button>
      <button type="button" onClick={() => market.openComposer({ kind: 'post' })} className="btn btn-ghost btn-icon h-11 w-11" aria-label="Create a post with photos">
        <ImagePlus className="h-5 w-5" />
      </button>
    </div>
  );
}

/** What the current sort shows; For you says when it is still learning. */
function feedSubtitle(feed, market) {
  if (feed.q.trim()) return feed.sort === 'new' ? `Newest posts matching “${feed.q.trim()}”.` : `Posts matching “${feed.q.trim()}”, most upvoted first.`;
  if (feed.sort === 'new') return 'Newest posts first.';
  if (feed.sort === 'top') return 'Most upvoted first.';
  if (!feed.loaded || feed.personalized) return 'Picked for you from what you save, vote on, open and ask about.';
  return market.isMember
    ? 'Popular posts for now. Save, vote on or open posts and this becomes yours.'
    : 'Popular posts. Sign in and the feed learns what you like.';
}

/** Search posts by title, description, location or size, like a Facebook or Reddit search bar. */
function FeedSearch() {
  const market = useMarket();
  const [text, setText] = useState(market.feed.q);
  const searchRef = useRef(market.setFeedSearch);
  useEffect(() => { searchRef.current = market.setFeedSearch; });
  useEffect(() => {
    const timer = setTimeout(() => searchRef.current(text), 350);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <form role="search" onSubmit={(event) => { event.preventDefault(); market.setFeedSearch(text); }} className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      <input
        type="search"
        value={text}
        maxLength={100}
        onChange={(event) => setText(event.target.value)}
        aria-label="Search posts"
        placeholder="Search posts: a place, “studio”, “for lease”…"
        className="h-11 w-full rounded-full border pl-11 pr-11 text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button type="button" onClick={() => { setText(''); market.setFeedSearch(''); }} aria-label="Clear search" className="btn btn-ghost btn-icon absolute right-1 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full">
          <X className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}

export function MarketFeed() {
  const market = useMarket();
  const { feed } = market;
  const sentinelRef = useRef(null);
  const loadMoreRef = useRef(market.loadMoreFeed);
  useEffect(() => { loadMoreRef.current = market.loadMoreFeed; });

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
    }, { rootMargin: '600px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const posts = feed.items;
  const firstLoad = feed.loading && !posts.length;
  const searching = Boolean(feed.q.trim());

  return (
    <section aria-labelledby="market-feed-heading" className="w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="market-feed-heading" className="text-xl font-semibold tracking-tight text-ink-strong">Feed</h1>
          <p className="text-sm text-ink-muted">{feedSubtitle(feed, market)}</p>
        </div>
        <Segmented label="Sort posts" value={feed.sort} onChange={market.setFeedSort} options={[{ value: 'foryou', label: 'For you' }, { value: 'new', label: 'New' }, { value: 'top', label: 'Top' }]} />
      </div>

      <FeedSearch />

      {market.isHost && !searching && <ComposerTrigger />}

      {posts.map((post) => <MarketPostCard key={post._id} post={post} />)}

      {firstLoad && <><PostSkeleton /><PostSkeleton /></>}

      {feed.error && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
          <p className="text-sm text-danger-ink">{feed.error}</p>
          <button type="button" onClick={() => market.reloadFeed()} className="btn btn-secondary btn-sm"><RefreshCw className="h-4 w-4" /> Try again</button>
        </div>
      )}

      {!feed.loading && !feed.error && feed.loaded && !posts.length && searching && (
        <div className="card">
          <EmptyState icon={Search} title="No posts match">
            Try fewer words, or a city or street name.
          </EmptyState>
        </div>
      )}

      {!feed.loading && !feed.error && feed.loaded && !posts.length && !searching && (
        <div className="card">
          <EmptyState
            icon={Newspaper}
            title="No posts yet"
            action={market.isHost ? <button type="button" onClick={() => market.openComposer({ kind: 'post' })} className="btn btn-brand btn-sm">Create the first post</button> : null}
          >
            {market.isHost ? 'Share a listing for rent, lease or sale.' : 'Hosts haven’t posted anything yet. Check Quick Stays in the meantime.'}
          </EmptyState>
        </div>
      )}

      <div ref={sentinelRef} aria-hidden="true" className="h-px" />

      {feed.loading && posts.length > 0 && <PostSkeleton />}
      {feed.nextCursor && !feed.loading && !feed.error && (
        <div className="flex justify-center">
          <button type="button" onClick={() => market.loadMoreFeed()} className="btn btn-secondary btn-sm">Load more posts</button>
        </div>
      )}
      {!feed.nextCursor && feed.loaded && posts.length > 0 && <p className="py-4 text-center text-sm text-ink-muted">You’re all caught up.</p>}
    </section>
  );
}
