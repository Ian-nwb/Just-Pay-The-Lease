import React from 'react';
import { Bookmark, MessageCircle, X } from 'lucide-react';
import { useMarket } from './MarketContext';
import { BookmarksListingsPanel } from './BookmarksListingsPanel';
import { MarketChatPanel } from './MarketChatPanel';
import { MarketModal } from './MarketUI';

/** Desktop right column (~25%): Bookmarks / My Listings on top, inquiry chat below, sticky to the viewport. */
export function RightSidePanel() {
  return (
    <aside aria-label="Bookmarks and messages" className="sticky top-20 flex h-[calc(100dvh-6rem)] min-h-[32rem] flex-col gap-4">
      <BookmarksListingsPanel className="flex-1" />
      <MarketChatPanel className="flex-1" />
    </aside>
  );
}

/** Below 1024px: a bottom dock opens Bookmarks and Messages as sheets. */
export function MobileMarketDock({ sheet, onOpen, onClose }) {
  const market = useMarket();
  const unread = market.chat.unreadTotal;
  const savedLabel = market.isHost ? 'Saved & listings' : 'Bookmarks';
  return (
    <>
      <nav aria-label="Bookmarks and messages" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-2 border-t border-line bg-surface/95 backdrop-blur-sm" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <button type="button" onClick={() => onOpen('saved')} className="flex h-14 items-center justify-center gap-2 text-sm font-medium text-ink hover:bg-surface-hover">
          <Bookmark className="h-5 w-5" aria-hidden="true" /> {savedLabel}
        </button>
        <button type="button" onClick={() => onOpen('messages')} className="flex h-14 items-center justify-center gap-2 border-l border-line text-sm font-medium text-ink hover:bg-surface-hover">
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> Messages
          {unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-cta-fill px-1.5 text-xs font-semibold text-white">{unread}<span className="sr-only"> unread</span></span>}
        </button>
      </nav>
      {sheet && (
        <MarketModal open onClose={onClose} labelledBy={sheet === 'saved' ? 'market-saved-heading' : 'market-chat-heading'} size="lg" className="h-[88dvh] sm:h-[80vh]">
          <div className="flex items-center justify-end px-2 pt-2">
            <span className="mx-auto h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon h-10 w-10"><X className="h-5 w-5" /></button>
          </div>
          {sheet === 'saved'
            ? <BookmarksListingsPanel className="flex-1 rounded-none border-0 shadow-none" />
            : <MarketChatPanel className="flex-1 rounded-none border-0 shadow-none" />}
        </MarketModal>
      )}
    </>
  );
}
