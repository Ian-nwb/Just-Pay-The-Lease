import { useSyncExternalStore } from 'react';
import { workspaceMessagesApi } from './api';

/*
 * The signed-in person's conversations, shared by the Messages page and the unread badges.
 * One live connection stays open while anything on screen uses it. Events only say what
 * changed, so each one reloads the list.
 */
const EMPTY = { items: null, error: '' };
const RECHECK_MS = 60000; // in case the live connection dropped without saying so
let state = EMPTY;
let connection = null;
let recheck = null;
let loading = null;
let again = false;
const subscribers = new Set();
const listeners = new Set();

const set = (next) => { state = next; subscribers.forEach((run) => run()); };
const fullName = (person) => [person?.firstName, person?.lastName].filter(Boolean).join(' ') || 'Former user';
export const ROLE_LABEL = { landlord: 'Landlord', property_manager: 'Property manager', technician: 'Technician', tenant: 'Resident' };
const roleOf = (person) => ROLE_LABEL[person?.role === 'staff' ? person.staffType || 'property_manager' : person?.role] || '';

const fromThread = (me) => (thread) => {
  const others = thread.participants.filter((person) => String(person._id) !== me);
  return {
    key: `thread:${thread._id}`, kind: 'thread', id: thread._id,
    title: others.map(fullName).join(' and ') || 'Former user',
    tag: others.length === 1 ? roleOf(others[0]) : 'Your staff and resident',
    personId: others.length === 1 ? String(others[0]._id) : null,
    place: [thread.property?.name, thread.unit?.label].filter(Boolean).join(' · '),
    preview: thread.lastMessage ? `${thread.lastMessage.mine ? 'You: ' : ''}${thread.lastMessage.body || 'Sent a file'}` : 'No messages yet',
    unread: thread.unread, at: thread.lastMessageAt,
    hasMessages: Boolean(thread.lastMessage),
  };
};
const fromInquiry = (inquiry) => ({
  key: `inquiry:${inquiry.id}`, kind: 'inquiry', id: inquiry.id, title: inquiry.name, tag: inquiry.closed ? 'Inquiry, closed' : 'Inquiry', place: inquiry.unitName,
  preview: `${inquiry.lastMessage.mine ? 'You: ' : ''}${inquiry.lastMessage.body}`, unread: inquiry.unread, at: inquiry.lastMessageAt,
});

/** Reload the list. Calls made while one is running share a single follow-up. */
export function refreshInbox() {
  if (loading) { again = true; return loading; }
  const startedFor = connection;
  loading = Promise.all([workspaceMessagesApi.getThreads(), workspaceMessagesApi.getInquiries()])
    .then(([threads, inquiries]) => {
      if (connection !== startedFor) return; // signed out meanwhile
      const items = [...threads.data.map(fromThread(startedFor?.me)), ...inquiries.data.map(fromInquiry)].sort((a, b) => new Date(b.at) - new Date(a.at));
      set({ items, error: '' });
    })
    .catch((error) => { if (connection === startedFor) set({ ...state, error: error.message || 'Could not load your conversations.' }); })
    .finally(() => { loading = null; if (again) { again = false; if (connection) refreshInbox(); } });
  return loading;
}

const changed = (event) => { refreshInbox(); listeners.forEach((run) => run(event)); };

async function connect(me) {
  const controller = new AbortController();
  connection = { controller, me };
  let wait = 1000;
  while (!controller.signal.aborted) {
    try {
      await workspaceMessagesApi.stream({ signal: controller.signal, onOpen: () => { wait = 1000; changed({ kind: 'all' }); }, onEvent: changed });
    } catch { /* offline or restarting: try again below */ }
    if (controller.signal.aborted) return;
    await new Promise((resolve) => { setTimeout(resolve, wait); });
    wait = Math.min(wait * 2, 30000);
  }
}

const subscribe = (me) => (run) => {
  subscribers.add(run);
  if (!connection) {
    connect(me);
    refreshInbox();
    recheck = setInterval(() => { if (!document.hidden) changed({ kind: 'all' }); }, RECHECK_MS);
  }
  return () => {
    subscribers.delete(run);
    if (subscribers.size) return;
    connection?.controller.abort();
    clearInterval(recheck);
    connection = null;
    state = EMPTY; // the next person to sign in must not see these
  };
};
const subscriptions = new Map();
const subscribeAs = (me) => {
  if (!subscriptions.has(me)) subscriptions.set(me, subscribe(me));
  return subscriptions.get(me);
};

/** { items, error, unread }. `items` is null until the first load. */
export function useInbox(user) {
  const inbox = useSyncExternalStore(subscribeAs(String(user?.id || user?._id || '')), () => state);
  return { ...inbox, unread: (inbox.items || []).reduce((sum, item) => sum + item.unread, 0) };
}

const openers = new Set();
/** Open the floating Messages popover at one conversation. */
export const openChat = (threadId) => openers.forEach((run) => run(threadId));
/** Runs when something calls openChat. Returns the unsubscribe function. */
export function onOpenChat(run) {
  openers.add(run);
  return () => openers.delete(run);
}

/** Runs on every live event: { kind: 'thread' | 'inquiry' | 'all', id }. Returns the unsubscribe function. */
export function onInboxEvent(run) {
  listeners.add(run);
  return () => listeners.delete(run);
}
