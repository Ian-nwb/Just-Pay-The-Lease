import React from 'react';

export const UnreadCount = ({ count, className = '' }) => (count > 0
  ? <span className={`shrink-0 rounded-full bg-cta-fill px-1.5 text-[11px] font-semibold leading-5 text-cta-ink ${className}`}>{count}<span className="sr-only"> unread</span></span>
  : null);
