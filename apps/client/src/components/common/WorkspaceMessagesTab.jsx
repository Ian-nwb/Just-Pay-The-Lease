import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, MessageCircle, SquarePen, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { landlordApi, workspaceMessagesApi } from '../../services/api';
import { ROLE_LABEL, onInboxEvent, onOpenChat, refreshInbox, useInbox } from '../../services/inbox';
import { DUE_BADGE, dueBills } from '../../utils/dueBills';
import { day } from '../land/landFormat';
import { ChatView } from '../messages/ChatView';
import { useChat } from '../messages/useChat';
import { ConfirmationModal } from './ConfirmationModal';
import { UnreadCount } from './UnreadCount';

const initials = (name) => name.split(' ').map((word) => word[0]).slice(0, 2).join('').toUpperCase();
const Avatar = ({ name }) => <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-hover text-xs font-semibold text-ink-soft">{initials(name)}</span>;
const when = (value) => {
  const date = new Date(value);
  const today = new Date().toDateString() === date.toDateString();
  return date.toLocaleString('en-PH', today ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric' });
};
const matches = (term, ...values) => values.some((value) => value?.toLowerCase().includes(term));

const loaders = {
  thread: (me) => async (id, before) => {
    const { data } = await workspaceMessagesApi.getThread(id, before);
    return {
      hasMore: data.hasMore,
      closed: !data.canReply,
      closedNote: data.canReply ? '' : 'You can read this conversation, but you’re not part of it.',
      messages: data.messages.map((message) => {
        const mine = String(message.sender?._id) === me;
        return { id: message._id, mine, sender: mine ? null : [message.sender?.firstName, message.sender?.lastName].filter(Boolean).join(' '), body: message.body, files: message.attachments, createdAt: message.createdAt };
      }),
    };
  },
  inquiry: () => async (id) => {
    const { data } = await workspaceMessagesApi.getInquiry(id);
    return { ...data, closedNote: data.closed ? 'This conversation is closed. Reopen it to reply.' : '' };
  },
};

/** For a landlord's chat with a resident: 'overdue' | 'near_due' from their most urgent bill, checked each time the chat opens. */
const useDueState = (user, item) => {
  const [dueState, setDueState] = useState(null);
  const personId = user?.role === 'landlord' && item.tag === ROLE_LABEL.tenant ? item.personId : null;
  useEffect(() => {
    if (!personId) return undefined;
    let current = true;
    landlordApi.getRentRoll()
      .then(({ data }) => { if (current) setDueState(dueBills(data).find((bill) => String(bill.tenant.id) === personId)?.dueState || null); })
      .catch(() => {}); // the chat works without the label
    return () => { current = false; };
  }, [personId]);
  return dueState;
};

const Conversation = ({ item, user, onBack, onDeleted, compact = false, onClose = null }) => {
  const toast = useToast();
  const { kind, id } = item;
  const me = String(user?.id || user?._id || '');
  const dueState = useDueState(user, item);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback((before) => loaders[kind](me)(id, before), [kind, id, me]);
  const post = useCallback(async (body, file) => {
    if (kind === 'inquiry') return (await workspaceMessagesApi.replyToInquiry(id, body)).data;
    const form = new FormData();
    form.append('body', body);
    if (file) form.append('attachment', file);
    await workspaceMessagesApi.sendMessage(id, form);
    return null;
  }, [kind, id]);
  const state = useChat({ load, send: post });
  const { chat, sync } = state;
  useEffect(() => onInboxEvent((event) => { if (event.kind === 'all' || event.id === id) sync(); }), [id, sync]);

  const send = async (body, file) => {
    const result = await state.send(body, file);
    if (result?.delivery === 'not_emailed') toast.error(`${item.title} isn’t online and the email couldn’t be sent. They’ll see your message when they open their link.`);
  };
  const run = async (action) => {
    setBusy(true);
    try { await action(); } catch (err) { toast.error(err.message || 'Something went wrong'); } finally { setBusy(false); }
  };
  return (
    <>
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
        <button type="button" onClick={onBack} aria-label="Back to conversations" className={`btn btn-ghost btn-sm btn-icon ${compact ? '' : 'md:hidden'}`}><ArrowLeft className="h-4 w-4" /></button>
        <Avatar name={item.title} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-ink-strong">{item.title}</h2>
            {dueState && <span className={`badge shrink-0 ${DUE_BADGE[dueState][0]}`}>{dueState === 'overdue' ? 'Overdue' : 'Near due'}</span>}
          </div>
          <p className="truncate text-xs text-ink-muted">{[item.tag, item.place].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex items-center gap-1">
          {kind === 'inquiry' && chat && (
            <>
              <button type="button" disabled={busy} onClick={() => run(async () => { await workspaceMessagesApi.setInquiryClosed(id, !chat.closed); await state.reload(); })} className="btn btn-ghost btn-sm">{chat.closed ? 'Reopen' : 'Close'}</button>
              {user?.role === 'landlord' && <button type="button" onClick={() => setConfirming(true)} aria-label="Delete conversation" className="btn btn-ghost btn-sm btn-icon"><Trash2 className="h-4 w-4" /></button>}
            </>
          )}
          {onClose && <button type="button" onClick={onClose} aria-label="Close messages" className="btn btn-ghost btn-sm btn-icon"><X className="h-4 w-4" /></button>}
        </div>
      </header>
      {kind === 'inquiry' && chat && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 border-b border-line bg-surface-sunken px-4 py-2 text-xs text-ink-muted">
          <a href={`mailto:${chat.email}`} className="underline">{chat.email}</a>
          {chat.phone && <a href={`tel:${chat.phone}`} className="underline">{chat.phone}</a>}
          {chat.moveIn && <span>Wants to move in {day(chat.moveIn)}</span>}
          <span>JPTL hasn’t checked who they are.</span>
        </p>
      )}
      <ChatView state={state} onSend={send} allowFiles={kind === 'thread'} maxLength={kind === 'thread' ? 5000 : 2000} closedNote={chat?.closedNote} />
      <ConfirmationModal
        isOpen={confirming} onClose={() => setConfirming(false)} loading={busy} variant="danger" icon={Trash2}
        title="Delete this conversation?" description={`This removes ${item.title}’s details and every message for good. Their link will stop working.`} confirmText="Delete" cancelText="Cancel"
        onConfirm={() => run(async () => { await workspaceMessagesApi.deleteInquiry(id); await refreshInbox(); onDeleted(); })}
      />
    </>
  );
};

/** Everyone this person may write to. */
const People = ({ term, onPick }) => {
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    workspaceMessagesApi.getContacts().then(({ data }) => { if (current) setPeople(data); }).catch((err) => { if (current) setError(err.message || 'Could not load people.'); });
    return () => { current = false; };
  }, []);
  if (!people) return <p role={error ? 'alert' : 'status'} className="p-4 text-sm text-ink-muted">{error || 'Loading…'}</p>;
  const shown = people.filter((person) => matches(term, person.name, ROLE_LABEL[person.role], person.propertyName, person.unitLabel));
  if (!shown.length) return <p className="p-4 text-sm text-ink-muted">{people.length ? 'Nobody matches.' : 'Nobody to message yet. People appear here once they share a property with you.'}</p>;
  return (
    <ul>{shown.map((person) => (
      <li key={`${person.id}:${person.propertyId}:${person.unitId || ''}`}>
        <button type="button" onClick={() => onPick(person)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-surface-hover">
          <Avatar name={person.name} />
          <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink-strong">{person.name}</span><span className="block truncate text-xs text-ink-muted">{[ROLE_LABEL[person.role] || person.role, person.propertyName, person.unitLabel].filter(Boolean).join(' · ')}</span></span>
        </button>
      </li>
    ))}</ul>
  );
};

