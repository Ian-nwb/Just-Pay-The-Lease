import React, { useEffect, useRef, useState } from 'react';
import { ArrowBigDown, ArrowBigUp, Bookmark, BookmarkCheck, EyeOff, MapPin, MessageCircle, MoreHorizontal, Pencil, Phone, Ruler, Sparkles, Trash2 } from 'lucide-react';
import { useMarket } from './MarketContext';
import { Avatar, PhotoCarousel, VerifiedBadge } from './MarketUI';
import { LISTING_TYPE_LABELS, formatCompact, formatRelative } from './marketUtils';

/** Upvote / downvote pill: [ ↑ 2.8K ↓ ]. Clicking the active arrow clears the vote. */
export function VotePill({ post }) {
  const market = useMarket();
  const vote = post.userVote || 0;
  return (
    <div className="inline-flex h-10 items-center rounded-full border border-line bg-surface" role="group" aria-label={`Votes for ${post.title}`}>
      <button
        type="button"
        onClick={() => market.vote(post, vote === 1 ? 0 : 1)}
        aria-label="Upvote"
        aria-pressed={vote === 1}
        className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-surface-hover ${vote === 1 ? 'text-cta-fill' : 'text-ink-muted hover:text-ink-strong'}`}
      >
        <ArrowBigUp className={`h-5 w-5 ${vote === 1 ? 'fill-current' : ''}`} />
      </button>
      <span className="min-w-[2.5ch] px-0.5 text-center text-sm font-semibold tabular-nums text-ink-strong" title={`${post.upvoteCount || 0} up, ${post.downvoteCount || 0} down`}>
        {formatCompact(post.score)}
      </span>
      <button
        type="button"
        onClick={() => market.vote(post, vote === -1 ? 0 : -1)}
        aria-label="Downvote"
        aria-pressed={vote === -1}
        className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-surface-hover ${vote === -1 ? 'text-danger-ink' : 'text-ink-muted hover:text-ink-strong'}`}
      >
        <ArrowBigDown className={`h-5 w-5 ${vote === -1 ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
}

/** Location, size and contact pills; each appears only when the author filled it in. */
export function PostMeta({ post, className = '' }) {
  const items = [
    post.location && { icon: MapPin, label: post.location, name: 'Location' },
    post.size && { icon: Ruler, label: post.size, name: 'Size' },
    post.contactPerson && { icon: Phone, label: post.contactPerson, name: 'Contact' },
  ].filter(Boolean);
  if (!items.length) return null;
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`} aria-label="Listing details">
      {items.map(({ icon: Icon, label, name }) => (
        <li key={name} className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface-hover px-2.5 py-1 text-xs text-ink-soft">
          <Icon className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
          <span className="sr-only">{name}: </span>
          <span className="truncate">{label}</span>
        </li>
      ))}
    </ul>
  );
}

/** "•••" menu: edit/delete for the author, hide for everyone else. */
export function OverflowMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-haspopup="menu" aria-expanded={open} aria-label={label} className="btn btn-ghost btn-icon -mr-2 h-10 w-10">
        <MoreHorizontal className="h-5 w-5" />
      </button>
      {open && (
        <div role="menu" className="card-pop absolute right-0 top-11 z-30 min-w-[11rem] py-1">
          {items.map(({ label: itemLabel, icon: Icon, onSelect, danger }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onSelect(); }}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm hover:bg-surface-hover ${danger ? 'text-danger-ink' : 'text-ink'}`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function postMenuItems(market, post) {
  if (post.isOwner) {
    return [
      { label: 'Edit post', icon: Pencil, onSelect: () => market.openComposer({ kind: 'post', item: post }) },
      { label: 'Delete post', icon: Trash2, danger: true, onSelect: () => market.confirmDeletePost(post) },
    ];
  }
  return [{ label: 'Hide this post', icon: EyeOff, onSelect: () => market.hidePost(post) }];
}

/** Bookmark and Message buttons shared by the card and the post detail view. */
export function PostActions({ post, className = '' }) {
  const market = useMarket();
  const bookmarked = market.isBookmarked('post', post._id);
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <VotePill post={post} />
      <button
        type="button"
        onClick={() => market.toggleBookmark('post', post)}
        aria-pressed={bookmarked}
        className={`btn btn-ghost h-10 rounded-full px-3.5 ${bookmarked ? 'text-ink-strong' : ''}`}
      >
        {bookmarked ? <BookmarkCheck className="h-4 w-4 fill-current" aria-hidden="true" /> : <Bookmark className="h-4 w-4" aria-hidden="true" />}
        <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
      </button>
      {!post.isOwner && (
        <button type="button" onClick={() => market.messageAbout({ postId: post._id })} className="btn btn-ghost h-10 rounded-full px-3.5">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>Message</span>
        </button>
      )}
    </div>
  );
}

export function MarketPostCard({ post }) {
  const market = useMarket();
  const titleId = `market-post-${post._id}`;
  return (
    <article className="card overflow-hidden" aria-labelledby={titleId}>
      <header className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <Avatar name={post.author?.name} src={post.author?.avatarUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink-strong">
            {post.author?.name}<VerifiedBadge host={post.author} />
            <span className="font-normal text-ink-muted"> · {post.author?.company || 'Individual host'}</span>
          </p>
          <p className="flex min-w-0 items-center gap-1 text-xs text-ink-muted">
            <time dateTime={post.createdAt} className="shrink-0">{formatRelative(post.createdAt)}</time>
            {post.reason && (
              <>
                <span aria-hidden="true">·</span>
                <Sparkles className="h-3 w-3 shrink-0 text-cta-fill" aria-hidden="true" />
                <span className="truncate">{post.reason}</span>
              </>
            )}
          </p>
        </div>
        {post.listingType && <span className="badge badge-info mt-1 shrink-0">{LISTING_TYPE_LABELS[post.listingType]}</span>}
        <OverflowMenu label={`More options for ${post.title}`} items={postMenuItems(market, post)} />
      </header>

      <div className="px-4 pt-2.5 sm:px-5">
        <h3 id={titleId} className="text-[17px] font-semibold leading-snug text-ink-strong">
          <button type="button" onClick={() => market.openPost(post)} className="text-left hover:underline focus-visible:underline">
            {post.title}
          </button>
        </h3>
        <PostMeta post={post} className="mt-2" />
        {post.body && <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-ink-soft">{post.body}</p>}
      </div>

      {post.media?.length > 0 && (
        <div className="px-4 pt-3 sm:px-5">
          <PhotoCarousel photos={post.media} alt={post.title} fit="contain" aspect="aspect-[4/3] sm:aspect-[16/10]" width={1100} onOpen={() => market.openPost(post)} />
        </div>
      )}

      <PostActions post={post} className="px-3 py-3 sm:px-4" />
    </article>
  );
}
