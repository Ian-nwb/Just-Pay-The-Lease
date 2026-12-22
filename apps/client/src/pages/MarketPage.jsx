import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTheme } from '../hooks/useTheme';
import { marketApi } from '../services/marketApi';
import { MARKET_MEMBER_ROLES, canHostOnMarket } from '../utils/roles';
import { MarketContext } from '../components/market/MarketContext';
import { MarketNavbar } from '../components/market/MarketNavbar';
import { QuickStaysGrid } from '../components/market/QuickStaysGrid';
import { MarketFeed } from '../components/market/MarketFeed';
import { RightSidePanel, MobileMarketDock } from '../components/market/RightSidePanel';
import { PostDetailModal } from '../components/market/PostDetailModal';
import { StayDetailModal } from '../components/market/StayDetailModal';
import { PlaceDetailModal } from '../components/market/PlaceDetailModal';
import { ParkingDetailModal } from '../components/market/ParkingDetailModal';
import { CreateParkingModal } from '../components/market/CreateParkingModal';
import { CreatePostModal } from '../components/market/CreatePostModal';
import { CreateStayModal } from '../components/market/CreateStayModal';
import { AutoReplySettingsModal } from '../components/market/AutoReplySettingsModal';
import { MyBookingsModal } from '../components/market/MyBookingsModal';
import { AuthGateModal } from '../components/market/AuthGateModal';
import { ConfirmDialog } from '../components/market/MarketUI';
import { useMarketChat } from '../components/market/useMarketChat';
import { EMPTY_STAY_SEARCH, clearPendingAction, hidePost as rememberHiddenPost, readHiddenPosts, savePendingAction, takePendingAction } from '../components/market/marketUtils';

const DESKTOP_QUERY = '(min-width: 1024px)';
const keyOf = (type, id) => `${type}:${id}`;
const idOf = (item) => String(typeof item === 'object' && item ? item._id : item);
const placeIdOf = (item) => String(typeof item === 'object' && item ? item.id || item._id : item);

function initialTab() {
  return new URLSearchParams(window.location.search).get('tab') === 'feed' ? 'feed' : 'stays';
}

/**
 * JPTL Market (/market): Quick Stays and the Feed on the left (~75%), Bookmarks / My Listings
 * and inquiry chat on the right (~25%). Public for guests; member actions open the sign-in
 * modal and are replayed once the guest signs in. See docs/modules/market.md.
 */
