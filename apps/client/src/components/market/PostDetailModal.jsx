import React, { useEffect, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useMarket } from './MarketContext';
import { Avatar, EmptyState, MarketModal, ModalHeader, PhotoCarousel, Spinner, VerifiedBadge } from './MarketUI';
import { PostActions, PostMeta } from './MarketPostCard';
import { LISTING_TYPE_LABELS, formatDate, formatRelative } from './marketUtils';
import { marketApi } from '../../services/marketApi';

/** Full post: all photos and text, votes, bookmark, message; edit/delete for the author. */
export function PostDetailModal({ request, onClose }) {
  const market = useMarket();
  const [loaded, setLoaded] = useState(request.post || null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    marketApi.getPost(request.id)
      .then((data) => { if (!cancelled) setLoaded(data); })
      .catch((loadError) => { if (!cancelled) setError(loadError.message || 'Could not load this post.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [request.id, market.viewerKey, market.postsVersion]);

  const post = loaded ? { ...loaded, ...(market.postOverrides[loaded._id] || {}) } : null;

  return (
    <MarketModal open onClose={onClose} labelledBy="post-detail-title" size="lg">
      <ModalHeader
        id="post-detail-title"
        title={post?.title || 'Post'}
        subtitle={post ? `${post.author?.name} · ${formatRelative(post.createdAt)}` : ''}
        onClose={onClose}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {!post && loading && <div className="p-10 text-center"><Spinner label="Loading post" /></div>}
        {!post && error && <EmptyState title="This post isn’t available">{error}</EmptyState>}
        {post && (
          <div className="space-y-4 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <Avatar name={post.author?.name} src={post.author?.avatarUrl} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-strong">
                  {post.author?.name}<VerifiedBadge host={post.author} />
                  <span className="font-normal text-ink-muted"> · {post.author?.company || 'Individual host'}</span>
                </p>
                <p className="text-xs text-ink-muted"><time dateTime={post.createdAt}>{formatDate(post.createdAt)}</time></p>
              </div>
              {post.listingType && <span className="badge badge-info">{LISTING_TYPE_LABELS[post.listingType]}</span>}
            </div>

            <PostMeta post={post} />
            {post.media?.length > 0 && <PhotoCarousel photos={post.media} alt={post.title} fit="contain" aspect="aspect-[4/3]" width={1400} />}
            {post.body && <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">{post.body}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <PostActions post={post} />
              {post.isOwner && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => market.openComposer({ kind: 'post', item: post })} className="btn btn-secondary btn-sm">
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                  <button type="button" onClick={() => market.confirmDeletePost(post)} className="btn btn-danger-soft btn-sm">
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              )}
            </div>
            {post.isOwner && (
              <p className="text-xs text-ink-muted">
                {post.upvoteCount} upvote{post.upvoteCount === 1 ? '' : 's'} · {post.downvoteCount} downvote{post.downvoteCount === 1 ? '' : 's'}. Questions about this post arrive in your Messages.
              </p>
            )}
          </div>
        )}
      </div>
    </MarketModal>
  );
}
