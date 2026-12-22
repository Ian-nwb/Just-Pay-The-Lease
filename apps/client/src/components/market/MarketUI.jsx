import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BadgeCheck, ChevronLeft, ChevronRight, ImageOff, Loader2, X } from 'lucide-react';
import { initialsOf, sizedImage } from './marketUtils';

/* ── Modal shell ───────────────────────────────────────────────────────────
   Portal + backdrop. Escape and backdrop clicks close only the top-most modal;
   focus moves into the dialog and returns to the opener; page scroll is locked. */
const modalStack = [];
let scrollLocks = 0;

function lockScroll() {
  if (scrollLocks++ === 0) document.body.style.overflow = 'hidden';
}
function unlockScroll() {
  if (--scrollLocks <= 0) {
    scrollLocks = 0;
    document.body.style.overflow = '';
  }
}

const MODAL_SIZES = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-5xl',
};

export function MarketModal({ open, onClose, labelledBy, size = 'md', children, closeOnBackdrop = true, className = '' }) {
  const id = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    modalStack.push(id);
    lockScroll();
    const frame = requestAnimationFrame(() => dialogRef.current?.focus());

    const onKeyDown = (event) => {
      if (modalStack[modalStack.length - 1] !== id) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => el.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown);
      const index = modalStack.lastIndexOf(id);
      if (index >= 0) modalStack.splice(index, 1);
      unlockScroll();
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    };
  }, [open, id]);

  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`relative flex max-h-[100dvh] w-full flex-col overflow-hidden border border-line bg-surface shadow-[var(--shadow-pop)] outline-none rounded-t-[14px] sm:max-h-[92vh] sm:rounded-[14px] ${MODAL_SIZES[size] || MODAL_SIZES.md} ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ModalHeader({ id, title, subtitle, onClose, children }) {
  return (
    <div className="flex items-start gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="text-base font-semibold text-ink-strong">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {children}
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close" className="btn btn-ghost btn-icon -mr-2 -mt-1 h-10 w-10">
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

/* ── Avatar ────────────────────────────────────────────────────────────── */
export function Avatar({ name, src, size = 'md' }) {
  const [failed, setFailed] = useState(false);
  const sizes = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base' };
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-hover font-semibold text-ink-strong ${sizes[size] || sizes.md}`}>
      {src && !failed
        ? <img src={src} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
        : <span aria-hidden="true">{initialsOf(name)}</span>}
    </span>
  );
}

/* ── Images ────────────────────────────────────────────────────────────── */
/** Shown next to a host who passed JPTL's ID + selfie check. */
export function VerifiedBadge({ host }) {
  if (!host?.verified) return null;
  return (
    <span className="ml-1 inline-flex translate-y-[-1px] items-center gap-0.5 align-middle text-xs font-medium text-success-ink" title="JPTL checked this host's government ID">
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />Verified host
    </span>
  );
}

export function SafeImage({ src, alt = '', width, className = '', style, onLoad }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) {
    return (
      <span className={`flex items-center justify-center bg-surface-hover text-ink-muted ${className}`} style={style} role={alt ? 'img' : undefined} aria-label={alt || undefined}>
        <ImageOff className="h-6 w-6" aria-hidden="true" />
      </span>
    );
  }
  return <img src={sizedImage(src, width)} alt={alt} loading="lazy" decoding="async" className={className} style={style} onError={() => setFailed(true)} onLoad={onLoad} />;
}

/**
 * Photo carousel. fit="cover" fills the frame (stay cards); fit="contain" shows the whole
 * photo over a blurred copy of itself, so portrait shots sit in a landscape frame.
 * Arrows on hover/focus (always on touch screens), dots, and swipe.
 */
