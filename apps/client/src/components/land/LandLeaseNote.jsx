import React from 'react';

/** Shown wherever land is offered or leased, so nobody mistakes it for renting a home or building. */
export const LAND_LEASE_NOTE = 'This is a land lease, not a rental lease. It covers the land only, not a house, apartment or building.';

export const LandLeaseNote = ({ className = '' }) => (
  <p className={`rounded-lg border border-line bg-surface-sunken px-4 py-3 text-sm text-ink-muted ${className}`}><strong className="text-ink-strong">Land lease, not a rental lease.</strong> It covers the land only, not a house, apartment or building.</p>
);