export function MarketPage({ onNavigate = () => {} }) {
  const { user, isAuthenticated, logout } = useAuth();
  const toast = useToast();
  const { theme, toggleTheme } = useTheme();
  const role = isAuthenticated ? user?.role : null;
  // Members (tenants, landlords, companies) save, vote and ask; hosts (landlords, companies and
  // property managers for their landlord) list and answer. Technicians and superadmin browse.
  const isMember = MARKET_MEMBER_ROLES.includes(role);
  const isHost = isAuthenticated && canHostOnMarket(user);
  const isPropertyManager = isHost && role === 'staff';
  const isTenant = role === 'tenant';
  // Renters and landlords can book stays (the server refuses a host's own stay).
  const canBook = role === 'tenant' || role === 'landlord';
  // Reloads everything when the account or its active role changes (switching renter ↔ host).
  const viewerKey = isAuthenticated ? `${user?.id || user?._id || 'member'}:${user?.role}` : 'guest';

  useEffect(() => {
    const previous = document.title;
    document.title = 'Market · JPTL';
    return () => { document.title = previous; };
  }, []);

  /* ── Layout ───────────────────────────────────────────────────────────── */
  const [tab, setTab] = useState(initialTab);
  const changeTab = (next) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}`);
    window.scrollTo({ top: 0 });
  };

  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP_QUERY).matches);
  const isDesktopRef = useRef(isDesktop);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = (event) => { setIsDesktop(event.matches); isDesktopRef.current = event.matches; };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  const [mobileSheet, setMobileSheet] = useState(null);
  useEffect(() => { if (isDesktop) setMobileSheet(null); }, [isDesktop]);

  /* ── Modals ───────────────────────────────────────────────────────────── */
  const [postRequest, setPostRequest] = useState(null);
  // /market?stay=<id> opens that stay (the landing page links here).
  const [stayRequest, setStayRequest] = useState(() => {
    const id = new URLSearchParams(window.location.search).get('stay');
    return id && /^[a-f0-9]{24}$/i.test(id) ? { id, stay: null } : null;
  });
  const [placeRequest, setPlaceRequest] = useState(null); // a home for rent or land parcel
  const [parkingRequest, setParkingRequest] = useState(null);
  const [parkingVersion, setParkingVersion] = useState(0);
  const [composer, setComposer] = useState(null);
  const [authGate, setAuthGate] = useState(null);
  const [autoReplyOpen, setAutoReplyOpen] = useState(false);
  const [bookingsOpen, setBookingsOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);

  /* ── Chat ─────────────────────────────────────────────────────────────── */
  const chat = useMarketChat({ enabled: isMember || isHost, visible: isDesktop || mobileSheet === 'messages' });
  const [chatFocusToken, setChatFocusToken] = useState(0);

  /* ── Bookmarks ────────────────────────────────────────────────────────── */
  const [bookmarks, setBookmarks] = useState([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarkKeys, setBookmarkKeys] = useState(() => new Set());

  const loadBookmarks = useCallback(async ({ quiet = false } = {}) => {
    if (!isMember) {
      setBookmarks([]);
      setBookmarkKeys(new Set());
      return;
    }
    if (!quiet) setBookmarksLoading(true);
    try {
      const result = await marketApi.listBookmarks();
      const rows = Array.isArray(result) ? result : [];
      setBookmarks(rows);
      setBookmarkKeys((current) => {
        const next = new Set(current);
        rows.forEach((row) => next.add(keyOf(row.targetType, row.targetId)));
        return next;
      });
    } catch {
      // The panel keeps what it had; the next action refreshes it.
    } finally {
      if (!quiet) setBookmarksLoading(false);
    }
  }, [isMember]);

  /** Listings arrive with isBookmarked; remember those so icons are right even past the panel's 200 rows. */
  const noteBookmarks = useCallback((type, items = []) => {
    const keys = items.filter((item) => item.isBookmarked).map((item) => keyOf(type, item._id));
    if (!keys.length) return;
    setBookmarkKeys((current) => {
      if (keys.every((key) => current.has(key))) return current;
      const next = new Set(current);
      keys.forEach((key) => next.add(key));
      return next;
    });
  }, []);

  const isBookmarked = (type, id) => bookmarkKeys.has(keyOf(type, id));

  /** Sets a bookmark without the sign-in gate (used directly and when replaying). */
  const setBookmarkState = async (type, id, desired, item = null) => {
    const key = keyOf(type, id);
    setBookmarkKeys((current) => {
      const next = new Set(current);
      if (desired) next.add(key); else next.delete(key);
      return next;
    });
    if (desired && item) {
      setBookmarks((list) => (list.some((row) => keyOf(row.targetType, row.targetId) === key) ? list : [{
        _id: `pending-${key}`,
        targetType: type,
        targetId: id,
        title: item.title,
        authorName: item.author?.name || item.host?.name || '',
        stayType: item.stayType,
        createdAt: new Date().toISOString(),
      }, ...list]));
    }
    if (!desired) setBookmarks((list) => list.filter((row) => keyOf(row.targetType, row.targetId) !== key));
    try {
      await marketApi.setBookmark(type, id, desired);
      if (desired && !isDesktopRef.current) toast.success('Saved to your bookmarks.');
    } catch (error) {
      setBookmarkKeys((current) => {
        const next = new Set(current);
        if (desired) next.delete(key); else next.add(key);
        return next;
      });
      toast.error(error.message || 'Could not update your bookmarks.');
    }
    loadBookmarks({ quiet: true });
  };

  /* ── My Listings (hosts) ──────────────────────────────────────────────── */
  const [myPosts, setMyPosts] = useState([]);
  const [myStays, setMyStays] = useState([]);
  const [myParking, setMyParking] = useState([]);
  const [listingsLoading, setListingsLoading] = useState(false);

  const refreshListings = useCallback(async () => {
    if (!isHost) {
      setMyPosts([]);
      setMyStays([]);
      setMyParking([]);
      return;
    }
    setListingsLoading(true);
    try {
      const [posts, stays, parking] = await Promise.all([marketApi.listMyPosts(), marketApi.listMyStays(), marketApi.listMyParking()]);
      setMyPosts(Array.isArray(posts) ? posts : []);
      setMyStays(Array.isArray(stays) ? stays : []);
      setMyParking(Array.isArray(parking) ? parking : []);
    } catch {
      // Keep the current lists; they refresh after the next change.
    } finally {
      setListingsLoading(false);
    }
  }, [isHost]);

  /* ── Feed ─────────────────────────────────────────────────────────────── */
  const [feed, setFeed] = useState({ items: [], nextCursor: null, loading: false, error: '', sort: 'foryou', q: '', personalized: false, loaded: false });
  const feedRef = useRef(feed);
  useEffect(() => { feedRef.current = feed; });
  const feedRequestRef = useRef(0);
  const hiddenRef = useRef(readHiddenPosts());
  const [postOverrides, setPostOverrides] = useState({});
  const [postsVersion, setPostsVersion] = useState(0);

  const loadFeed = useCallback(async ({ reset = false, sort, q } = {}) => {
    const current = feedRef.current;
    const nextSort = sort || current.sort;
    const nextQ = q ?? current.q;
    if (!reset && (current.loading || !current.nextCursor)) return;
    const requestId = ++feedRequestRef.current;
    setFeed((state) => ({ ...state, sort: nextSort, q: nextQ, loading: true, error: '', ...(reset ? { items: [], nextCursor: null } : {}) }));
    try {
      const page = await marketApi.listPosts({ sort: nextSort, q: nextQ.trim() || undefined, cursor: reset ? undefined : current.nextCursor });
      if (requestId !== feedRequestRef.current) return;
      const items = Array.isArray(page?.items) ? page.items : [];
      noteBookmarks('post', items);
      const visible = items.filter((post) => !hiddenRef.current.has(String(post._id)));
      setFeed((state) => ({
        ...state,
        items: reset ? visible : [...state.items, ...visible.filter((post) => !state.items.some((existing) => existing._id === post._id))],
        nextCursor: page?.nextCursor || null,
        personalized: reset ? Boolean(page?.personalized) : state.personalized,
        loading: false,
        loaded: true,
      }));
    } catch (error) {
      if (requestId !== feedRequestRef.current) return;
      setFeed((state) => ({ ...state, loading: false, loaded: true, error: error.message || 'Could not load the feed.' }));
    }
  }, [noteBookmarks]);

  const patchPost = (id, patch) => {
    const apply = (post) => (post._id === id ? { ...post, ...patch } : post);
    setFeed((state) => ({ ...state, items: state.items.map(apply) }));
    setMyPosts((list) => list.map(apply));
    setPostOverrides((overrides) => ({ ...overrides, [id]: { ...(overrides[id] || {}), ...patch } }));
  };

  const removePost = (id) => {
    setFeed((state) => ({ ...state, items: state.items.filter((post) => post._id !== id) }));
    setMyPosts((list) => list.filter((post) => post._id !== id));
    setPostRequest((request) => (request?.id === id ? null : request));
  };

  /** The counters after the caller's vote changes to `value`, for an optimistic update. */
  const applyVote = (post, value) => {
    const previous = post.userVote || 0;
    const up = (value === 1 ? 1 : 0) - (previous === 1 ? 1 : 0);
    const down = (value === -1 ? 1 : 0) - (previous === -1 ? 1 : 0);
    return { userVote: value, upvoteCount: (post.upvoteCount || 0) + up, downvoteCount: (post.downvoteCount || 0) + down, score: (post.score || 0) + up - down };
  };

  /* ── Quick Stays ──────────────────────────────────────────────────────── */
  // /market?where=Makati&type=parking opens with that search filled in (the landing page uses it).
  const [staySearch, setStaySearch] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get('type');
    return {
      ...EMPTY_STAY_SEARCH,
      location: (params.get('where') || '').slice(0, 100),
      ...(['all', 'condo', 'hotel', 'home', 'parking', 'land'].includes(type) ? { stayType: type } : {}),
    };
  });
  const [staysVersion, setStaysVersion] = useState(0);
  const refreshStays = () => setStaysVersion((value) => value + 1);

  /** Gate for member actions. Guests get the sign-in modal; the action is saved and replayed after sign-in. */
  const requireMember = (action) => {
    if (!isAuthenticated) {
      savePendingAction(action);
      setAuthGate({ action, mode: 'signin' });
      return false;
    }
    if (!isMember) {
      toast.info(isPropertyManager
        ? 'Saving, voting and asking hosts are for your own tenant or host account. Here you manage your landlord’s listings and messages.'
        : 'This account can browse the Market. Saving, voting and messaging are for tenant, landlord and company accounts.');
      return false;
    }
    return true;
  };

  const openPost = (post) => setPostRequest({ id: idOf(post), post: typeof post === 'object' ? post : null });
  const openStay = (stay, { draft = null, autoSubmit = false } = {}) => setStayRequest({
    id: idOf(stay),
    stay: typeof stay === 'object' ? stay : null,
    draft,
    autoSubmitToken: autoSubmit ? Date.now() : 0,
  });

  const messageAbout = async ({ postId, stayId, homeId, landId, parkingId }, { gated = true } = {}) => {
    if (gated && !requireMember({ type: 'message', postId, stayId, homeId, landId, parkingId })) return;
    try {
      await chat.startConversation({ postId, stayId, homeId, landId, parkingId });
      setPostRequest(null);
      setStayRequest(null);
      setPlaceRequest(null);
      setParkingRequest(null);
      if (!isDesktopRef.current) setMobileSheet('messages');
      setChatFocusToken((value) => value + 1);
    } catch (error) {
      toast.error(error.message || 'Could not open the conversation.');
    }
  };

  const vote = async (post, value) => {
    if (!requireMember({ type: 'vote', targetId: post._id, voteValue: value })) return;
    const before = { userVote: post.userVote || 0, upvoteCount: post.upvoteCount || 0, downvoteCount: post.downvoteCount || 0, score: post.score || 0 };
    patchPost(post._id, applyVote(post, value));
    try {
      const result = await marketApi.votePost(post._id, value);
      patchPost(post._id, { userVote: result.userVote, upvoteCount: result.upvoteCount, downvoteCount: result.downvoteCount, score: result.score });
    } catch (error) {
      patchPost(post._id, before);
      toast.error(error.message || 'Could not save your vote.');
    }
  };

  const toggleBookmark = (type, item) => {
    const id = idOf(item);
    if (!requireMember({ type: 'bookmark', targetType: type, targetId: id })) return;
    setBookmarkState(type, id, !bookmarkKeys.has(keyOf(type, id)), typeof item === 'object' ? item : null);
  };

  const signOut = async () => {
    setPostRequest(null);
    setStayRequest(null);
    setComposer(null);
    setMobileSheet(null);
    await logout();
    toast.success('Signed out. You can keep browsing the Market.');
  };

  /** From the "booking needs a tenant account" prompt: sign out, then sign in or up as a tenant and replay the booking. */
  const switchToTenantAccount = async (action) => {
    await logout();
    savePendingAction(action);
    setAuthGate({ action, mode: 'signup' });
  };

  /* ── Replay after sign-in, then (re)load everything for the new viewer ── */
  const replayRef = useRef(null);
  const loadersRef = useRef(null);
  useEffect(() => {
    replayRef.current = async (action) => {
      if (action.type === 'bookmark' && action.targetId) {
        await setBookmarkState(['stay', 'home', 'land', 'parking'].includes(action.targetType) ? action.targetType : 'post', action.targetId, true);
        toast.success('Saved to your bookmarks.');
      } else if (action.type === 'vote' && action.targetId) {
        const result = await marketApi.votePost(action.targetId, action.voteValue);
        patchPost(action.targetId, { userVote: result.userVote, upvoteCount: result.upvoteCount, downvoteCount: result.downvoteCount, score: result.score });
      } else if (action.type === 'book' && action.stayId) {
        openStay(action.stayId, { draft: action.bookingDraft || null, autoSubmit: true });
      } else if (action.type === 'message' && (action.postId || action.stayId || action.homeId || action.landId || action.parkingId)) {
        await messageAbout({ postId: action.postId, stayId: action.stayId, homeId: action.homeId, landId: action.landId, parkingId: action.parkingId }, { gated: false });
      }
    };
    loadersRef.current = { loadFeed, loadBookmarks, refreshListings };
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const pending = viewerKey !== 'guest' ? takePendingAction() : null;
      if (pending && isMember) {
        try {
          await replayRef.current(pending);
        } catch (error) {
          toast.error(error.message || 'We couldn’t finish that action. Please try again.');
        }
      }
      if (cancelled) return;
      loadersRef.current.loadFeed({ reset: true });
      loadersRef.current.loadBookmarks();
      loadersRef.current.refreshListings();
    })();
    return () => { cancelled = true; };
    // Runs only when the signed-in account changes (sign-in from the modal, sign-out, switching accounts).
  }, [viewerKey]);

  const market = {
    user, role, isAuthenticated, isMember, isHost, isPropertyManager, isTenant, canBook, viewerKey, toast,
    navigate: onNavigate,
    requireMember,
    openAuth: ({ mode = 'signin' } = {}) => { clearPendingAction(); setAuthGate({ action: null, mode }); },
    signOut,
    switchToTenantAccount,
    // Bookmarks
    bookmarks, bookmarksLoading, isBookmarked, toggleBookmark, noteBookmarks,
    // Listings
    myPosts, myStays, myParking, listingsLoading, refreshListings,
    // Feed
    feed, postOverrides, postsVersion,
    loadMoreFeed: () => loadFeed(),
    reloadFeed: () => loadFeed({ reset: true }),
    setFeedSort: (sort) => { if (sort !== feedRef.current.sort) loadFeed({ reset: true, sort }); },
    setFeedSearch: (q) => { if (q.trim() !== feedRef.current.q.trim()) loadFeed({ reset: true, q }); },
    vote,
    hidePost: (post) => {
      hiddenRef.current = rememberHiddenPost(post._id);
      setFeed((state) => ({ ...state, items: state.items.filter((item) => item._id !== post._id) }));
      toast.info('Post hidden. You won’t see it in your feed on this device.');
    },
    onPostSaved: (post, { created }) => {
      if (created) {
        setFeed((state) => (state.sort === 'new' && !state.q ? { ...state, items: [post, ...state.items] } : state));
        setMyPosts((list) => [post, ...list]);
      } else {
        patchPost(post._id, post);
      }
      setPostsVersion((value) => value + 1);
    },
    confirmDeletePost: (post) => setConfirm({
      title: 'Delete this post?',
      description: 'It will be removed from the feed, from people’s bookmarks and from your listings.',
      confirmText: 'Delete post',
      danger: true,
      onConfirm: async () => {
        await marketApi.deletePost(post._id);
        removePost(post._id);
        loadBookmarks({ quiet: true });
        toast.success('Post deleted.');
      },
    }),
    // Quick Stays
    staySearch, setStaySearch, staysVersion, refreshStays,
    onStaySaved: () => { refreshStays(); refreshListings(); },
    confirmArchiveStay: (stay) => setConfirm({
      title: 'Archive this stay?',
      description: 'It leaves Quick Stays. Pending requests are declined and those guests are notified; approved bookings stay as they are.',
      confirmText: 'Archive stay',
      danger: true,
      onConfirm: async () => {
        const result = await marketApi.archiveStay(stay._id);
        setStayRequest(null);
        refreshStays();
        refreshListings();
        loadBookmarks({ quiet: true });
        toast.success(result.declinedRequests ? `Stay archived. ${result.declinedRequests} pending request${result.declinedRequests === 1 ? ' was' : 's were'} declined.` : 'Stay archived.');
      },
    }),
    // Navigation between views
    openPost, openStay, messageAbout,
    // Rentals and land come from the public listing APIs, which use `id` (or just an id string).
    openHome: (home) => setPlaceRequest({ kind: 'home', id: placeIdOf(home), item: typeof home === 'object' ? home : null }),
    openLand: (land) => setPlaceRequest({ kind: 'land', id: placeIdOf(land), item: typeof land === 'object' ? land : null }),
    openParking: (space) => setParkingRequest({ id: placeIdOf(space), item: typeof space === 'object' && space.monthlyRate ? space : null }),
    // Parking spaces
    parkingVersion,
    onParkingSaved: () => { setParkingVersion((value) => value + 1); refreshListings(); },
    confirmArchiveParking: (space) => setConfirm({
      title: 'Archive this parking space?',
      description: 'It leaves the Market and your listings. Conversations about it stay in your messages.',
      confirmText: 'Archive parking space',
      danger: true,
      onConfirm: async () => {
        await marketApi.archiveParking(space._id);
        setParkingRequest(null);
        setParkingVersion((value) => value + 1);
        refreshListings();
        loadBookmarks({ quiet: true });
        toast.success('Parking space archived.');
      },
    }),
    openComposer: ({ kind, item = null }) => {
      setPostRequest(null);
      setStayRequest(null);
      setParkingRequest(null);
      setComposer({ kind, item });
    },
    openAutoReply: () => setAutoReplyOpen(true),
    openMyBookings: () => setBookingsOpen(true),
    // Chat
    chat, chatFocusToken,
  };

  return (
    <MarketContext.Provider value={market}>
      <div className="min-h-screen bg-app text-ink">
        <a href="#market-main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[90] focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow">
          Skip to listings
        </a>
        <MarketNavbar tab={tab} onTabChange={changeTab} theme={theme} onToggleTheme={toggleTheme} />

        <div className="mx-auto max-w-[1440px] px-3 pb-28 pt-5 sm:px-6 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(320px,1fr)] lg:gap-6 lg:pb-10">
          <main id="market-main" role="tabpanel" aria-label={tab === 'feed' ? 'Feed' : 'Quick Stays'} className="min-w-0">
            <div hidden={tab !== 'stays'}><QuickStaysGrid /></div>
            <div hidden={tab !== 'feed'}><MarketFeed /></div>
          </main>
          {isDesktop && <RightSidePanel />}
        </div>

        {!isDesktop && <MobileMarketDock sheet={mobileSheet} onOpen={setMobileSheet} onClose={() => setMobileSheet(null)} />}

        {postRequest && <PostDetailModal key={postRequest.id} request={postRequest} onClose={() => setPostRequest(null)} />}
        {stayRequest && <StayDetailModal key={stayRequest.id} request={stayRequest} onClose={() => setStayRequest(null)} />}
        {parkingRequest && <ParkingDetailModal key={parkingRequest.id} request={parkingRequest} onClose={() => setParkingRequest(null)} />}
        {placeRequest && <PlaceDetailModal key={`${placeRequest.kind}:${placeRequest.id}`} request={placeRequest} onClose={() => setPlaceRequest(null)} />}
        {composer?.kind === 'post' && <CreatePostModal post={composer.item} onClose={() => setComposer(null)} />}
        {composer?.kind === 'stay' && <CreateStayModal stay={composer.item} onClose={() => setComposer(null)} />}
        {composer?.kind === 'parking' && <CreateParkingModal space={composer.item} onClose={() => setComposer(null)} />}
        {autoReplyOpen && <AutoReplySettingsModal onClose={() => setAutoReplyOpen(false)} />}
        {bookingsOpen && <MyBookingsModal onClose={() => setBookingsOpen(false)} />}
        {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        {authGate && (
          <AuthGateModal
            action={authGate.action}
            initialMode={authGate.mode}
            onNavigate={onNavigate}
            onClose={() => { clearPendingAction(); setAuthGate(null); }}
            onAuthenticated={() => setAuthGate(null)}
          />
        )}
      </div>
    </MarketContext.Provider>
  );
}