export function PhotoCarousel({ photos = [], alt = '', aspect = 'aspect-[4/3]', fit = 'cover', width = 900, className = '', onOpen, rounded = 'rounded-xl' }) {
  const [index, setIndex] = useState(0);
  const pointer = useRef(null);
  const count = photos.length;
  const current = Math.min(index, Math.max(count - 1, 0));

  const go = useCallback((delta, event) => {
    event?.stopPropagation();
    setIndex((value) => (value + delta + count) % count);
  }, [count]);

  if (!count) {
    return (
      <div className={`relative overflow-hidden ${rounded} ${aspect} ${className}`}>
        <SafeImage src="" alt={alt} className="h-full w-full" />
      </div>
    );
  }

  return (
    <div
      className={`group/carousel relative overflow-hidden bg-surface-hover ${rounded} ${aspect} ${className}`}
      onPointerDown={(event) => { pointer.current = event.clientX; }}
      onPointerUp={(event) => {
        if (pointer.current == null || count < 2) return;
        const dx = event.clientX - pointer.current;
        pointer.current = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      }}
      role="group"
      aria-roledescription="carousel"
      aria-label={alt ? `${alt} photos` : 'Photos'}
    >
      <div className="flex h-full transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none" style={{ transform: `translateX(-${current * 100}%)` }}>
        {photos.map((photo, i) => (
          <div key={photo._id || photo.url || i} className="relative h-full w-full shrink-0" aria-hidden={i !== current}>
            {fit === 'contain' ? (
              <>
                <SafeImage src={photo.url} width={480} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60" style={{ filter: 'blur(24px)' }} />
                <SafeImage src={photo.url} width={width} alt={i === current ? alt : ''} className="relative h-full w-full object-contain" />
              </>
            ) : (
              <SafeImage src={photo.url} width={width} alt={i === current ? alt : ''} className="h-full w-full object-cover" />
            )}
          </div>
        ))}
      </div>

      {onOpen && (
        <button type="button" tabIndex={-1} aria-hidden="true" onClick={onOpen} className="absolute inset-0 z-10 cursor-pointer" />
      )}

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={(event) => go(-1, event)}
            aria-label="Previous photo"
            className="absolute left-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink-strong opacity-0 shadow-[var(--shadow-card)] transition-opacity focus-visible:opacity-100 group-hover/carousel:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={(event) => go(1, event)}
            aria-label="Next photo"
            className="absolute right-2 top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface/90 text-ink-strong opacity-0 shadow-[var(--shadow-card)] transition-opacity focus-visible:opacity-100 group-hover/carousel:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex justify-center gap-1.5" aria-hidden="true">
            {photos.map((photo, i) => (
              <span key={photo._id || i} className={`h-1.5 rounded-full bg-[#fff] shadow transition-all ${i === current ? 'w-4 opacity-100' : 'w-1.5 opacity-60'}`} />
            ))}
          </div>
          <span className="sr-only" aria-live="polite">{`Photo ${current + 1} of ${count}`}</span>
        </>
      )}
    </div>
  );
}

/* ── Small pieces ──────────────────────────────────────────────────────── */
export function Spinner({ label = 'Loading', className = '' }) {
  return (
    <span role="status" className={`inline-flex items-center gap-2 text-sm text-ink-muted ${className}`}>
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      {Icon && <Icon className="mb-3 h-8 w-8 text-ink-muted" aria-hidden="true" />}
      <p className="font-medium text-ink-strong">{title}</p>
      {children && <p className="mt-1 max-w-xs text-sm text-ink-muted">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Two or three options in a pill track (Bookmarks | My Listings, New | Top, Condo | Hotel). */
export function Segmented({ options, value, onChange, label, size = 'sm' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex shrink-0 rounded-full border border-line bg-surface-hover p-0.5">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`whitespace-nowrap rounded-full font-medium transition-colors ${size === 'sm' ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm'} ${active ? 'bg-surface text-ink-strong shadow-[var(--shadow-card)]' : 'text-ink-muted hover:text-ink-strong'}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function FieldError({ children }) {
  if (!children) return null;
  return <p role="alert" className="mt-1.5 text-xs text-danger-ink">{children}</p>;
}

/** Confirmation dialog that stacks above other Market modals (the shared ConfirmationModal sits lower). */
export function ConfirmDialog({ request, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!request) return null;
  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await request.onConfirm();
      onClose();
    } catch (confirmError) {
      setError(confirmError.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <MarketModal open onClose={busy ? undefined : onClose} labelledBy="market-confirm-title" size="sm">
      <div className="space-y-3 px-5 pb-4 pt-5">
        <h2 id="market-confirm-title" className="text-base font-semibold text-ink-strong">{request.title}</h2>
        <p className="text-sm text-ink-muted">{request.description}</p>
        <FieldError>{error}</FieldError>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-5 py-3">
        <button type="button" onClick={onClose} disabled={busy} className="btn btn-secondary">Cancel</button>
        <button type="button" onClick={confirm} disabled={busy} className={`btn ${request.danger ? 'btn-danger' : 'btn-brand'}`}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {request.confirmText || 'Confirm'}
        </button>
      </div>
    </MarketModal>
  );
}
