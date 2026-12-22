import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, ImagePlus, Inbox, Loader2, LogIn, MessageCircle, Send, Settings, X } from 'lucide-react';
import { useMarket } from './MarketContext';
import { Avatar, EmptyState, SafeImage, Spinner } from './MarketUI';
import { IMAGE_TYPES, formatChatTime, imageFileError } from './marketUtils';

function ConversationRow({ conversation, onOpen }) {
  const unread = conversation.unreadCount > 0;
  return (
    <li>
      <button type="button" onClick={() => onOpen(conversation._id)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-surface-hover">
        <Avatar size="sm" name={conversation.counterpart?.name} src={conversation.counterpart?.avatarUrl} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${unread ? 'font-semibold text-ink-strong' : 'font-medium text-ink'}`}>{conversation.counterpart?.name}</span>
            <span className="shrink-0 text-xs text-ink-muted">{formatChatTime(conversation.lastMessageAt || conversation.createdAt)}</span>
          </span>
          <span className="block truncate text-xs text-ink-muted">{conversation.context?.title}</span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={`truncate text-sm ${unread ? 'text-ink-strong' : 'text-ink-muted'}`}>{conversation.lastMessagePreview || 'No messages yet'}</span>
            {unread && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-cta-fill px-1.5 text-xs font-semibold text-white">
                {conversation.unreadCount}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

function MessageBubble({ message, showTime }) {
  const mine = message.isMine;
  return (
    <li className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      {message.isAutomated && (
        <span className="mb-1 inline-flex items-center gap-1 text-xs text-ink-muted"><Bot className="h-3.5 w-3.5" aria-hidden="true" /> Auto-reply</span>
      )}
      {!message.isAutomated && message.senderLabel && <span className="mb-1 text-xs text-ink-muted">{message.senderLabel}</span>}
      <div
        className={`max-w-[85%] overflow-hidden rounded-2xl text-sm leading-relaxed ${
          message.isAutomated
            ? 'border border-dashed border-line-strong bg-surface text-ink'
            : mine ? 'bg-ink-strong text-surface' : 'bg-surface-hover text-ink'
        } ${mine ? 'rounded-br-md' : 'rounded-bl-md'}`}
      >
        {message.imageUrl && (
          <a href={message.imageUrl} target="_blank" rel="noreferrer" className="block">
            <SafeImage src={message.imageUrl} alt="Photo sent in chat" className="max-h-56 w-full object-cover" />
          </a>
        )}
        {message.text && <p className="whitespace-pre-line break-words px-3.5 py-2">{message.text}</p>}
      </div>
      {showTime && <time className="mt-1 text-[11px] text-ink-muted" dateTime={message.createdAt}>{formatChatTime(message.createdAt)}</time>}
    </li>
  );
}

function Composer({ canAttach, onSend, focusToken }) {
  const market = useMarket();
  const [text, setText] = useState('');
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const textRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!image) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  useEffect(() => { if (focusToken) textRef.current?.focus(); }, [focusToken]);

  const submit = async (event) => {
    event?.preventDefault();
    const body = text.trim();
    if ((!body && !image) || sending) return;
    setSending(true);
    setError('');
    try {
      await onSend({ text: body, image });
      setText('');
      setImage(null);
      textRef.current?.focus();
    } catch (sendError) {
      setError(sendError.message || 'Message not sent. Try again.');
    } finally {
      setSending(false);
    }
  };

  const pickImage = (file) => {
    const problem = imageFileError(file);
    if (problem) {
      setError(problem);
      market.toast.error(problem);
      return;
    }
    setError('');
    setImage(file);
  };

  return (
    <form onSubmit={submit} className="border-t border-line p-2.5">
      {preview && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-line p-1.5">
          <img src={preview} alt="" className="h-12 w-12 rounded object-cover" />
          <span className="min-w-0 flex-1 truncate text-xs text-ink-muted">{image?.name}</span>
          <button type="button" onClick={() => setImage(null)} aria-label="Remove photo" className="btn btn-ghost btn-icon h-9 w-9"><X className="h-4 w-4" /></button>
        </div>
      )}
      {error && <p role="alert" className="mb-1.5 px-1 text-xs text-danger-ink">{error}</p>}
      <div className="flex items-end gap-1.5">
        {canAttach && (
          <>
            <button type="button" onClick={() => fileRef.current?.click()} aria-label="Attach a photo (up to 10 MB)" title="Attach a photo (up to 10 MB)" className="btn btn-ghost btn-icon h-11 w-11 shrink-0">
              <ImagePlus className="h-5 w-5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={IMAGE_TYPES.join(',')}
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) pickImage(file);
                event.target.value = '';
              }}
            />
          </>
        )}
        <label className="sr-only" htmlFor="market-chat-input">Message</label>
        <textarea
          id="market-chat-input"
          ref={textRef}
          rows={1}
          value={text}
          maxLength={2000}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder="Type a message…"
          className="max-h-28 min-h-11 flex-1 resize-none rounded-xl border px-3 py-2.5 text-sm [field-sizing:content]"
        />
        <button type="submit" disabled={sending || (!text.trim() && !image)} aria-label="Send message" className="btn btn-primary h-11 w-11 shrink-0 p-0">
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>
    </form>
  );
}

function ThreadView({ onClose }) {
  const market = useMarket();
  const { chat } = market;
  const conversation = chat.active;
  const listRef = useRef(null);
  const stickRef = useRef(true);

  // Stay pinned to the newest message unless the reader scrolled up.
  useLayoutEffect(() => {
    const node = listRef.current;
    if (node && stickRef.current) node.scrollTop = node.scrollHeight;
  }, [chat.messages.length, chat.activeId]);

  const openContext = () => {
    if (!conversation?.context?.available) return;
    const id = conversation.context._id;
    ({ stay: market.openStay, home: market.openHome, land: market.openLand, parking: market.openParking }[conversation.contextType] || market.openPost)(id);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-2 py-2">
        <button type="button" onClick={chat.closeConversation} aria-label="Back to all messages" className="btn btn-ghost btn-icon h-10 w-10 shrink-0"><ArrowLeft className="h-4 w-4" /></button>
        <Avatar size="sm" name={conversation?.counterpart?.name} src={conversation?.counterpart?.avatarUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink-strong">{conversation?.counterpart?.name || 'Conversation'}</p>
          {conversation?.context && (
            <button type="button" onClick={openContext} disabled={!conversation.context.available} className="block max-w-full truncate text-left text-xs text-info-text hover:underline disabled:text-ink-muted disabled:no-underline">
              {({ stay: 'Stay', home: 'For rent', land: 'Land', parking: 'Parking' })[conversation.contextType] || 'Post'}: {conversation.context.title}{!conversation.context.available && ' (no longer listed)'}
            </button>
          )}
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close messages" title="Close messages" className="btn btn-ghost btn-icon h-9 w-9 shrink-0">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div
        ref={listRef}
        onScroll={(event) => {
          const node = event.currentTarget;
          stickRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60;
        }}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
        aria-live="polite"
        aria-relevant="additions"
      >
        {chat.threadLoading && !chat.messages.length && <Spinner label="Loading messages" />}
        {chat.threadError && <p role="alert" className="text-sm text-danger-ink">{chat.threadError}</p>}
        {!chat.threadLoading && !chat.threadError && !chat.messages.length && (
          <p className="py-6 text-center text-sm text-ink-muted">
            {conversation?.role === 'owner' ? 'No messages yet.' : 'Ask about availability, viewing times or anything else. Only the host sees this.'}
          </p>
        )}
        <ul className="space-y-2">
          {chat.messages.map((message, index) => {
            const next = chat.messages[index + 1];
            const showTime = !next || next.isMine !== message.isMine || new Date(next.createdAt) - new Date(message.createdAt) > 5 * 60000;
            return <MessageBubble key={message._id} message={message} showTime={showTime} />;
          })}
        </ul>
      </div>

      <Composer canAttach={market.isHost} onSend={chat.send} focusToken={market.chatFocusToken} />
    </div>
  );
}

/** Bottom-right inquiry chat. Text for everyone; photos (≤ 10 MB) and auto-reply for hosts; no calls. */
export function MarketChatPanel({ className = '', onClose = null }) {
  const market = useMarket();
  const { chat } = market;

  let body;
  if (!market.isAuthenticated) {
    body = (
      <EmptyState
        icon={MessageCircle}
        title="Message hosts privately"
        action={<button type="button" onClick={() => market.openAuth()} className="btn btn-brand btn-sm"><LogIn className="h-4 w-4" /> Sign in</button>}
      >
        Ask about a post or stay. Conversations stay between you and the host.
      </EmptyState>
    );
  } else if (!market.isMember && !market.isHost) {
    body = <EmptyState icon={MessageCircle} title="Browsing only">Market chat is for tenants, hosts and property managers.</EmptyState>;
  } else if (chat.activeId) {
    body = <ThreadView onClose={onClose} />;
  } else {
    body = (
      <div className="min-h-0 flex-1 overflow-y-auto">
        {chat.listLoading && !chat.conversations.length && <div className="p-4"><Spinner label="Loading messages" /></div>}
        {chat.listError && <p role="alert" className="p-4 text-sm text-danger-ink">{chat.listError}</p>}
        {!chat.listLoading && !chat.listError && !chat.conversations.length && (
          <EmptyState icon={Inbox} title="No conversations yet">
            {market.isHost ? 'Questions about your posts and stays will arrive here.' : 'Tap Message on a post or stay to ask the host.'}
          </EmptyState>
        )}
        <ul className="space-y-0.5 p-1.5">
          {chat.conversations.map((conversation) => <ConversationRow key={conversation._id} conversation={conversation} onOpen={chat.openConversation} />)}
        </ul>
      </div>
    );
  }

  return (
    <section aria-labelledby="market-chat-heading" className={`card flex min-h-0 flex-col overflow-hidden ${className}`}>
      {!chat.activeId && (
        <header className="flex min-h-[3.25rem] items-center justify-between gap-2 border-b border-line px-4 py-2">
          <h2 id="market-chat-heading" className="flex items-center gap-2 font-semibold text-ink-strong">
            <MessageCircle className="h-4 w-4" aria-hidden="true" /> Messages
            {chat.unreadTotal > 0 && <span className="badge badge-success">{chat.unreadTotal} unread</span>}
          </h2>
          <div className="flex items-center gap-1">
            {market.isHost && (
              <button type="button" onClick={market.openAutoReply} aria-label="Auto-reply settings" title="Auto-reply settings" className="btn btn-ghost btn-icon h-9 w-9">
                <Settings className="h-4 w-4" />
              </button>
            )}
            {onClose && (
              <button type="button" onClick={onClose} aria-label="Close messages" title="Close messages" className="btn btn-ghost btn-icon h-9 w-9">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </header>
      )}
      {chat.activeId && <h2 id="market-chat-heading" className="sr-only">Messages</h2>}
      {body}
    </section>
  );
}
