import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { addDays, formatCalendarDay, manilaToday, nightsBetween } from './marketUtils';

/*
 * Market form controls that replace the browser's own select, date, time, number, checkbox and
 * radio widgets, so menus and calendars follow the JPTL tokens in both themes. Popovers render in
 * a portal (above modals) and are keyboard operable.
 */

/* ── Popover positioning ───────────────────────────────────────────────── */
function usePopover(open, triggerRef, { width = null, gap = 6 } = {}) {
  const [style, setStyle] = useState(null);
  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const popoverWidth = width === 'trigger' ? rect.width : width || rect.width;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popoverWidth - 8));
    const below = window.innerHeight - rect.bottom;
    const openUp = below < 320 && rect.top > below;
    setStyle({
      position: 'fixed',
      left,
      width: popoverWidth,
      maxHeight: Math.max(200, (openUp ? rect.top : below) - gap - 12),
      ...(openUp ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
    });
  }, [triggerRef, width, gap]);
  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);
  return style;
}

function useOutsideClose(open, refs, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const handler = (event) => { if (!refs.some((ref) => ref.current?.contains(event.target))) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open, refs, onClose]);
}

const POPOVER = 'z-[90] overflow-y-auto rounded-xl border border-line bg-surface p-1.5 shadow-[var(--shadow-pop)] outline-none';

/* ── Dropdown (listbox) ────────────────────────────────────────────────── */
/**
 * groups: [{ label?, items: [{ value, label, hint?, icon? }] }]. `variant="pill"` for filter bars,
 * `variant="field"` for forms.
 */
