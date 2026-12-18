import React, { useRef, useState } from 'react';
import { FileText, Paperclip, Send, X } from 'lucide-react';

const dayOf = (value) => new Date(value).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' });
const timeOf = (value) => new Date(value).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });

const Bubble = ({ message, showSender, children }) => (
  <div className={`flex flex-col ${message.mine ? 'items-end' : 'items-start'}`}>
    {showSender && <span className="mb-0.5 px-1 text-xs text-ink-muted">{message.sender}</span>}
    <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm sm:max-w-[70%] ${message.mine ? 'rounded-br-md bg-cta-fill text-cta-ink' : 'rounded-bl-md bg-surface-hover text-ink-strong'}`}>
      {message.body && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>}
      {message.files?.map((file) => <a key={file.publicId} href={file.url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1.5 underline"><FileText className="h-4 w-4 shrink-0" /><span className="truncate">{file.name}</span></a>)}
    </div>
    <span className="mt-0.5 px-1 text-[11px] text-ink-muted">{children || timeOf(message.createdAt)}</span>
  </div>
);

const Composer = ({ onSend, allowFiles, maxLength }) => {
  const [body, setBody] = useState('');
  const [file, setFile] = useState(null);
  const input = useRef(null);
  const submit = (event) => {
    event?.preventDefault();
    if (!body.trim() && !file) return;
    onSend(body.trim(), file);
    setBody('');
    setFile(null);
    input.current.focus();
  };
  return (
    <form onSubmit={submit} className="space-y-2 border-t border-line p-3">
      {file && <p className="flex items-center gap-2 text-sm"><FileText className="h-4 w-4 shrink-0" /><span className="truncate">{file.name}</span><button type="button" onClick={() => setFile(null)} aria-label="Remove file" className="btn btn-ghost btn-sm btn-icon"><X className="h-3.5 w-3.5" /></button></p>}
      <div className="flex items-end gap-2">
        {allowFiles && (
          <label title="Attach a photo or PDF" className="btn btn-ghost btn-icon shrink-0 cursor-pointer focus-within:outline-2">
            <Paperclip className="h-4 w-4" /><span className="sr-only">Attach a photo or PDF</span>
            <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={(event) => { setFile(event.target.files[0] || null); event.target.value = ''; }} className="sr-only" />
          </label>
        )}
        <textarea
          ref={input} value={body} rows={1} maxLength={maxLength} aria-label="Message" placeholder="Write a message"
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event); }}
          className="input max-h-36 min-h-10 flex-1 resize-none [field-sizing:content]"
        />
        <button disabled={!body.trim() && !file} aria-label="Send" className="btn btn-brand btn-icon shrink-0"><Send className="h-4 w-4" /></button>
      </div>
    </form>
  );
};

/** The messages and the box to write in. `state` comes from useChat. */
export const ChatView = ({ state, onSend, allowFiles = false, maxLength = 2000, closedNote = '' }) => {
  const [loadingOlder, setLoadingOlder] = useState(false);
  const { chat, error, pending } = state;
  if (!chat) {
    return <div className="grid flex-1 place-content-center gap-3 p-6 text-center text-sm text-ink-muted">{error ? <><p role="alert" className="text-danger-ink">{error}</p><button type="button" onClick={state.reload} className="btn btn-secondary btn-sm mx-auto">Try again</button></> : <p role="status">Loading…</p>}</div>;
  }
  const older = async () => {
    setLoadingOlder(true);
    try { await state.loadOlder(); } catch { /* the button stays, so they can try again */ } finally { setLoadingOlder(false); }
  };
  return (
    <>
      {/* Reversed, so the browser keeps it scrolled to the newest message. */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto p-4">
        <div role="log" aria-label="Messages" className="space-y-2">
          {chat.hasMore && <div className="text-center"><button type="button" disabled={loadingOlder} onClick={older} className="btn btn-ghost btn-sm">{loadingOlder ? 'Loading…' : 'Show older messages'}</button></div>}
          {!chat.messages.length && !pending.length && <p className="py-10 text-center text-sm text-ink-muted">No messages yet. Say hello.</p>}
          {chat.messages.map((message, index) => {
            const before = chat.messages[index - 1];
            const newDay = !before || dayOf(before.createdAt) !== dayOf(message.createdAt);
            return (
              <React.Fragment key={message.id}>
                {newDay && <p className="py-2 text-center text-xs text-ink-muted">{dayOf(message.createdAt)}</p>}
                <Bubble message={message} showSender={Boolean(message.sender) && (newDay || before.sender !== message.sender)} />
              </React.Fragment>
            );
          })}
          {pending.map((item) => (
            <Bubble key={item.id} message={{ ...item, mine: true, body: item.body || item.file?.name }}>
              {item.failed ? <span role="alert" className="text-danger-ink">{item.failed} <button type="button" onClick={() => state.retry(item)} className="underline">Try again</button> or <button type="button" onClick={() => state.discard(item.id)} className="underline">remove</button></span> : 'Sending…'}
            </Bubble>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="border-t border-line px-4 py-2 text-xs text-danger-ink">{error}</p>}
      {closedNote ? <p className="border-t border-line p-4 text-center text-sm text-ink-muted">{closedNote}</p> : <Composer onSend={onSend} allowFiles={allowFiles} maxLength={maxLength} />}
    </>
  );
};
