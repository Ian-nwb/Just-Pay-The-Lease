import React from 'react';
import { LayoutDashboard, Store } from 'lucide-react';
import { MARKET_PATH } from '../../utils/roles';

/**
 * The green accent button beside the profile control that switches between the Market and a
 * member's dashboard. On a dashboard it reads "Market"; on the Market, "Dashboard".
 */
export function MarketToggleButton({ to = 'market', dashboardPath = '/dashboard', onNavigate }) {
  const toMarket = to === 'market';
  const Icon = toMarket ? Store : LayoutDashboard;
  const label = toMarket ? 'Market' : 'Dashboard';
  return (
    <button
      type="button"
      onClick={() => onNavigate(toMarket ? MARKET_PATH : dashboardPath)}
      aria-label={label}
      className="btn btn-primary btn-sm h-9 rounded-full px-2.5 sm:px-3.5"
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
