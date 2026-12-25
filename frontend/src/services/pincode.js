// Free pincode search with the post offices of India Post. No key, no account, no payment.
// Its villages are those with a post office, so a small village can be missing.
const URL = 'https://api.postalpincode.in/pincode/';
const found = new Map(); // a pincode is asked only once

const clean = (text) => (/^(na|null)?$/i.test((text || '').trim()) ? '' : text.trim().replace(/\s+/g, ' '));

// -> [{ name, taluka, district, state }], empty when the pincode does not exist
export async function placesOfPincode(pincode) {
  if (found.has(pincode)) return found.get(pincode);
  let answer;
  try {
    const response = await fetch(URL + pincode, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error();
    [answer] = await response.json();
    if (!answer?.Status) throw new Error();
  } catch {
    throw new Error('Pincode search is not available now. Please type the details yourself.');
  }
  const places = (answer.PostOffice || [])
    .map((p) => ({ name: clean(p.Name), taluka: clean(p.Block), district: clean(p.District), state: clean(p.State) }))
    .filter((p) => p.name)
    .sort((a, b) => a.name.localeCompare(b.name));
  found.set(pincode, places);
  return places;
}
