import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Truck, Warehouse } from 'lucide-react';
import { Marker, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { DELIVERY_STATUSES, estimateEta, formatDistance, timeAgo } from '../../utils/geoAndFormat';
import { cut, hasArrived, locate, tripProgress } from '../../services/roadRoute';

const FAR_METERS = 2000; // a bigger gap than this is not driven on the map, the truck is just placed there
export const MAP_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors | Routes: <a href="https://project-osrm.org">OSRM</a>';

const pin = (html, size) => L.divIcon({
  className: 'naam-custom-marker', html, iconSize: [size, size], iconAnchor: [size / 2, size / 2], popupAnchor: [0, -size / 2],
});
const circle = 'display:flex;align-items:center;justify-content:center;border-radius:9999px;box-shadow:0 4px 12px rgba(15,23,42,.35);';

export const stopIcon = (number, isSelected) => pin(
  `<div style="${circle}width:30px;height:30px;background:${isSelected ? '#0E552B' : '#64748B'};border:3px solid ${isSelected ? '#D97706' : '#fff'};color:#fff;font:800 13px sans-serif">${number}</div>`, 30);

export const godownIcon = pin(`<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;background:#0F172A;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.35);">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
      <path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>
    </svg>
  </div>`, 34);

const truckIcons = {};
export function truckIcon(status, isSelected = false) {
  const key = `${status}${isSelected}`;
  const isMoving = status === DELIVERY_STATUSES.IN_TRANSIT;
  const color = { [DELIVERY_STATUSES.FLAGGED]: '#DC2626', [DELIVERY_STATUSES.IN_TRANSIT]: '#D97706', [DELIVERY_STATUSES.COMPLETED]: '#0E552B' }[status] || '#7C3AED';
  const size = isSelected ? 62 : 52;
  // A truck seen from above, front side up. The colour of its load box shows the status.
  truckIcons[key] ??= pin(`
    <div style="position:relative;width:${size}px;height:${size}px">
      ${isMoving ? `<span class="truck-pulse-ring" style="position:absolute;inset:8px;border-radius:9999px;background:${color};opacity:.45"></span>` : ''}
      ${isSelected ? `<span style="position:absolute;inset:0;border-radius:9999px;background:rgba(255,255,255,.65);border:2.5px solid ${color}"></span>` : ''}
      <div class="truck-heading" style="position:absolute;inset:0;transition:transform .4s linear">
        <svg style="position:absolute;inset:0;margin:auto;filter:drop-shadow(0 0 2.5px rgba(15,23,42,.55))" width="${size - 8}" height="${size - 8}" viewBox="0 0 56 56">
          <g fill="#0F172A"><rect x="14.5" y="9" width="4" height="8" rx="1.6"/><rect x="37.5" y="9" width="4" height="8" rx="1.6"/><rect x="13.5" y="37" width="4" height="10" rx="1.6"/><rect x="38.5" y="37" width="4" height="10" rx="1.6"/></g>
          <path d="M16.5 12.5l-4-1.5M39.5 12.5l4-1.5" stroke="#0F172A" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M17 18V8.500Q17 2 23 2h10q6 0 6 6.500V18z" fill="#fff" stroke="#0F172A" stroke-width="1.6"/>
          <path d="M19.500 11.500Q19.500 7.500 22.500 7.500h11q3 0 3 4l-1.200 2.500H20.700z" fill="#1E3A5F"/>
          <path d="M20 4.600l2.600-1M36 4.600l-2.600-1" stroke="#FBBF24" stroke-width="2" stroke-linecap="round"/>
          <rect x="24" y="17" width="8" height="4" fill="#0F172A"/>
          <rect x="15.500" y="19.500" width="25" height="34" rx="2.500" fill="${color}" stroke="#fff" stroke-width="2"/>
          <path d="M20.500 25v23M28 25v23M35.500 25v23" stroke="#fff" stroke-opacity=".45" stroke-width="1.500" stroke-linecap="round"/>
          <path d="M18 53h4M34 53h4" stroke="#EF4444" stroke-width="2.200" stroke-linecap="round"/>
        </svg>
      </div>
    </div>`, size);
  return truckIcons[key];
}

// Direction from one place to the next, in degrees
function bearing([lat1, lng1], [lat2, lng2]) {
  return (Math.atan2((lng2 - lng1) * Math.cos((lat1 * Math.PI) / 180), lat2 - lat1) * 180) / Math.PI;
}

// The truck glides from its last GPS position to the new one: along the route if there is one.
// It moves only when a new position came, so it stands still when the vehicle stops or the signal is lost.
export function MovingTruck({ delivery, route = null, isSelected = false, follow = false, onClick, children }) {
  const map = useMap();
  const truck = delivery.currentCoords;
  const arrived = hasArrived(delivery);
  const [start] = useState(truck);
  const shown = useRef(null);
  const marker = useRef(null);
  const doneLine = useRef(null);
  const leftLine = useRef(null);
  const heading = useRef(null); // degrees: 0 = up (north), 90 = right (east)
  const turnedAt = useRef(null);
  const showHeading = () => {
    const picture = marker.current?.getElement()?.querySelector('.truck-heading');
    if (picture) picture.style.transform = `rotate(${heading.current || 0}deg)`;
  };
  const turn = (degrees) => {
    const now = heading.current ?? degrees;
    heading.current = now + ((((degrees - now) % 360) + 540) % 360) - 180; // the shorter way round
    showHeading();
  };
  useEffect(showHeading); // the icon is drawn again when the status or selection changes
  const followNow = useRef(follow);
  followNow.current = follow;

  // Seconds between the last two GPS positions. The truck uses the same time on the map, so it has its real speed.
  const gpsAt = new Date(delivery.locationAt).getTime();
  const gps = useRef({ at: gpsAt, gap: 0 });
  useEffect(() => {
    if (gpsAt !== gps.current.at) gps.current = { at: gpsAt, gap: gpsAt - gps.current.at };
  }, [gpsAt]);

  useEffect(() => {
    const from = shown.current || truck;
    const onRoad = route && !arrived;
    const place = (point) => {
      const { along } = locate(route, point);
      const [lat, lng] = cut(route, along).point;
      return { along, side: [point[0] - lat, point[1] - lng] };
    };
    const [a, b] = onRoad ? [place(from), place(truck)] : [];
    const mix = (x, y, t) => x + (y - x) * t;
    let lastLines = -Infinity;
    let lastTurn = -Infinity;

    // The front of the truck points along the road. Away from the road, it points where the vehicle moves.
    const nearRoad = onRoad && Math.max(...[from, truck].map((point) => locate(route, point).off)) < 60;
    const goesBack = nearRoad && b.along < a.along - 15;
    const face = (at) => {
      if (route && (nearRoad || heading.current === null)) {
        const along = onRoad ? locate(route, at).along : route.total;
        turn(bearing(cut(route, Math.max(0, Math.min(along, route.total - 12))).point, cut(route, along + 12).point) + (goesBack ? 180 : 0));
        turnedAt.current = at;
      } else if (!turnedAt.current) turnedAt.current = at;
      else if (L.latLng(turnedAt.current).distanceTo(at) > 10) {
        turn(bearing(turnedAt.current, at));
        turnedAt.current = at;
      }
    };

    const draw = (t, now) => {
      const cutNow = onRoad && cut(route, mix(a.along, b.along, t));
      const at = [0, 1].map((k) => (onRoad ? cutNow.point[k] + mix(a.side[k], b.side[k], t) : mix(from[k], truck[k], t)));
      shown.current = at;
      marker.current?.setLatLng(at);
      if (t === 1 || now - lastTurn > 100) {
        lastTurn = now;
        face(at);
      }
      if (route && (t === 1 || now - lastLines > 200)) {
        lastLines = now;
        doneLine.current?.setLatLngs(onRoad ? [...cutNow.done, at] : route.path);
        leftLine.current?.setLatLngs(onRoad ? [at, ...cutNow.left] : []);
      }
      if (followNow.current === true) map.setView(at, map.getZoom(), { animate: false });
    };

    const jump = L.latLng(from).distanceTo(truck);
    const wasLost = gps.current.gap > 30000 && jump > 300; // the signal was lost for some time
    if (!jump || jump > FAR_METERS || wasLost) {
      draw(1, 0);
      return undefined;
    }
    const moveMs = Math.max(1500, Math.min(12000, gps.current.gap * 1.1));
    let frame;
    const began = performance.now();
    const step = (now) => {
      const t = Math.max(0, Math.min(1, (now - began) / moveMs));
      draw(t, now);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [truck[0], truck[1], route, arrived, map]);

  return (
    <>
      {route && <Polyline ref={doneLine} positions={NONE} pathOptions={DONE_STYLE} />}
      {route && <Polyline ref={leftLine} positions={NONE} pathOptions={LEFT_STYLE} />}
      <Marker ref={marker} position={start} icon={truckIcon(delivery.status, isSelected)} zIndexOffset={1000} eventHandlers={onClick ? { click: onClick } : undefined}>
        {children}
      </Marker>
    </>
  );
}
const NONE = []; // the same list every time, so a screen refresh does not clear the lines
const DONE_STYLE = { color: '#0E552B', weight: 5, opacity: 0.9 };
const LEFT_STYLE = { color: '#D97706', weight: 4, opacity: 0.9, dashArray: '8 7' };

// follow: true = zoomed in, the truck stays in the middle; false = full route with all stops;
// 'free' = the user moved the map by hand, so it is left alone.
export function RouteCamera({ delivery, deliveries, route, follow, setFollow }) {
  const map = useMap();
  const truck = delivery.currentCoords;
  const lastTruck = useRef(truck);

  useMapEvents({ dragstart: () => setFollow('free') });

  useEffect(() => {
    if (follow === 'free') return;
    if (follow) map.setView(truck, Math.max(map.getZoom(), 15), { animate: false });
    else {
      const stops = deliveries.filter((d) => d.tripId === delivery.tripId).map((d) => d.destinationCoords);
      map.fitBounds(L.latLngBounds([...route.path, ...stops, truck]), { padding: [40, 40], maxZoom: 16, animate: false });
    }
  }, [map, delivery.id, route.isRoad, follow]);

  // Truck drove out of the picture: move the map. The user's own zoom and drag are respected.
  useEffect(() => {
    const view = map.getBounds();
    if (!follow && view.contains(lastTruck.current) && !view.contains(truck)) map.panTo(truck);
    lastTruck.current = truck;
  }, [truck[0], truck[1]]);

  return (
    <div className="leaflet-top leaflet-left" style={{ left: 46 }}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setFollow(follow !== true); }}
        onDoubleClick={(e) => e.stopPropagation()}
        className="leaflet-control flex items-center gap-1.5 rounded-lg border border-naam-border bg-white px-2.5 py-1.5 text-[11px] font-bold text-naam-green shadow"
      >
        <Truck className="h-3.5 w-3.5" />
        {follow === true ? 'Show Full Route' : 'Follow Truck'}
      </button>
    </div>
  );
}

// FROM godown -> TO village, with a small truck that shows how much is covered
export function FromTo({ delivery, route }) {
  const { left, percent } = tripProgress(delivery, route);
  const started = delivery.verification.stage1Dispatch.verified;
  const arrived = hasArrived(delivery);
  // Small steps glide. A big step (lost signal) is shown at once.
  const last = useRef(percent);
  const glide = Math.abs(percent - last.current) <= 10 ? 'duration-[2000ms]' : 'duration-0';
  useEffect(() => { last.current = percent; }, [percent]);
  return (
    <div className="space-y-2.5 text-xs">
      <div className="flex items-start gap-2">
        <Warehouse className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <p className="min-w-0"><span className="block text-[10px] font-bold uppercase text-slate-400">From</span><strong className="text-slate-900">{delivery.sourceName}</strong></p>
      </div>
      <div className="px-3" role="img" aria-label={`${percent}% of the way covered`}>
        <div className="relative h-1.5 rounded-full bg-amber-200">
          <div className={`h-full rounded-full bg-naam-green transition-[width] ${glide} ease-linear`} style={{ width: `${percent}%` }} />
          <span className={`absolute top-1/2 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-naam-amber text-white shadow transition-[left] ${glide} ease-linear`} style={{ left: `${percent}%` }}>
            <Truck className="h-3 w-3" />
          </span>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-naam-green" />
        <p className="min-w-0">
          <span className="block text-[10px] font-bold uppercase text-slate-400">To{delivery.tripLotCount > 1 && ` (Stop ${delivery.stopNumber} of ${delivery.tripLotCount})`}</span>
          <strong className="text-naam-green">{delivery.destinationName}</strong>
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center text-[11px] text-slate-500">
        <p>{route.isRoad ? 'Road Left' : 'Straight Line'}<strong className="block text-xs text-slate-900">{arrived ? 'Reached' : formatDistance(left)}</strong></p>
        <p>Time (about)<strong className="block text-xs text-slate-900">{arrived ? 'Reached' : estimateEta(Math.max(left, 101))}</strong></p>
        <p>Last GPS<strong className="block text-xs text-slate-900">{started ? timeAgo(delivery.locationAt) : 'Not started'}</strong></p>
      </div>
    </div>
  );
}
