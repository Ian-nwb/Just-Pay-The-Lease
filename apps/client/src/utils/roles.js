/**
 * Role routing and Market permissions, shared by the router, sign-in pages and the Market.
 * Keep the Market role lists in step with apps/server/src/modules/market/market.shared.js.
 */

// Hosts publish posts and Quick Stays: landlords (condos) and companies (e.g. hotels).
// Property managers also host, on behalf of their landlord (see canHostOnMarket).
export const MARKET_HOST_ROLES = ['landlord', 'business'];
// Signed-in accounts that can bookmark, vote and message hosts.
export const MARKET_MEMBER_ROLES = ['tenant', ...MARKET_HOST_ROLES];
// Only tenant accounts can request to book a Quick Stay.
export const MARKET_BOOKER_ROLES = ['tenant', 'landlord'];

export const MARKET_PATH = '/market';

/** Where each role lands after signing in. Tenants and landlords start on the Market; companies on their portal. */
export function homeFor(role) {
  if (role === 'tenant' || role === 'landlord') return MARKET_PATH;
  return dashboardFor(role);
}

/** Each role's own workspace (the green Market button's "Dashboard" target). */
export function dashboardFor(role) {
  if (role === 'tenant') return '/tenant';
  if (role === 'staff') return '/staff';
  if (role === 'business') return '/company';
  return '/dashboard';
}

/** Hosts, plus property managers acting for their landlord. Technicians only browse. */
export function canHostOnMarket(user) {
  if (MARKET_HOST_ROLES.includes(user?.role)) return true;
  return user?.role === 'staff' && (user.staffType || 'property_manager') === 'property_manager';
}
