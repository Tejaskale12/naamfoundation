import { calculateDistanceMeters } from '../utils/geoAndFormat';

// Free place search by OpenStreetMap (Nominatim). No key, no account, no payment.
// Its rules: at most 1 search per second and no search-while-typing. So it runs only for the Search button,
// a complete pincode and a selected village, and the searches wait for each other.
const URL = 'https://nominatim.openstreetmap.org/search';
const GAP_MS = 1100;
let nextAt = 0;

async function ask(params) {
  const wait = nextAt - Date.now();
  nextAt = Math.max(nextAt, Date.now()) + GAP_MS;
  if (wait > 0) await new Promise((done) => { setTimeout(done, wait); });
  const query = new URLSearchParams({ format: 'jsonv2', countrycodes: 'in', 'accept-language': 'en', ...params });
  const response = await fetch(`${URL}?${query}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Place search failed');
  return response.json();
}

const AROUND = 0.25; // degrees, about 27 km to every side
const known = new Map(); // the same place is asked only once
const once = (key, find) => {
  if (!known.has(key)) known.set(key, find().catch((error) => { known.delete(key); throw error; }));
  return known.get(key);
};

// The middle of a pincode area -> { point: [lat, lng] }, or null when the map does not know it
export const findPincode = (pincode) => once(pincode, async () => {
  const [row] = await ask({ postalcode: pincode, limit: 1 });
  return row ? { point: [Number(row.lat), Number(row.lon)] } : null;
});

// A village near the middle of its pincode. The map does not know every small village: then null.
export const findVillageNear = (name, [lat, lng]) => once(`${name} ${lat} ${lng}`, async () => {
  const rows = await ask({ q: name, limit: 10, bounded: 1, viewbox: [lng - AROUND, lat + AROUND, lng + AROUND, lat - AROUND].join() });
  const villages = rows.filter((r) => ['place', 'boundary'].includes(r.category));
  const places = (villages.length ? villages : rows).map((r) => [Number(r.lat), Number(r.lon)]);
  const away = (point) => calculateDistanceMeters(point, [lat, lng]);
  return places.length ? { point: places.reduce((a, b) => (away(b) < away(a) ? b : a)) } : null;
});

export async function searchPlaces(text) {
  let rows;
  try {
    rows = await ask({ q: text, addressdetails: 1, limit: 6 });
  } catch {
    throw new Error('Place search is not available now. Click the place on the map instead.');
  }
  return rows.map(({ place_id, lat, lon, name, display_name, address = {} }) => ({
    id: place_id,
    fullName: display_name,
    name: name || display_name.split(',')[0],
    taluka: (address.county || '').replace(/ Subdistrict$/, ''),
    district: (address.state_district || '').replace(/ District$/, ''),
    pincode: /^[1-9]\d{5}$/.test((address.postcode || '').replace(/\s/g, '')) ? address.postcode.replace(/\s/g, '') : '',
    latitude: Number(lat),
    longitude: Number(lon),
  }));
}
