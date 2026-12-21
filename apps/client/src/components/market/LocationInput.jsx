import React, { useEffect, useId, useRef, useState } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { marketApi } from '../../services/marketApi';
import { useDebounce } from '../../hooks/useDebounce';

/**
 * Location field with suggestions for Philippine cities and municipalities (PSGC, via
 * GET /api/market/locations). Picking a suggestion fills "Parañaque City, Metro Manila";
 * typed text is still accepted, e.g. a building or barangay.
 * Keyboard: Up/Down to move, Enter to pick, Escape to close.
 */
export function LocationInput({ id, value, onChange, placeholder, invalid, maxLength = 160, className = '' }) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const [typed, setTyped] = useState(false);
  const wrapRef = useRef(null);
  const term = useDebounce(value, 250);

  useEffect(() => {
    if (!typed || term.trim().length < 2) {
      setItems([]);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    marketApi.searchLocations(term.trim())
      .then((result) => {
        if (cancelled) return;
        setItems(Array.isArray(result?.items) ? result.items : []);
        setActive(-1);
      })
      .catch(() => { if (!cancelled) setItems([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [term, typed]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!wrapRef.current?.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const pick = (item) => {
    onChange(item.label);
    setTyped(false);
    setItems([]);
    setOpen(false);
  };

  const showList = open && typed && value.trim().length >= 2 && (items.length > 0 || loading);

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-1/2 mt-0.5 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          aria-invalid={invalid}
          autoComplete="off"
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => { onChange(event.target.value); setTyped(true); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (!showList || !items.length) return;
            if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => (i + 1) % items.length); }
            else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => (i <= 0 ? items.length - 1 : i - 1)); }
            else if (event.key === 'Enter' && active >= 0) { event.preventDefault(); pick(items[active]); }
            else if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); }
          }}
          className={`${className.replace(/\bpx-[\d.]+\b/g, '')} pl-9 pr-9`}
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 mt-0.5 h-4 w-4 -translate-y-1/2 animate-spin text-ink-muted" aria-hidden="true" />}
      </div>
      {showList && (
        <ul id={listId} role="listbox" aria-label="Suggested locations" className="card-pop absolute inset-x-0 top-full z-40 mt-1 max-h-64 overflow-y-auto py-1">
          {items.map((item, index) => (
            <li
              key={item.code}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => { event.preventDefault(); pick(item); }}
              onMouseEnter={() => setActive(index)}
              className={`flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-sm ${index === active ? 'bg-surface-hover' : ''}`}
            >
              <MapPin className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink-strong">{item.name}</span>
                {item.area && <span className="block truncate text-xs text-ink-muted">{item.area}</span>}
              </span>
            </li>
          ))}
          {loading && !items.length && <li className="px-3 py-2.5 text-sm text-ink-muted">Searching…</li>}
        </ul>
      )}
    </div>
  );
}
