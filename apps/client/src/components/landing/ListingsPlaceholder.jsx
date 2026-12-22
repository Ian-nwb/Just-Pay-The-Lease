import React from 'react';

/** Grey cards in the shape of listing cards while the newest listings load. */
export function ListingsLoading({ count = 3, className = 'mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3' }) {
  return (
    <ul className={className} aria-busy="true" aria-label="Loading listings">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} aria-hidden="true">
          <span className="block aspect-[4/3] rounded-lg bg-[var(--l-line-soft)] motion-safe:animate-pulse" />
          <span className="mt-3 block h-3.5 w-3/4 rounded bg-[var(--l-line-soft)] motion-safe:animate-pulse" />
          <span className="mt-2 block h-3 w-1/2 rounded bg-[var(--l-line-soft)] motion-safe:animate-pulse" />
        </li>
      ))}
    </ul>
  );
}

/** Shown in place of listings when there are none yet, so the section stays on the page. */
export function ListingsEmpty({ message, onNavigate }) {
  return (
    <div className="mt-6 flex flex-col items-start gap-3 rounded-lg border border-dashed border-[var(--l-line)] px-5 py-8 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-[var(--l-muted)]">{message}</p>
      <button
        type="button"
        onClick={() => onNavigate('/register')}
        className="shrink-0 text-sm font-medium text-[var(--l-ink)] underline underline-offset-4 hover:text-[var(--l-muted)]"
      >
        List yours for free
      </button>
    </div>
  );
}
