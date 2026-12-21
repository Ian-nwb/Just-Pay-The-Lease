import React from 'react';

/** The JPTL logo: the same house-and-keyhole mark as the favicon. */
export function BrandMark({ className = 'h-8 w-8' }) {
  return <img src="/favicon.svg" alt="" width="32" height="32" className={`shrink-0 rounded-lg ${className}`} />;
}

/** The JPTL mark used in every signed-in sidebar: same square and wordmark as the landing page. */
export function AppBrand({ label = '' }) {
  return (
    <div className="flex items-center gap-2.5 overflow-hidden">
      <BrandMark />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-base font-semibold tracking-tight text-ink-strong">JPTL</span>
        {label && <span className="truncate text-xs text-ink-muted">{label}</span>}
      </span>
    </div>
  );
}
