import { cleanText } from './market.shared.js';

/**
 * Philippine cities and municipalities for the Market location picker, from the PSGC API
 * (Philippine Standard Geographic Code, https://psgc.gitlab.io/api). The list is loaded once
 * and cached for a day. If the API can't be reached, search returns nothing and the location
 * field still accepts typed text.
 */
const PSGC_BASE = process.env.PSGC_API_URL || 'https://psgc.gitlab.io/api';
const CACHE_MS = 24 * 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const NCR_REGION = '130000000';
const MAX_RESULTS = 8;

let cache = { places: null, loadedAt: 0, failedAt: 0, loading: null };

const fold = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** "City of Parañaque" -> "Parañaque City"; "City of Manila" -> "Manila". */
function displayName(name) {
  const match = /^City of (.+)$/.exec(name);
  if (!match) return name;
  return match[1] === 'Manila' ? 'Manila' : `${match[1]} City`;
}

async function fetchJson(path) {
  const response = await fetch(`${PSGC_BASE}/${path}/`, { signal: AbortSignal.timeout(10000), headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`PSGC ${path} answered ${response.status}`);
  return response.json();
}

async function loadPlaces() {
  const [cities, provinces, regions] = await Promise.all([fetchJson('cities-municipalities'), fetchJson('provinces'), fetchJson('regions')]);
  const provinceName = new Map(provinces.map((province) => [province.code, province.name]));
  const regionName = new Map(regions.map((region) => [region.code, region.name]));
  return cities.map((city) => {
    const name = displayName(city.name);
    const area = city.regionCode === NCR_REGION
      ? 'Metro Manila'
      : provinceName.get(city.provinceCode) || regionName.get(city.regionCode) || '';
    const label = area ? `${name}, ${area}` : name;
    return { code: city.code, name, area, label, isCity: Boolean(city.isCity), search: fold(`${name} ${city.name} ${city.oldName || ''} ${area}`), key: fold(name) };
  });
}

async function getPlaces() {
  const now = Date.now();
  if (cache.places && now - cache.loadedAt < CACHE_MS) return cache.places;
  if (!cache.places && cache.failedAt && now - cache.failedAt < RETRY_MS) return [];
  if (!cache.loading) {
    cache.loading = loadPlaces()
      .then((places) => { cache = { places, loadedAt: Date.now(), failedAt: 0, loading: null }; return places; })
      .catch((error) => {
        console.error('[market] Could not load PSGC locations:', error.message);
        cache = { ...cache, failedAt: Date.now(), loading: null };
        return cache.places || [];
      });
  }
  return cache.loading;
}

/** Up to 8 places matching `q`: names that start with it first (cities before municipalities), then other matches. */
export async function searchLocations(query = {}) {
  const term = fold(cleanText(query.q, 80, 'Search'));
  if (term.length < 2) return { items: [] };
  const places = await getPlaces();
  const starts = [];
  const contains = [];
  for (const place of places) {
    if (place.key.startsWith(term)) starts.push(place);
    else if (place.search.includes(term)) contains.push(place);
  }
  // Cities before municipalities, then alphabetical.
  const rank = (a, b) => Number(b.isCity) - Number(a.isCity) || a.name.localeCompare(b.name);
  const items = [...starts.sort(rank), ...contains.sort(rank)].slice(0, MAX_RESULTS).map(({ code, name, area, label }) => ({ code, name, area, label }));
  return { items, available: places.length > 0 };
}
