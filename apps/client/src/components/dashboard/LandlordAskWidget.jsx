import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Sparkles, Send, X } from 'lucide-react';
import { landlordApi } from '../../services/api';

const DEFAULT_SUGGESTIONS = [
  'How many tenants do I have?',
  'How much will I gain this month?',
  'Who hasn’t paid rent yet?',
  'Which units are vacant?',
  'How many open maintenance tickets?',
];

export const LandlordAskWidget = ({ onNavigate }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState([]);
  const [suggestions, setSuggestions] = useState(DEFAULT_SUGGESTIONS);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    landlordApi.getAssistantSuggestions()
      .then((res) => { if (Array.isArray(res?.data) && res.data.length) setSuggestions(res.data); })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [entries, busy, open]);

  const ask = async (rawQuestion) => {
    const question = String(rawQuestion || '').trim();
    if (!question || busy) return;
    setInput('');
    setBusy(true);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setEntries((prev) => [...prev, { id, question, response: null, error: '' }]);
    try {
      const res = await landlordApi.askAssistant(question);
      setEntries((prev) => prev.map((item) => (item.id === id ? { ...item, response: res?.data || null } : item)));
    } catch (err) {
      setEntries((prev) => prev.map((item) => (item.id === id ? { ...item, error: err.message || 'Could not look that up right now.' } : item)));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    ask(input);
  };

  return (
    <>
      {open && (
        <section
          aria-label="Ask JPTL portfolio assistant"
          className="fixed bottom-36 right-4 z-40 flex h-[min(540px,calc(100dvh-10.5rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-pop)] md:bottom-24 md:right-24 md:h-[min(560px,calc(100dvh-7.5rem))]"
        >
          <header className="flex items-center justify-between gap-2 border-b border-line bg-surface-sunken px-4 py-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-ink-strong truncate">Ask JPTL</h2>
                <p className="text-xs text-ink-muted truncate">Live numbers from your properties</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => setEntries([])}
                  className="btn btn-ghost btn-sm text-xs"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                aria-label="Close Ask JPTL"
                onClick={() => setOpen(false)}
                className="btn btn-ghost btn-icon btn-sm"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div ref={listRef} className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
            {entries.length === 0 ? (
              <div className="space-y-3">
                <p className="text-ink-muted">
                  Ask a question about your tenants, expected income, unpaid rent, vacancies, tickets, stays, utility bills, or land.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => ask(q)}
                      className="rounded-full border border-line bg-surface-sunken px-3 py-1.5 text-left text-xs text-ink-strong transition-colors hover:bg-surface-hover"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              entries.map((entry) => (
                <div key={entry.id} className="space-y-2">
                  <div className="flex justify-end">
                    <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-3.5 py-2 text-brand-ink">
                      {entry.question}
                    </p>
                  </div>
                  {entry.error ? (
                    <p role="alert" className="rounded-xl border border-danger-line bg-danger-bg p-3 text-xs text-danger-ink">
                      {entry.error}
                    </p>
                  ) : !entry.response ? (
                    <p role="status" className="text-xs text-ink-muted">Looking it up…</p>
                  ) : (
                    <div className="space-y-3 rounded-2xl rounded-bl-sm border border-line bg-surface-sunken p-3.5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{entry.response.title}</p>
                        <p className="mt-1 text-ink-strong leading-relaxed">{entry.response.answer}</p>
                      </div>

                      {entry.response.metrics?.length > 0 && (
                        <dl className="grid grid-cols-2 gap-2">
                          {entry.response.metrics.map((m) => (
                            <div key={m.label} className="rounded-lg border border-line bg-surface px-2.5 py-2">
                              <dt className="text-[11px] text-ink-muted">{m.label}</dt>
                              <dd className="text-sm font-semibold tabular-nums text-ink-strong">{m.value}</dd>
                            </div>
                          ))}
                        </dl>
                      )}

                      {entry.response.items?.length > 0 && (
                        <ul className="divide-y divide-line rounded-lg border border-line bg-surface text-xs">
                          {entry.response.items.map((row, idx) => (
                            <li key={`${row.label}-${idx}`} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                              <span className="truncate text-ink-strong">{row.label}</span>
                              <span className="shrink-0 font-medium tabular-nums text-ink-muted">{row.value}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {entry.response.link && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onNavigate?.(entry.response.link.path);
                          }}
                          className="btn-link inline-flex items-center gap-1 text-xs font-medium"
                        >
                          {entry.response.link.label}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {entry.response.suggestions?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {entry.response.suggestions.slice(0, 3).map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => ask(q)}
                              className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-muted transition-colors hover:text-ink-strong"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 border-t border-line bg-surface p-3">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={300}
              placeholder="Ask about tenants, income, vacancies…"
              className="input flex-1 text-sm"
              disabled={busy}
            />
            <button
              type="submit"
              aria-label="Send question"
              disabled={busy || !input.trim()}
              className="btn btn-primary btn-icon shrink-0"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close Ask JPTL' : 'Ask JPTL about your portfolio'}
        aria-expanded={open}
        title="Ask JPTL"
        className="fixed bottom-36 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-brand shadow-[var(--shadow-pop)] transition-transform hover:scale-105 active:scale-95 md:bottom-6 md:right-24 md:h-14 md:w-14"
      >
        {open ? <X className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
      </button>
    </>
  );
};
