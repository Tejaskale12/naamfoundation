import React, { useEffect, useState } from 'react';
import { CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { AlertTriangle, CheckCircle2, LocateFixed, MapPin, Search } from 'lucide-react';
import { getLocation } from '../../services/api';
import { findPincode, findVillageNear, searchPlaces } from '../../services/placeSearch';
import { calculateDistanceMeters } from '../../utils/geoAndFormat';

const MAHARASHTRA = [19.0, 75.5];
const PIN = L.divIcon({
  className: '',
  iconSize: [30, 40],
  iconAnchor: [15, 40],
  html: `<svg width="30" height="40" viewBox="0 0 30 40"><path d="M15 0C6.7 0 0 6.7 0 15c0 11 15 25 15 25s15-14 15-25C30 6.7 23.3 0 15 0z" fill="#0f5c2e" stroke="#fff" stroke-width="1.5"/><circle cx="15" cy="15" r="5.5" fill="#fff"/></svg>`,
});
const round = (n) => Number(n.toFixed(6));

function ClickToPin({ onPick }) {
  useMapEvents({ click: ({ latlng }) => onPick(latlng) });
  return null;
}

// Moves the map after a search or a new pincode. A click on the map does not move it.
function MoveTo({ target }) {
  const map = useMap();
  useEffect(() => {
    // Without animation: closing the form while the map still moves would give an error
    if (target) map.setView(target.point, target.zoom, { animate: false });
  }, [map, target]);
  return null;
}

// Search a place, or click the map, to mark its exact location. Nobody has to type GPS numbers.
// onPick gets { latitude, longitude } and, after a search, also the place found and the place found before it.
// pincode, village: what was typed or selected in the form. The map goes there, but the admin sets the exact pin:
// the live map and the arrival check of the driver need the real place, not the middle of an area.
const FAR_METERS = 40000;

export default function MapPicker({ latitude, longitude, onPick, pincode = '', village = '' }) {
  const filled = latitude !== '' && longitude !== '';
  const point = [Number(latitude), Number(longitude)];
  const hasPin = filled && Math.abs(point[0]) <= 90 && Math.abs(point[1]) <= 180;

  const [start] = useState(hasPin ? { center: point, zoom: 16 } : { center: MAHARASHTRA, zoom: 6 });
  const [target, setTarget] = useState(null);
  const [text, setText] = useState('');
  const [results, setResults] = useState(null); // null = not searched yet
  const [lastPlace, setLastPlace] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [area, setArea] = useState(null); // { pincode, village, point, label, note }

  useEffect(() => {
    if (!/^[1-9]\d{5}$/.test(pincode)) return undefined;
    let current = true; // false when the pincode or village changes again, or the form is closed
    const show = (point, zoom, label, note = '') => {
      if (!current) return;
      setArea({ pincode, village, point, label, note });
      if (point) setTarget({ point, zoom });
    };
    (async () => {
      const middle = await findPincode(pincode);
      if (!middle) return show(null, 0, '', `The map does not know pincode ${pincode}. Search the place instead.`);
      if (!village) return show(middle.point, 13, `Pincode ${pincode}`);
      const place = await findVillageNear(village, middle.point);
      return place ? show(place.point, 15, village)
        : show(middle.point, 13, `Pincode ${pincode}`, `The map does not know the village ${village}. This is the area of its pincode: find the village and click it.`);
    })().catch(() => show(null, 0, '', 'The map cannot show this pincode now. Search the place, or find it on the map.'));
    return () => { current = false; };
  }, [pincode, village]);
  const shown = area && area.pincode === pincode ? area : null;
  const farKm = hasPin && shown?.point ? Math.round(calculateDistanceMeters(point, shown.point) / 1000) : 0;

  const pin = (latlng) => {
    const { lat, lng } = latlng.wrap(); // the zoomed out map shows the world more than once
    onPick({ latitude: round(lat), longitude: round(lng) });
  };
  const run = async (action) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };
  const search = () => text.trim() && !busy && run(async () => {
    setResults(null);
    setResults(await searchPlaces(text.trim()));
  });
  const choose = (place) => {
    setResults(null);
    setTarget({ point: [place.latitude, place.longitude], zoom: 16 });
    onPick({ latitude: round(place.latitude), longitude: round(place.longitude) }, place, lastPlace);
    setLastPlace(place);
  };
  const useMyLocation = () => run(async () => {
    const here = await getLocation();
    setTarget({ point: [here.latitude, here.longitude], zoom: 16 });
    onPick({ latitude: round(here.latitude), longitude: round(here.longitude) });
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="place-search" className="block text-xs font-semibold text-slate-700">Search on Map</label>
        <span role="status" className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${hasPin ? 'bg-emerald-50 text-naam-green' : 'bg-amber-50 text-naam-amber'}`}>
          {hasPin ? <CheckCircle2 className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
          {hasPin ? 'Pin is set' : 'Pin is not set'}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          id="place-search"
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // Enter searches, it must not save the form
            search();
          }}
          placeholder="Village, taluka or address"
          className="input-field min-w-[180px] flex-1"
        />
        <button type="button" onClick={search} disabled={busy || !text.trim()} className="btn-primary text-xs">
          <Search className="h-4 w-4" />
          <span>{busy ? 'Please wait...' : 'Search'}</span>
        </button>
        <button type="button" onClick={useMyLocation} disabled={busy} className="btn-secondary text-xs">
          <LocateFixed className="h-4 w-4" />
          <span>My Location</span>
        </button>
      </div>
      {error && <p role="alert" className="text-xs font-semibold text-red-600">{error}</p>}
      {results && (
        <div className="max-h-40 overflow-y-auto rounded-lg border border-naam-border bg-white">
          {results.length === 0 && <p className="p-3 text-xs text-slate-500">No place found. Try the taluka name, or click the place on the map.</p>}
          {results.map((place) => (
            <button key={place.id} type="button" onClick={() => choose(place)} className="block w-full border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-emerald-50">
              <span className="block font-bold text-slate-900">{place.name}</span>
              <span className="block text-[11px] text-slate-500">{place.fullName}</span>
            </button>
          ))}
        </div>
      )}
      <div className="isolate h-72 overflow-hidden lg:h-80 rounded-xl border border-naam-border">
        <MapContainer center={start.center} zoom={start.zoom} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToPin onPick={pin} />
          <MoveTo target={target} />
          {shown?.point && (
            <CircleMarker center={shown.point} radius={9} interactive={false} pathOptions={{ color: '#d97706', weight: 3, fillColor: '#fbbf24', fillOpacity: 0.35 }}>
              <Tooltip permanent direction="top" offset={[0, -10]}>{shown.label}</Tooltip>
            </CircleMarker>
          )}
          {hasPin && <Marker position={point} icon={PIN} draggable eventHandlers={{ dragend: (e) => pin(e.target.getLatLng()) }} />}
        </MapContainer>
      </div>
      <p className="text-[11px] text-slate-500">
        {hasPin ? 'The pin marks the place. Click the map or drag the pin to change it.'
          : shown?.point ? 'The map shows the area. Now click the exact place to set the pin.' : 'Type the pincode or search the place. Then click the exact place to set the pin.'}
      </p>
      {shown?.note && <p role="status" className="text-[11px] font-semibold text-naam-amber">{shown.note}</p>}
      {farKm * 1000 > FAR_METERS && (
        <p role="alert" className="flex items-start gap-1.5 text-xs font-semibold text-red-600">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>The pin is {farKm} km away from pincode {pincode}. Click the correct place on the map.</span>
        </p>
      )}
    </div>
  );
}
