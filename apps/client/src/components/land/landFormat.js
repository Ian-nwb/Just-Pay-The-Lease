/* Whole pesos stay short; anything with centavos shows both digits. */
export const peso = (value) => {
  const amount = Number(value || 0);
  return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
export const sqm = (value) => `${Number(value || 0).toLocaleString('en-PH', { maximumFractionDigits: 2 })} sqm`;

/* Lease dates are plain YYYY-MM-DD calendar dates; format them in UTC so the day never shifts. */
export const day = (value) => (value
  ? new Date(`${value}T00:00:00Z`).toLocaleDateString('en-PH', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' })
  : '');

export const duration = (months) => {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return [years && `${years} ${years === 1 ? 'year' : 'years'}`, rest && `${rest} ${rest === 1 ? 'month' : 'months'}`].filter(Boolean).join(' ');
};

export const tin = (digits = '') => digits.match(/\d{1,3}/g)?.slice(0, 3).join('-').concat(digits.length > 9 ? `-${digits.slice(9)}` : '') || '';

export const ZONING = { commercial: 'Commercial', industrial: 'Industrial', mixed_use: 'Mixed use', agricultural: 'Agricultural', residential: 'Residential', institutional: 'Institutional', other: 'Other' };
export const UTILITIES = { power: 'Power', water: 'Water', drainage: 'Drainage', internet: 'Internet' };
export const FREQUENCY = { monthly: 'Monthly', quarterly: 'Every 3 months', yearly: 'Yearly' };
export const LEASE_STATE = {
  active: ['Active', 'badge-success'],
  upcoming: ['Upcoming', 'badge-info'],
  ended: ['Ended', 'badge-neutral'],
  terminated: ['Ended early', 'badge-neutral'],
};
export const isOpenLease = (lease) => lease.state === 'active' || lease.state === 'upcoming';

export const BILL_STATUS = {
  open: ['Unpaid', 'badge-info'],
  partially_paid: ['Partly paid', 'badge-warning'],
  overdue: ['Overdue', 'badge-danger'],
  paid: ['Paid', 'badge-success'],
  cancelled: ['Cancelled', 'badge-neutral'],
};
export const METHODS = { bank_transfer: 'Bank transfer', check: 'Check', cash: 'Cash', e_wallet: 'E-wallet', other: 'Other' };
export const PERMITS = {
  business_permit: 'Business permit', fire_safety: 'Fire safety certificate', locational_clearance: 'Locational clearance', building_permit: 'Building permit',
  occupancy_permit: 'Occupancy permit', ecc: 'Environmental certificate (ECC)', insurance: 'Insurance', other: 'Other',
};
export const PERMIT_STATUS = {
  needed: ['Needed', 'badge-warning'],
  valid: ['Valid', 'badge-success'],
  expiring: ['Expires soon', 'badge-warning'],
  expired: ['Expired', 'badge-danger'],
};
export const permitName = ({ type, name }) => name || PERMITS[type];
export const INQUIRY_STAGE = {
  new: ['New', 'badge-info'],
  contacted: ['Contacted', 'badge-neutral'],
  visit: ['Site visit', 'badge-warning'],
  offer: ['Offer', 'badge-warning'],
  won: ['Won', 'badge-success'],
  lost: ['Lost', 'badge-neutral'],
};
export const LISTING_TYPES = {
  rent: ['For rent', 'badge-info'],
  sale: ['For sale', 'badge-success'],
  rent_or_sale: ['Rent or sale', 'badge-warning'],
};
export const TITLE_STATUSES = {
  clean_title: 'Clean title (TCT / OCT)',
  tax_declaration: 'Tax declaration',
  mortgaged: 'Mortgaged / encumbered',
  other: 'Other / ask owner',
};
export const INQUIRY_INTENTS = {
  rent: ['Lease', 'badge-info'],
  buy: ['Buy', 'badge-success'],
};
export const saleTotal = (listing) => {
  if (!listing?.salePrice) return null;
  const total = listing.salePriceBasis === 'per_sqm' ? Math.round(listing.salePrice * listing.areaSqm) : listing.salePrice;
  return peso(total);
};
export const DOCUMENTS = { contract: 'Lease contract', notarized_contract: 'Notarized contract', title: 'Land title', tax_declaration: 'Tax declaration', permit: 'Permit', plan: 'Lot or site plan', other: 'Other' };
