import React from 'react';
import { ExternalLink } from 'lucide-react';

const NUMBER = /^[+-]?\d{1,3}(\.\d+)?$/;
const PAIR = /^\s*\(?\s*([+-]?\d{1,3}\.\d+)\s*[,\s]\s*([+-]?\d{1,3}\.\d+)\s*\)?\s*$/;
const round = (text) => String(Number(Number(text).toFixed(6)));

// Google Maps copies both numbers together: "18.52043, 73.85674". Pasted in one box, they fill both.
const fillBoth = (value) => {
  const pair = value.match(PAIR);
  return pair ? { latitude: round(pair[1]), longitude: round(pair[2]) } : {};
};
export const GPS_FIELDS = [
  { name: 'latitude', label: 'Latitude', required: true, inputMode: 'decimal', autoComplete: 'off', placeholder: '18.520430', fill: fillBoth },
  { name: 'longitude', label: 'Longitude', required: true, inputMode: 'decimal', autoComplete: 'off', placeholder: '73.856744', fill: fillBoth },
];

const read = (form) => [form.latitude, form.longitude].map((value) => String(value ?? '').trim());
const inIndia = (lat, lng) => lat >= 6 && lat <= 38 && lng >= 68 && lng <= 98;

// What is wrong with the two numbers, or ''. A wrong place would break the live map and the arrival check of the driver.
export function checkGps(form) {
  const [lat, lng] = read(form);
  if (!lat || !lng) return 'Enter the latitude and longitude.';
  if (!NUMBER.test(lat) || !NUMBER.test(lng)) return 'Latitude and longitude must be numbers, for example 18.520430 and 73.856744.';
  if (inIndia(Number(lat), Number(lng))) return '';
  return inIndia(Number(lng), Number(lat)) ? 'Latitude and longitude are exchanged. Latitude is the smaller number, for example 18.520430.'
    : 'This place is not in India. Check the latitude and longitude.';
}

const link = 'inline-flex items-center gap-1 font-bold text-naam-green underline underline-offset-2 hover:text-naam-green-dark';

export function LocationHelp({ form, itemName }) {
  const [lat, lng] = read(form);
  const wrong = lat && lng ? checkGps(form) : '';
  const isReady = lat && lng && !wrong;
  // About 11 metres for 4 digits. Less is too rough for the arrival check of 100 metres.
  const isRough = isReady && [lat, lng].some((n) => (n.split('.')[1] || '').length < 4);
  const place = [form.name, form.taluka, form.district, form.pincode].filter(Boolean).join(', ');
  const search = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : 'https://www.google.com/maps';

  return (
    <div className="mt-3 space-y-3 text-xs leading-relaxed text-slate-600">
      {wrong && <p role="status" className="font-semibold text-red-600">{wrong}</p>}
      {isReady && (
        <p>
          <a href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`} target="_blank" rel="noreferrer" className={link}>
            Check this place on Google Maps <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </p>
      )}
      {isRough && <p className="font-semibold text-naam-amber">These numbers are short, so the place is not exact. Copy the full numbers from Google Maps.</p>}
      <div className="rounded-lg border border-naam-border bg-white p-3">
        <p className="font-bold text-slate-900">How to get the latitude and longitude</p>
        <p className="mt-2 font-semibold text-slate-700">On a computer</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li><a href={search} target="_blank" rel="noreferrer" className={link}>Open Google Maps <ExternalLink className="h-3.5 w-3.5" /></a> and find the {itemName}.</li>
          <li>Zoom in and right-click the exact place where the truck will stop.</li>
          <li>Click the two numbers at the top of the menu, for example <span className="font-mono">18.52043, 73.85674</span>. They are copied.</li>
          <li>Paste them in the Latitude box. Both boxes are filled.</li>
        </ol>
        <p className="mt-2 font-semibold text-slate-700">On a phone</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open the Google Maps app and find the {itemName}.</li>
          <li>Touch and hold the exact place until a red pin comes.</li>
          <li>Copy the two numbers from the search box or the details of the pin, and paste them in the Latitude box.</li>
        </ol>
      </div>
    </div>
  );
}
