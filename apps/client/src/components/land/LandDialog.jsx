import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

/** Native modal: the browser handles focus trapping, Escape and stacking. Mount it to open it. */
export const LandDialog = ({ title, description, onClose, wide = false, printable = false, children }) => {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-xl border border-line bg-surface p-0 text-ink backdrop:bg-slate-950/60 ${wide ? 'max-w-3xl' : 'max-w-xl'} ${printable ? 'print-sheet' : ''}`}
    >
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-line bg-surface px-5 py-4">
        <div>
          <h2 id={titleId} className="title-section">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon shrink-0 print:hidden"><X className="h-4 w-4" /></button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
};

export const Field = ({ label, hint, className = '', as: Control = 'input', children, ...props }) => (
  <div className={className}>
    <label className="label mb-0">
      {label}
      <Control className="input mt-1 w-full font-normal" {...props}>{children}</Control>
      {hint && <span className="mt-1 block text-xs font-normal text-ink-muted">{hint}</span>}
    </label>
  </div>
);

/** Form state plus save/error handling shared by every land form. */
export function useLandForm(initial, save) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({ name, value: values[name] ?? '', onChange: (event) => setValues((v) => ({ ...v, [name]: event.target.value })) });
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await save(values);
    } catch (err) {
      setError(err.message || 'Could not save. Please try again.');
      setBusy(false);
    }
  };
  const reset = () => { setValues(initial); setBusy(false); };
  return { values, setValues, bind, submit, reset, error, busy };
}

export const FormFooter = ({ error, busy, label, onClose, closeLabel = 'Cancel', danger = false }) => (
  <div className="space-y-3 border-t border-line pt-4">
    {error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-sm text-danger-ink">{error}</p>}
    <div className="flex justify-end gap-2">
      {onClose && <button type="button" onClick={onClose} className="btn btn-secondary">{closeLabel}</button>}
      <button disabled={busy} className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>{busy ? 'Saving…' : label}</button>
    </div>
  </div>
);
