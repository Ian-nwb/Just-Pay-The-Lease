import React from 'react';
import { CircleHelp } from 'lucide-react';

/** The guides are built from docs/guides into public/guides. */
export const guideUrl = (name) => `/guides/${name}.pdf`;

/** Opens a user guide PDF in a new tab. `compact` hides the word on phones. */
export const HelpLink = ({ guide, collapsed = false, compact = false, className = 'nav-item w-full' }) => (
  <a href={guideUrl(guide)} target="_blank" rel="noopener noreferrer" title="Open the user guide (PDF)" aria-label={collapsed || compact ? 'Help' : undefined} className={className}>
    <CircleHelp className="h-4 w-4 shrink-0 text-ink-muted" />
    {!collapsed && <span className={`whitespace-nowrap ${compact ? 'hidden sm:inline' : ''}`}>Help</span>}
  </a>
);
