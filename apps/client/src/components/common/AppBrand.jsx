import React from 'react';
import { Building2 } from 'lucide-react';

/** The JPTL mark used in every signed-in sidebar: same square and wordmark as the landing page. */
export function AppBrand({ label = '' }) {
  return (
    <div className="flex items-center gap-2.5 overflow-hidden">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand text-brand-ink">
        <Building2 className="h-4 w-4" />
      </span>
      <span className="flex min-w-0 flex-col leading-tight">
        <span className="text-base font-semibold tracking-tight text-ink-strong">JPTL</span>
        {label && <span className="truncate text-xs text-ink-muted">{label}</span>}
      </span>
    </div>
  );
}
