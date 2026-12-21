import { Wifi, Snowflake, Waves, Car, CookingPot, WashingMachine, Dumbbell, Laptop, Tv, PawPrint } from 'lucide-react';

export const LISTING_TYPE_LABELS = { renting: 'For Rent', leasing: 'For Lease', selling: 'For Sale' };
// Keep in step with STAY_TYPES in apps/server/src/shared/models/quickStay.model.js.
export const STAY_TYPE_LABELS = { condo: 'Condo', hotel: 'Hotel', apartment: 'Apartment', house: 'House' };
// Keep in step with HOME_TYPES in apps/server/src/shared/models/unit.model.js.
export const HOME_TYPE_LABELS = { apartment: 'Apartment', condo: 'Condo', house: 'House', townhouse: 'Townhouse', studio: 'Studio', room: 'Room' };
/** "1BR Apartment • 45 sqm" for a home for rent. */
export function homeSpecs(home) {
  if (!home) return '';
  const rooms = home.bedrooms === 0 ? 'Studio' : home.bedrooms ? `${home.bedrooms}BR` : '';
  const type = HOME_TYPE_LABELS[home.homeType] || 'Home';
  return [rooms && rooms !== type ? `${rooms} ${type}` : type, home.areaSqm ? `${home.areaSqm} sqm` : ''].filter(Boolean).join(' • ');
}

export const PARKING_VEHICLE_LABELS = { car: 'Car', motorcycle: 'Motorcycle', suv_van: 'SUV / van' };
/** "Covered · Car · Slot B2-14" for a parking space. */
export const parkingSpecs = (space) => [space.covered ? 'Covered' : 'Open-air', PARKING_VEHICLE_LABELS[space.vehicle] || 'Car', space.label ? `Slot ${space.label}` : ''].filter(Boolean).join(' • ');

const sqmFormatter = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 });
export const formatSqm = (value) => `${sqmFormatter.format(Number(value) || 0)} sqm`;

// Keep in step with STAY_AMENITIES in apps/server/src/shared/models/quickStay.model.js.
export const AMENITIES = [
  { value: 'Wi-Fi', icon: Wifi },
  { value: 'Aircon', icon: Snowflake },
  { value: 'Pool', icon: Waves },
  { value: 'Parking', icon: Car },
  { value: 'Kitchen', icon: CookingPot },
  { value: 'Washer', icon: WashingMachine },
  { value: 'Gym', icon: Dumbbell },
  { value: 'Workspace', icon: Laptop },
  { value: 'TV', icon: Tv },
  { value: 'Pet-friendly', icon: PawPrint },
];
export const FILTER_AMENITIES = ['Pool', 'Wi-Fi', 'Parking', 'Kitchen', 'Aircon'];
export const EMPTY_STAY_SEARCH = { location: '', checkIn: '', checkOut: '', guests: 1, stayType: 'all', minPrice: '', maxPrice: '', amenities: [], homeType: '', zoning: '', vehicle: '', covered: '' };
export const amenityIcon = (value) => AMENITIES.find((item) => item.value === value)?.icon || null;

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const MAX_POST_PHOTOS = 6;
export const MAX_STAY_PHOTOS = 10;

/** Client-side check before upload; the server checks again. Returns an error message or ''. */
export function imageFileError(file) {
  if (!file) return '';
  if (!IMAGE_TYPES.includes(file.type)) return `${file.name} isn't a JPG, PNG, WebP or GIF image.`;
  if (file.size > MAX_IMAGE_BYTES) return `${file.name} is larger than 10 MB.`;
  return '';
}

const pesoFormatter = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 });
export const formatPeso = (value) => (Number.isFinite(Number(value)) ? pesoFormatter.format(Number(value)) : '—');

const compactFormatter = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const formatCompact = (value) => compactFormatter.format(Number(value) || 0);

/** "Dec 20, 2026" */
export function formatDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/** A YYYY-MM-DD calendar date as "Dec 20" (or with year), without timezone drift. */
export function formatCalendarDay(value, { withYear = false } = {}) {
  if (!value) return '';
  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return '';
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC',
  });
}

export function formatStayRange(checkIn, checkOut) {
  if (!checkIn || !checkOut) return '';
  return `${formatCalendarDay(checkIn)} – ${formatCalendarDay(checkOut, { withYear: true })}`;
}

const relativeFormatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const RELATIVE_STEPS = [
  ['year', 365 * 24 * 3600], ['month', 30 * 24 * 3600], ['week', 7 * 24 * 3600],
  ['day', 24 * 3600], ['hour', 3600], ['minute', 60],
];

/** "1 day ago", "3 hours ago", "just now" */
export function formatRelative(value) {
  if (!value) return '';
  const seconds = (new Date(value).getTime() - Date.now()) / 1000;
  if (!Number.isFinite(seconds)) return '';
  if (Math.abs(seconds) < 60) return 'just now';
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(seconds) >= size) return relativeFormatter.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

/** Chat timestamps: time today, weekday this week, date otherwise. */
export function formatChatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (now - date < 6 * 86400000) return date.toLocaleDateString('en-US', { weekday: 'short' });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Today's calendar date in Manila (YYYY-MM-DD), matching the server's booking rules. */
export function manilaToday() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(calendarDate, days) {
  const [year, month, day] = String(calendarDate).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Nights between two YYYY-MM-DD dates, or 0 when the range is incomplete or reversed. */
export function nightsBetween(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const nights = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
  return Number.isFinite(nights) && nights > 0 ? nights : 0;
}

/** "Studio · Condo · Up to 2 guests" style spec line for a stay. */
export function staySpecs(stay) {
  if (!stay) return '';
  const type = STAY_TYPE_LABELS[stay.stayType] || 'Stay';
  const rooms = stay.bedrooms === 0 ? 'Studio' : stay.bedrooms ? `${stay.bedrooms}BR` : '';
  return `${rooms ? `${rooms} ` : ''}${type} • Up to ${stay.maxGuests} guest${stay.maxGuests === 1 ? '' : 's'}`;
}

/** Smaller, auto-format Cloudinary delivery for public listing photos; other URLs are returned as-is. */
export function sizedImage(url, width) {
  if (!url || !width) return url;
  const match = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/.exec(url);
  if (!match) return url;
  const [, base, rest] = match;
  const alreadyTransformed = /^[a-z]{1,2}_[^/]*\//.test(rest);
  return alreadyTransformed ? url : `${base}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

export const initialsOf = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';

/* Deferred action replay: what a guest tried to do before the sign-in modal opened. */
const PENDING_KEY = 'jptl_market_pending_action';
const PENDING_TTL_MS = 15 * 60 * 1000;

export function savePendingAction(action) {
  try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ ...action, savedAt: Date.now() })); } catch { /* storage unavailable */ }
}

export function takePendingAction() {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    if (!raw) return null;
    const action = JSON.parse(raw);
    return action && Date.now() - action.savedAt < PENDING_TTL_MS ? action : null;
  } catch {
    return null;
  }
}

export function clearPendingAction() {
  try { sessionStorage.removeItem(PENDING_KEY); } catch { /* storage unavailable */ }
}

/* Posts a member chose to hide from their own feed (kept on this device only). */
const HIDDEN_KEY = 'jptl_market_hidden_posts';

export function readHiddenPosts() {
  try { return new Set(JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]')); } catch { return new Set(); }
}

export function hidePost(id) {
  const hidden = readHiddenPosts();
  hidden.add(String(id));
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden].slice(-300))); } catch { /* storage unavailable */ }
  return hidden;
}