export function WorkspaceMessagesTab({ compact = false, onClose = null, startAt = '' }) {
  const { user } = useAuth();
  const toast = useToast();
  const { items, error } = useInbox(user);
  const [openKey, setOpenKey] = useState(startAt ? `thread:${startAt}` : '');
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState(() => (compact ? '' : new URLSearchParams(window.location.search).get('q') || ''));
  const term = search.trim().toLowerCase();
  const open = items?.find((item) => item.key === openKey);
  // A conversation opened but never written in stays out of the list (it looked like a duplicate of
  // the same person at another building), unless it's the one open right now.
  const shown = (items || []).filter((item) => (item.kind !== 'thread' || item.hasMessages || item.key === openKey)
    && matches(term, item.title, item.tag, item.place, item.preview));

  const switchList = (toPeople) => { setPicking(toPeople); setSearch(''); };
  const startWith = async (person) => {
    try {
      const { data } = await workspaceMessagesApi.createThread({ participantId: person.id, propertyId: person.propertyId, ...(person.unitId ? { unitId: person.unitId } : {}) });
      await refreshInbox();
      switchList(false);
      setOpenKey(`thread:${data._id}`);
    } catch (err) {
      toast.error(err.message || 'Could not start the conversation');
    }
  };

  const listPane = (
    <aside className={`min-h-0 flex-col border-line ${compact ? (open ? 'hidden' : 'flex h-full') : `md:flex md:border-r ${open ? 'hidden' : 'flex'}`}`}>
      {compact && (
        <header className="flex min-h-[3.25rem] items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-strong">
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Messages
          </h2>
          {onClose && <button type="button" onClick={onClose} aria-label="Close messages" className="btn btn-ghost btn-sm btn-icon"><X className="h-4 w-4" /></button>}
        </header>
      )}
      <div className="flex items-center gap-2 border-b border-line p-3">
        {picking && <button type="button" onClick={() => switchList(false)} aria-label="Back to conversations" className="btn btn-ghost btn-sm btn-icon"><ArrowLeft className="h-4 w-4" /></button>}
        <input key={picking} type="search" autoFocus={picking} value={search} onChange={(event) => setSearch(event.target.value)} aria-label={picking ? 'Search people' : 'Search conversations'} placeholder={picking ? 'Name, role or unit' : 'Search'} className="input min-w-0 flex-1" />
        {!picking && <button type="button" onClick={() => switchList(true)} aria-label="New message" title="New message" className="btn btn-brand btn-icon shrink-0"><SquarePen className="h-4 w-4" /></button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {picking ? <People term={term} onPick={startWith} /> : (
          <>
            {error && <p role="alert" className="p-4 text-sm text-danger-ink">{error}</p>}
            {!items && !error && <p role="status" className="p-4 text-sm text-ink-muted">Loading…</p>}
            {items && !shown.length && <p className="p-4 text-sm text-ink-muted">{items.length ? 'Nothing matches.' : 'No conversations yet.'}</p>}
            <ul>{shown.map((item) => (
              <li key={item.key}>
                <button type="button" aria-current={item.key === openKey || undefined} onClick={() => setOpenKey(item.key)} className={`flex w-full items-start gap-3 px-3 py-3 text-left ${item.key === openKey ? 'bg-surface-hover' : 'hover:bg-surface-hover'}`}>
                  <Avatar name={item.title} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2"><span className={`truncate text-sm text-ink-strong ${item.unread ? 'font-semibold' : 'font-medium'}`}>{item.title}</span><span className="shrink-0 text-[11px] text-ink-muted">{when(item.at)}</span></span>
                    <span className="block truncate text-xs text-ink-muted">{[item.tag, item.place].filter(Boolean).join(' · ')}</span>
                    <span className="mt-0.5 flex items-center justify-between gap-2"><span className={`truncate text-xs ${item.unread ? 'font-medium text-ink-strong' : 'text-ink-muted'}`}>{item.preview}</span><UnreadCount count={item.unread} /></span>
                  </span>
                </button>
              </li>
            ))}</ul>
          </>
        )}
      </div>
    </aside>
  );

  const threadPane = (
    <div className={`min-h-0 min-w-0 flex-col ${compact ? (open ? 'flex h-full' : 'hidden') : `md:flex ${open ? 'flex' : 'hidden'}`}`}>
      {open ? <Conversation key={open.key} item={open} user={user} compact={compact} onClose={onClose} onBack={() => setOpenKey('')} onDeleted={() => setOpenKey('')} />
        : <div className="grid flex-1 place-content-center gap-2 p-6 text-center text-sm text-ink-muted"><MessageCircle className="mx-auto h-6 w-6" /><p>Choose a conversation, or start a new one.</p></div>}
    </div>
  );

  if (compact) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-surface">
        {listPane}
        {threadPane}
      </div>
    );
  }

  return (
    <section className="space-y-4">
      <h1 className="title-page">Messages</h1>
      <div className="card grid h-[calc(100dvh-14rem)] min-h-[26rem] grid-rows-[minmax(0,1fr)] overflow-hidden md:grid-cols-[19rem_minmax(0,1fr)]">
        {listPane}
        {threadPane}
      </div>
    </section>
  );
}