export function Dropdown({ label, value, onChange, groups, placeholder = 'Choose…', variant = 'field', menuWidth = null, id, invalid, className = '' }) {
  const autoId = useId();
  const listId = `${id || autoId}-list`;
  const triggerRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const items = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const selected = items.find((item) => item.value === value);
  const [active, setActive] = useState(-1);
  const style = usePopover(open, triggerRef, { width: menuWidth || 'trigger' });
  const close = useCallback(() => setOpen(false), []);
  useOutsideClose(open, useMemo(() => [triggerRef, listRef], []), close);

  useEffect(() => {
    if (!open) return;
    setActive(Math.max(0, items.findIndex((item) => item.value === value)));
    requestAnimationFrame(() => listRef.current?.focus());
  }, [open]);
  useEffect(() => {
    if (open && active >= 0) listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const choose = (item) => {
    onChange(item.value);
    setOpen(false);
    triggerRef.current?.focus();
  };
  const onListKey = (event) => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(items.length - 1, i + 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (event.key === 'Home') { event.preventDefault(); setActive(0); }
    else if (event.key === 'End') { event.preventDefault(); setActive(items.length - 1); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (items[active]) choose(items[active]); }
    else if (event.key === 'Escape' || event.key === 'Tab') { event.stopPropagation(); if (event.key === 'Escape') event.preventDefault(); setOpen(false); triggerRef.current?.focus(); }
    else if (event.key.length === 1) {
      const next = items.findIndex((item, i) => i > active && item.label.toLowerCase().startsWith(event.key.toLowerCase()));
      const wrap = items.findIndex((item) => item.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (next >= 0 || wrap >= 0) setActive(next >= 0 ? next : wrap);
    }
  };

  const SelectedIcon = selected?.icon;
  const trigger = variant === 'pill'
    ? `inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors ${open ? 'border-ink-strong bg-surface text-ink-strong' : 'border-line bg-surface text-ink-strong hover:border-line-strong'}`
    : `flex h-[42px] w-full items-center gap-2 rounded-lg border bg-surface px-3 text-left text-sm transition-colors dark:bg-surface-sunken ${invalid ? 'border-danger' : open ? 'border-[var(--focus)] shadow-[0_0_0_3px_var(--focus-ring)]' : 'border-line-strong hover:border-ink-muted'}`;

  let index = -1;
  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={variant === 'pill' ? `${label}: ${selected?.label || placeholder}` : undefined}
        aria-invalid={invalid || undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(event) => { if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); setOpen(true); } }}
        className={`${trigger} ${className}`}
      >
        {SelectedIcon && <SelectedIcon className="h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />}
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-[var(--placeholder)]'}`}>{selected?.label || placeholder}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && style && createPortal(
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onKeyDown={onListKey}
          className={`${POPOVER} market-pop`}
          style={style}
        >
          {groups.map((group, groupIndex) => (
            <div key={group.label || groupIndex} role="group" aria-label={group.label} className={groupIndex ? 'mt-1 border-t border-line pt-1' : ''}>
              {group.label && <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold text-ink-muted" aria-hidden="true">{group.label}</p>}
              {group.items.map((item) => {
                index += 1;
                const i = index;
                const Icon = item.icon;
                const isSelected = item.value === value;
                return (
                  <div
                    key={item.value}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(item)}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm ${i === active ? 'bg-surface-hover' : ''}`}
                  >
                    {Icon && (
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${isSelected ? 'border-cta-fill bg-[var(--success-bg)] text-cta-fill' : 'border-line bg-surface-sunken text-ink-muted'}`}>
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${isSelected ? 'font-semibold text-ink-strong' : 'text-ink'}`}>{item.label}</span>
                      {item.hint && <span className="block truncate text-xs text-ink-muted">{item.hint}</span>}
                    </span>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-cta-fill" aria-hidden="true" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}

/* ── Date range picker ─────────────────────────────────────────────────── */
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const ymdOf = (year, month, day) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
const monthLabel = (year, month) => new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fullLabel = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function Month({ year, month, start, end, hover, min, max, focus, onPick, onHover, onKeyDown, gridRef }) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => ymdOf(year, month, i + 1))];
  const rangeEnd = end || (start && hover && hover > start ? hover : null);
  return (
    <div className="w-[252px]">
      <p className="mb-2 text-center text-sm font-semibold text-ink-strong">{monthLabel(year, month)}</p>
      <div className="grid grid-cols-7 text-center text-[11px] text-ink-muted" aria-hidden="true">{WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}</div>
      <div ref={gridRef} role="grid" aria-label={monthLabel(year, month)} className="grid grid-cols-7 gap-y-0.5" onKeyDown={onKeyDown}>
        {cells.map((date, i) => {
          if (!date) return <span key={`blank-${i}`} />;
          const disabled = (min && date < min) || (max && date > max);
          const isEdge = date === start || date === end;
          const inRange = start && rangeEnd && date > start && date < rangeEnd;
          return (
            <button
              key={date}
              type="button"
              role="gridcell"
              data-date={date}
              tabIndex={date === focus ? 0 : -1}
              disabled={disabled}
              aria-selected={isEdge || inRange || false}
              aria-label={`${fullLabel(date)}${date === start ? ', check-in' : date === end ? ', check-out' : ''}`}
              onClick={() => onPick(date)}
              onMouseEnter={() => onHover(date)}
              className={`relative mx-auto flex h-9 w-9 items-center justify-center rounded-full text-sm tabular-nums transition-colors disabled:cursor-not-allowed disabled:text-ink-muted disabled:opacity-40 ${
                isEdge ? 'bg-ink-strong font-semibold text-surface' : inRange ? 'rounded-none bg-surface-hover text-ink-strong' : 'text-ink hover:bg-surface-hover'
              } ${date === manilaToday() && !isEdge ? 'font-semibold underline decoration-cta underline-offset-4' : ''}`}
            >
              {Number(date.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Check-in / check-out picker. `variant="search"` renders the two labelled segments of the Market
 * search bar; `variant="booking"` the bordered pair in the booking box.
 */
export function DateRangePicker({ checkIn, checkOut, onChange, min, maxNights = 30, variant = 'search' }) {
  const triggerRef = useRef(null);
  const popRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState('in');
  const [hover, setHover] = useState('');
  const startDate = checkIn || min;
  const [view, setView] = useState(() => ({ year: Number(startDate.slice(0, 4)), month: Number(startDate.slice(5, 7)) - 1 }));
  const [focus, setFocus] = useState(startDate);
  const style = usePopover(open, triggerRef, { width: Math.min(560, window.innerWidth - 16) });
  const close = useCallback(() => setOpen(false), []);
  useOutsideClose(open, useMemo(() => [triggerRef, popRef], []), close);
  const twoMonths = typeof window !== 'undefined' && window.innerWidth >= 640;
  const next = view.month === 11 ? { year: view.year + 1, month: 0 } : { year: view.year, month: view.month + 1 };
  const maxDate = picking === 'out' && checkIn ? addDays(checkIn, maxNights) : null;

  const openAt = (which) => {
    setPicking(which === 'out' && checkIn ? 'out' : 'in');
    const anchor = (which === 'out' && checkOut) || checkIn || min;
    setView({ year: Number(anchor.slice(0, 4)), month: Number(anchor.slice(5, 7)) - 1 });
    setFocus(anchor);
    setOpen(true);
  };
  useEffect(() => {
    if (open) requestAnimationFrame(() => popRef.current?.querySelector(`[data-date="${focus}"]`)?.focus());
  }, [open]);

  const pick = (date) => {
    if (picking === 'in' || !checkIn || date <= checkIn) {
      onChange({ checkIn: date, checkOut: checkOut && checkOut > date && nightsBetween(date, checkOut) <= maxNights ? checkOut : '' });
      setPicking('out');
      // The check-in day becomes unavailable for check-out, so keyboard focus moves to the next day.
      moveFocus(addDays(date, 1));
    } else {
      onChange({ checkIn, checkOut: date });
      setOpen(false);
      triggerRef.current?.focus();
    }
  };
  const moveFocus = (date) => {
    if (!date || (min && date < min)) return;
    setFocus(date);
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7)) - 1;
    const shown = [view, next].some((m) => m.year === year && m.month === month) && (twoMonths || (view.year === year && view.month === month));
    if (!shown) setView({ year, month });
    requestAnimationFrame(() => popRef.current?.querySelector(`[data-date="${date}"]`)?.focus());
  };
  const onGridKey = (event) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (steps[event.key]) { event.preventDefault(); moveFocus(addDays(focus, steps[event.key])); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); triggerRef.current?.focus(); }
  };
  const shift = (delta) => setView((v) => {
    const m = v.month + delta;
    return { year: v.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 };
  });
  const canGoBack = view.year * 12 + view.month > Number(min.slice(0, 4)) * 12 + Number(min.slice(5, 7)) - 1;
  const nights = nightsBetween(checkIn, checkOut);

  const segment = (which, text, labelText) => (
    <button
      type="button"
      onClick={() => openAt(which)}
      aria-haspopup="dialog"
      aria-expanded={open && picking === which}
      className={variant === 'search'
        ? `market-field flex min-w-0 flex-1 flex-col rounded-xl px-3 py-1 text-left md:rounded-full ${open && picking === which ? 'bg-surface-hover' : ''}`
        : `flex min-w-0 flex-1 flex-col px-3 py-2 text-left ${which === 'in' ? 'border-r border-line-strong' : ''} ${open && picking === which ? 'bg-surface-hover' : ''}`}
    >
      <span className="text-xs font-medium text-ink-strong">{labelText}</span>
      <span className={`flex h-7 items-center gap-1.5 truncate text-sm ${text ? 'text-ink' : 'text-[var(--placeholder)]'}`}>
        {variant === 'booking' && <CalendarDays className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />}
        {text || 'Add date'}
      </span>
    </button>
  );

  return (
    <>
      <div ref={triggerRef} className={variant === 'search' ? 'col-span-2 flex md:col-span-2' : 'flex'}>
        {segment('in', checkIn ? formatCalendarDay(checkIn, { withYear: false }) : '', 'Check in')}
        {segment('out', checkOut ? formatCalendarDay(checkOut, { withYear: false }) : '', 'Check out')}
      </div>
      {open && style && createPortal(
        <div ref={popRef} role="dialog" aria-label={picking === 'in' ? 'Choose check-in date' : 'Choose check-out date'} className={`${POPOVER} market-pop p-4`} style={{ ...style, width: twoMonths ? 560 : 284 }}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm text-ink">
              {picking === 'in' ? 'Select check-in' : 'Select check-out'}
              {nights > 0 && <span className="text-ink-muted"> · {nights} night{nights === 1 ? '' : 's'}</span>}
            </p>
            <div className="flex gap-1">
              <button type="button" onClick={() => shift(-1)} disabled={!canGoBack} aria-label="Previous month" className="btn btn-ghost btn-icon h-9 w-9 rounded-full"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => shift(1)} aria-label="Next month" className="btn btn-ghost btn-icon h-9 w-9 rounded-full"><ChevronRight className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="flex justify-between gap-6" onMouseLeave={() => setHover('')}>
            <Month {...view} start={checkIn} end={checkOut} hover={picking === 'out' ? hover : ''} min={picking === 'out' && checkIn ? addDays(checkIn, 1) : min} max={maxDate} focus={focus} onPick={pick} onHover={setHover} onKeyDown={onGridKey} />
            {twoMonths && <Month {...next} start={checkIn} end={checkOut} hover={picking === 'out' ? hover : ''} min={picking === 'out' && checkIn ? addDays(checkIn, 1) : min} max={maxDate} focus={focus} onPick={pick} onHover={setHover} onKeyDown={onGridKey} />}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
            <button type="button" onClick={() => { onChange({ checkIn: '', checkOut: '' }); setPicking('in'); }} className="btn btn-ghost btn-sm">Clear dates</button>
            <button type="button" onClick={() => { setOpen(false); triggerRef.current?.focus(); }} className="btn btn-brand btn-sm">Done</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/* ── Small controls ────────────────────────────────────────────────────── */
export function Toggle({ checked, onChange, label, description }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-line p-3.5 text-left transition-colors hover:bg-surface-hover"
    >
      <span>
        <span className="block text-sm font-medium text-ink-strong">{label}</span>
        {description && <span className="block text-xs text-ink-muted">{description}</span>}
      </span>
      <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-cta-fill' : 'bg-line-strong'}`} aria-hidden="true">
        <span className={`absolute h-5 w-5 rounded-full bg-[#fff] shadow transition-transform ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}

/** A radio option drawn as a card; the native radio stays for keyboard and screen readers. */
export function ChoiceCard({ name, value, checked, onChange, disabled, title, hint, icon: Icon }) {
  return (
    <label className={`relative flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--focus)] ${
      checked ? 'border-cta-fill bg-[var(--success-bg)]' : 'border-line hover:border-line-strong'} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
      <input type="radio" name={name} value={value} checked={checked} disabled={disabled} onChange={() => onChange(value)} className="sr-only" />
      {Icon && <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${checked ? 'text-cta-fill' : 'text-ink-muted'}`} aria-hidden="true" />}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink-strong">{title}</span>
        {hint && <span className="block text-xs text-ink-muted">{hint}</span>}
      </span>
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? 'border-cta-fill' : 'border-line-strong'}`} aria-hidden="true">
        {checked && <span className="h-2.5 w-2.5 rounded-full bg-cta-fill" />}
      </span>
    </label>
  );
}

/** Number stepper for small counts (guests). */
export function Stepper({ value, onChange, min = 1, max = 50, labelledBy, unit }) {
  const count = Number(value) || min;
  return (
    <div className="flex h-[42px] items-center justify-between rounded-lg border border-line-strong bg-surface px-1.5 dark:bg-surface-sunken" role="group" aria-labelledby={labelledBy}>
      <button type="button" onClick={() => onChange(Math.max(min, count - 1))} disabled={count <= min} aria-label={`Fewer ${unit}`} className="btn btn-ghost btn-icon h-8 w-8 rounded-full"><Minus className="h-4 w-4" /></button>
      <span className="text-sm font-semibold tabular-nums text-ink-strong" aria-live="polite">{count}</span>
      <button type="button" onClick={() => onChange(Math.min(max, count + 1))} disabled={count >= max} aria-label={`More ${unit}`} className="btn btn-ghost btn-icon h-8 w-8 rounded-full"><Plus className="h-4 w-4" /></button>
    </div>
  );
}

/** Half-hour times for check-in / check-out, labelled "2:00 PM". */
export const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const value = `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
  const label = new Date(Date.UTC(2000, 0, 1, Math.floor(i / 2), i % 2 ? 30 : 0)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  return { value, label };
});

