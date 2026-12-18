import React from 'react';

/** Shown wherever land is offered or leased, so nobody mistakes it for renting a home or building. */
export const LAND_LEASE_NOTE = 'This lease is for the land only. If there’s a house or building on the lot, it isn’t included.';

export const LandLeaseNote = ({ className = '' }) => (
  <p className={`rounded-lg border border-line bg-surface-sunken px-4 py-3 text-sm text-ink-muted ${className}`}><strong className="text-ink-strong">This is for the land only.</strong> If there’s a house or building on the lot, it isn’t included.</p>
);
