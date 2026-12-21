import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle } from 'lucide-react';

/**
 * Styled replacements for window.confirm and window.prompt.
 *   const dialog = useDialog();
 *   if (!await dialog.confirm({ title, message, confirmLabel, danger })) return;
 *   const reason = await dialog.prompt({ title, message, label, defaultValue, required });  // null when cancelled
 *   await dialog.notice({ title, message });  // one OK button
 */
const DialogContext = createContext(null);

function DialogView({ request, onClose }) {
  const [value, setValue] = useState(request.defaultValue ?? '');
  const inputRef = useRef(null);
  const confirmRef = useRef(null);
  const isPrompt = request.kind === 'prompt';
  const blocked = isPrompt && request.required && !String(value).trim();

  useEffect(() => {
    (isPrompt ? inputRef.current : confirmRef.current)?.focus();
    const onKey = (event) => { if (event.key === 'Escape') onClose(isPrompt ? null : false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isPrompt, onClose]);

  const submit = (event) => {
    event.preventDefault();
    if (blocked) return;
    onClose(isPrompt ? String(value).trim() : true);
  };
  const Icon = request.danger ? AlertTriangle : HelpCircle;

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
      <div className="absolute inset-0 backdrop-blur-[2px]" style={{ background: "rgba(9, 9, 11, 0.5)" }} onClick={() => onClose(isPrompt ? null : false)} aria-hidden="true" />
      <form
        onSubmit={submit}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-dialog-title"
        aria-describedby={request.message ? 'app-dialog-message' : undefined}
        className="card-pop market-pop relative w-full max-w-md p-6"
      >
        <div className="flex gap-4">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${request.danger ? 'bg-[var(--danger-bg)] text-danger-ink' : 'bg-surface-hover text-ink-muted'}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="app-dialog-title" className="text-base font-semibold text-ink-strong">{request.title}</h2>
            {request.message && <p id="app-dialog-message" className="mt-1.5 text-sm leading-relaxed text-ink-muted">{request.message}</p>}
            {isPrompt && (
              <label className="mt-4 block">
                {request.label && <span className="mb-1.5 block text-sm font-medium text-ink-strong">{request.label}</span>}
                <input
                  ref={inputRef}
                  type={request.inputType || 'text'}
                  inputMode={request.inputType === 'number' ? 'decimal' : undefined}
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                  placeholder={request.placeholder || ''}
                  maxLength={request.maxLength || 500}
                  className="input w-full"
                />
              </label>
            )}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          {!request.noticeOnly && <button type="button" onClick={() => onClose(isPrompt ? null : false)} className="btn btn-secondary">{request.cancelLabel || 'Cancel'}</button>}
          <button ref={confirmRef} type="submit" disabled={blocked} className={`btn ${request.danger ? 'btn-danger' : 'btn-brand'}`}>
            {request.confirmLabel || 'OK'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

export function DialogProvider({ children }) {
  const [request, setRequest] = useState(null);
  const resolverRef = useRef(null);

  const open = useCallback((kind, options) => new Promise((resolve) => {
    resolverRef.current?.(kind === 'prompt' ? null : false); // a newer dialog replaces an open one
    resolverRef.current = resolve;
    setRequest({ kind, ...options });
  }), []);

  const close = useCallback((result) => {
    resolverRef.current?.(result);
    resolverRef.current = null;
    setRequest(null);
  }, []);

  const api = useRef({
    confirm: (options) => open('confirm', options),
    prompt: (options) => open('prompt', options),
    notice: (options) => open('confirm', { ...options, noticeOnly: true }),
  });

  return (
    <DialogContext.Provider value={api.current}>
      {children}
      {request && <DialogView key={`${request.kind}:${request.title}`} request={request} onClose={close} />}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useDialog must be used inside DialogProvider');
  return context;
}
