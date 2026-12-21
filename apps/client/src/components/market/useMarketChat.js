import { useCallback, useEffect, useRef, useState } from 'react';
import { marketApi } from '../../services/marketApi';

// Polling budget: the API allows ~300 requests per 15 minutes per IP, shared with everything else.
const THREAD_POLL_MS = 8000;
const LIST_POLL_MS = 30000;
const BACKGROUND_LIST_POLL_MS = 60000;

/** Messages are immutable, so keep the copy already on screen (its signed photo URL stays stable). */
function mergeMessages(existing, incoming) {
  if (!incoming?.length) return existing;
  const byId = new Map(existing.map((message) => [message._id, message]));
  for (const message of incoming) if (!byId.has(message._id)) byId.set(message._id, message);
  return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt) || String(a._id).localeCompare(String(b._id)));
}

function upsertConversation(list, conversation) {
  if (!conversation) return list;
  const rest = list.filter((item) => item._id !== conversation._id);
  return [conversation, ...rest].sort((a, b) => new Date(b.lastMessageAt || b.createdAt || 0) - new Date(a.lastMessageAt || a.createdAt || 0));
}

/**
 * Market inquiry chat state, shared by the desktop side panel and the mobile sheet.
 * `visible` means the chat panel is on screen; a thread is marked read only while it is
 * visible and the browser tab is in the foreground (the unread invariant in the spec).
 */
export function useMarketChat({ enabled, visible }) {
  const [conversations, setConversations] = useState([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadError, setThreadError] = useState('');
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);

  const activeIdRef = useRef(null);
  const lastAtRef = useRef(null);
  const markingRef = useRef(false);

  const reset = useCallback(() => {
    activeIdRef.current = null;
    lastAtRef.current = null;
    setConversations([]);
    setUnreadTotal(0);
    setActiveId(null);
    setActive(null);
    setMessages([]);
    setListError('');
    setThreadError('');
  }, []);

  const refreshList = useCallback(async ({ quiet = false } = {}) => {
    if (!enabled) return;
    if (!quiet) setListLoading(true);
    try {
      const data = await marketApi.listChats();
      setConversations(Array.isArray(data?.conversations) ? data.conversations : []);
      setUnreadTotal(data?.unreadTotal || 0);
      setListError('');
    } catch (error) {
      if (!quiet) setListError(error.message || 'Could not load your messages.');
    } finally {
      if (!quiet) setListLoading(false);
    }
  }, [enabled]);

  const loadThread = useCallback(async (id, { incremental = false } = {}) => {
    const data = await marketApi.getMessages(id, incremental ? lastAtRef.current : undefined);
    if (activeIdRef.current !== id) return null;
    setActive(data.conversation);
    setUnreadTotal(data.unreadTotal || 0);
    setMessages((previous) => {
      const merged = mergeMessages(incremental ? previous : [], data.messages);
      lastAtRef.current = merged[merged.length - 1]?.createdAt || lastAtRef.current;
      return merged;
    });
    setConversations((list) => upsertConversation(list, data.conversation));
    return data;
  }, []);

  const openConversation = useCallback(async (id) => {
    activeIdRef.current = id;
    lastAtRef.current = null;
    setActiveId(id);
    setActive((current) => (current?._id === id ? current : conversations.find((item) => item._id === id) || null));
    setMessages([]);
    setThreadError('');
    setThreadLoading(true);
    try {
      await loadThread(id);
    } catch (error) {
      if (activeIdRef.current === id) setThreadError(error.message || 'Could not open this conversation.');
    } finally {
      if (activeIdRef.current === id) setThreadLoading(false);
    }
  }, [conversations, loadThread]);

  const closeConversation = useCallback(() => {
    activeIdRef.current = null;
    lastAtRef.current = null;
    setActiveId(null);
    setActive(null);
    setMessages([]);
    setThreadError('');
    refreshList({ quiet: true });
  }, [refreshList]);

  /** Opens (or creates) the thread about a post or stay. Throws on failure so callers can show it. */
  const startConversation = useCallback(async ({ postId, stayId, homeId, landId, parkingId }) => {
    const data = await marketApi.startChat({ postId, stayId, homeId, landId, parkingId });
    setConversations((list) => upsertConversation(list, data.conversation));
    await openConversation(data.conversation._id);
    return data.conversation;
  }, [openConversation]);

  const send = useCallback(async ({ text, image }) => {
    const id = activeIdRef.current;
    if (!id) return null;
    const message = await marketApi.sendMessage(id, { text, image });
    if (activeIdRef.current !== id) return message;
    setMessages((previous) => {
      const merged = mergeMessages(previous, [message]);
      lastAtRef.current = merged[merged.length - 1]?.createdAt || lastAtRef.current;
      return merged;
    });
    // Picks up the host's auto-reply, which the server adds right after the first message.
    loadThread(id, { incremental: true }).catch(() => {});
    return message;
  }, [loadThread]);

  // Sign-in state changes: load or clear.
  useEffect(() => {
    if (enabled) refreshList();
    else reset();
  }, [enabled, refreshList, reset]);

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Polling: the open thread every 8 s, otherwise the thread list. Paused in background tabs.
  useEffect(() => {
    if (!enabled || !pageVisible) return undefined;
    const tick = () => {
      const id = activeIdRef.current;
      if (id) loadThread(id, { incremental: true }).catch(() => {});
      else refreshList({ quiet: true });
    };
    const delay = activeId ? THREAD_POLL_MS : visible ? LIST_POLL_MS : BACKGROUND_LIST_POLL_MS;
    const interval = setInterval(tick, delay);
    return () => clearInterval(interval);
  }, [enabled, pageVisible, activeId, visible, loadThread, refreshList]);

  // Coming back to the tab refreshes right away instead of waiting for the next tick.
  const wasVisibleRef = useRef(pageVisible);
  useEffect(() => {
    const cameBack = pageVisible && !wasVisibleRef.current;
    wasVisibleRef.current = pageVisible;
    if (!enabled || !cameBack) return;
    const id = activeIdRef.current;
    if (id) loadThread(id, { incremental: true }).catch(() => {});
    else refreshList({ quiet: true });
  }, [enabled, pageVisible, loadThread, refreshList]);

  // Mark the open thread read only while someone can actually see it.
  const activeUnread = active?._id === activeId ? active?.unreadCount || 0 : 0;
  useEffect(() => {
    if (!activeId || !visible || !pageVisible || activeUnread <= 0 || markingRef.current) return;
    markingRef.current = true;
    marketApi.markRead(activeId)
      .then((data) => {
        setUnreadTotal(data.unreadTotal || 0);
        setConversations((list) => list.map((item) => (item._id === activeId ? { ...item, unreadCount: 0 } : item)));
        setActive((current) => (current?._id === activeId ? { ...current, unreadCount: 0 } : current));
      })
      .catch(() => {})
      .finally(() => { markingRef.current = false; });
  }, [activeId, visible, pageVisible, activeUnread]);

  return {
    conversations, unreadTotal, listLoading, listError,
    activeId, active, messages, threadLoading, threadError,
    refreshList, openConversation, closeConversation, startConversation, send,
  };
}
