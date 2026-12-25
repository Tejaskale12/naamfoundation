import { useEffect, useState } from 'react';
import { calculateDistanceMeters as distance } from '../utils/geoAndFormat';

// Free road routes by OSRM (OpenStreetMap roads). No key, no account, no payment.
// Its rule: at most 1 request per second. So one route is asked once per stop and kept,
// and asked again only when the vehicle leaves that road. Only coordinates are sent.
const URL = 'https://router.project-osrm.org/route/v1/driving/';
const OFF_ROAD_METERS = 500;
const RETRY_MS = 60000;

const routes = new Map(); // delivery id -> { key, askedAt, askedFrom, route }
const straight = new Map(); // delivery id -> straight line, until the road is known
let nextRequestAt = 0;

export const hasArrived = (d) => d.verification.stage2GpsArrival.verified;

// path = list of [lat, lng]; startAt = metres of path that the vehicle has already covered
function makeRoute(path, startAt, isRoad) {
  const meters = [0];
  for (let i = 1; i < path.length; i += 1) meters.push(meters[i - 1] + distance(path[i - 1], path[i]));
  const total = meters[meters.length - 1];
  return { path, meters, total, startAt: Math.min(startAt, total), isRoad };
}

// Where on the route is this point? Looks only at the part that is not covered yet.
export function locate(route, point) {
  const { path, meters, startAt, total } = route;
  const squeeze = Math.cos((point[0] * Math.PI) / 180);
  let best = { gap: Infinity, along: total };
  for (let i = 1; i < path.length; i += 1) {
    if (meters[i] >= startAt) {
      const [a, b] = [path[i - 1], path[i]];
      const [dx, dy] = [(b[1] - a[1]) * squeeze, b[0] - a[0]];
      const [px, py] = [(point[1] - a[1]) * squeeze, point[0] - a[0]];
      const size = dx * dx + dy * dy;
      const t = size ? Math.max(0, Math.min(1, (px * dx + py * dy) / size)) : 0;
      const gap = Math.hypot(px - t * dx, py - t * dy);
      if (gap < best.gap) best = { gap, along: meters[i - 1] + t * (meters[i] - meters[i - 1]) };
    }
  }
  const along = Math.max(startAt, best.along);
  return { along, off: distance(point, cut(route, along).point) };
}

// Cuts the route into the covered part and the part that is left
export function cut({ path, meters }, along) {
  let i = meters.findIndex((m) => m >= along);
  if (i < 0) i = path.length - 1;
  if (i === 0) return { point: path[0], done: [path[0]], left: path };
  const t = (along - meters[i - 1]) / (meters[i] - meters[i - 1] || 1);
  const point = [0, 1].map((k) => path[i - 1][k] + (path[i][k] - path[i - 1][k]) * t);
  return { point, done: [...path.slice(0, i), point], left: [point, ...path.slice(i)] };
}

// Godown -> stops already reached -> vehicle now -> this village
function placesOf(delivery, deliveries) {
  const arrivedAt = (d) => new Date(d.verification.stage2GpsArrival.timestamp).getTime();
  const reached = deliveries
    .filter((d) => d.tripId === delivery.tripId && d.id !== delivery.id && hasArrived(d))
    .filter((d) => !hasArrived(delivery) || arrivedAt(d) < arrivedAt(delivery))
    .sort((a, b) => arrivedAt(a) - arrivedAt(b));
  const places = [delivery.sourceCoords, ...reached.map((d) => d.destinationCoords)];
  const lastPlace = places[places.length - 1];
  if (!hasArrived(delivery) && distance(lastPlace, delivery.currentCoords) > 50) places.push(delivery.currentCoords);
  const vehicleAt = hasArrived(delivery) ? places.length : places.length - 1;
  return {
    key: `${hasArrived(delivery)}|${reached.map((d) => d.id)}|${delivery.destinationCoords}`,
    places: [...places, delivery.destinationCoords],
    vehicleAt,
  };
}

function straightRoute({ places, vehicleAt }) {
  let covered = 0;
  for (let i = 1; i <= vehicleAt; i += 1) covered += distance(places[i - 1], places[i]);
  return makeRoute(places, covered, false);
}

async function askRoad({ places, vehicleAt }) {
  const wait = Math.max(0, nextRequestAt - Date.now());
  nextRequestAt = Date.now() + wait + 1100;
  await new Promise((done) => { setTimeout(done, wait); });
  const points = places.map(([lat, lng]) => `${lng},${lat}`).join(';');
  const response = await fetch(`${URL}${points}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('No road route');
  const [road] = (await response.json()).routes;
  const covered = road.legs.slice(0, vehicleAt).reduce((sum, leg) => sum + leg.distance, 0);
  return makeRoute(road.geometry.coordinates.map(([lng, lat]) => [lat, lng]), covered, true);
}

// Road route of one stop. Shows a straight line until the road is known, or if the service is down.
export function useRoadRoute(delivery, deliveries) {
  const [, redraw] = useState(0);
  const plan = delivery && placesOf(delivery, deliveries);
  let saved = delivery && routes.get(delivery.id);
  if (saved?.key !== plan?.key) saved = null;

  useEffect(() => {
    if (!delivery) return;
    const truck = delivery.currentCoords;
    const age = saved ? Date.now() - saved.askedAt : Infinity;
    const leftRoad = saved?.route && !hasArrived(delivery) && age > RETRY_MS / 2
      && distance(saved.askedFrom, truck) > OFF_ROAD_METERS && locate(saved.route, truck).off > OFF_ROAD_METERS;
    if (saved && !leftRoad && (saved.route || age < RETRY_MS)) return;

    const entry = { key: plan.key, askedAt: Date.now(), askedFrom: truck, route: saved?.route };
    routes.set(delivery.id, entry);
    askRoad(plan)
      .then((route) => { entry.route = route; })
      .catch(() => { entry.route = null; }) // straight line; asked again after a minute
      .finally(() => redraw((n) => n + 1));
  }, [delivery?.id, delivery?.locationAt, plan?.key]);

  if (!delivery) return null;
  if (saved?.route) return saved.route;
  // Keep the same object while nothing changed, so the map does not redraw
  const id = `${plan.places}`;
  if (straight.get(delivery.id)?.id !== id) straight.set(delivery.id, { id, route: straightRoute(plan) });
  return straight.get(delivery.id).route;
}

// Numbers for the From -> To card
export function tripProgress(delivery, route) {
  if (hasArrived(delivery)) return { left: 0, percent: 100 };
  if (!delivery.verification.stage1Dispatch.verified) return { left: route.total, percent: 0 };
  const { along } = locate(route, delivery.currentCoords);
  return { left: route.total - along, percent: route.total ? Math.round((along / route.total) * 100) : 0 };
}

// Test drive: the place on the road that is this many metres further
export function nextTestPlace(delivery, meters) {
  const { currentCoords: here, destinationCoords: village } = delivery;
  const route = routes.get(delivery.id)?.route;
  if (route) {
    const along = locate(route, here).along + meters;
    if (along < route.total) return cut(route, along).point;
  }
  const part = Math.min(1, meters / (distance(here, village) || 1));
  return here.map((v, i) => v + (village[i] - v) * part);
}