// The popover shrinks into the chat button and softly dissolves on the way; opening plays it in reverse.
const SHRINK = {
  open: {
    opacity: 1, scale: 1, borderRadius: '16px', filter: 'blur(0px)',
    transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
    transitionEnd: { filter: 'none' }, // a leftover filter would trap the full-screen delete dialog inside the popover
  },
  closed: {
    opacity: 0, scale: 0.1, borderRadius: '160px', filter: 'blur(8px)',
    transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1], opacity: { duration: 0.32, ease: 'easeInOut' } },
  },
};
const FADE = { open: { opacity: 1, transition: { duration: 0.2 } }, closed: { opacity: 0, transition: { duration: 0.2 } } };

/** Floating bottom-right Messages FAB + expandable messenger popover for portals. Sits at z-40 so drawers and dialogs (z-50) cover it. */
export function FloatingWorkspaceMessages() {
  const { user } = useAuth();
  const { unread } = useInbox(user);
  const [open, setOpen] = useState(false);
  const [startAt, setStartAt] = useState(''); // conversation to open at; empty shows the list
  const reduceMotion = useReducedMotion();

  useEffect(() => onOpenChat((threadId) => { setStartAt(threadId); setOpen(true); }), []);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!user) return null;

  return (
    <>
      <AnimatePresence>
      {open && (
        <motion.div key="messages" initial="closed" animate="open" exit="closed" className="fixed bottom-36 right-4 z-40 h-[min(560px,calc(100dvh-10.5rem))] w-[min(400px,calc(100vw-2rem))] md:bottom-24 md:right-6 md:h-[min(560px,calc(100dvh-7.5rem))]">
          {/* Soft blur around the popover so page text doesn't run into its edges */}
          <motion.div aria-hidden="true" variants={FADE} className="messages-halo" />
          <motion.div aria-hidden="true" variants={FADE} className="messages-shade" />
          <motion.div
            variants={reduceMotion ? FADE : SHRINK}
            style={{ borderRadius: 16, transformOrigin: 'calc(100% - 1.75rem) calc(100% + 2.5rem)' }}
            role="dialog"
            aria-label="Messages"
            className="relative flex h-full w-full flex-col overflow-hidden border border-line bg-surface shadow-[var(--shadow-pop)]"
          >
            <WorkspaceMessagesTab key={startAt} compact startAt={startAt} onClose={() => setOpen(false)} />
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => { if (!open) setStartAt(''); setOpen(!open); }}
        aria-label={open ? 'Close messages' : unread > 0 ? `Open messages (${unread} unread)` : 'Open messages'}
        aria-expanded={open}
        title="Messages"
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-brand-ink shadow-[var(--shadow-pop)] transition-transform hover:scale-105 hover:bg-[var(--brand-hover)] active:scale-95 md:bottom-6 md:right-6"
      >
        {open ? <X className="h-6 w-6" aria-hidden="true" /> : <MessageCircle className="h-6 w-6" aria-hidden="true" />}
        {!open && unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white shadow">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
    </>
  );
}
