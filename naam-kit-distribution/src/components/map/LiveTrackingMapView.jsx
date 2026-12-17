import React, { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  Circle,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import {
  Truck,
  Warehouse,
  MapPin,
  Navigation,
  Radio,
  ShieldCheck,
  Lock,
  Unlock,
  FastForward,
  Target,
  Eye,
  Smartphone,
  Gauge,
  Clock,
  KeyRound,
  Package,
  Filter,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DELIVERY_STATUSES,
  GEOFENCE_RADIUS_METERS,
  isWithinGeofence,
  formatDistance,
  estimateEta,
  formatCoordinates,
} from '../../utils/geoAndFormat';
import { StatusBadge } from '../common/StatusBadge';

const MAHARASHTRA_CENTER = [18.35, 74.95];

// Custom SVG Leaflet DivIcons
function createGodownIcon() {
  return L.divIcon({
    className: 'naam-custom-marker',
    html: `
      <div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:10px;background:#0F172A;border:2.5px solid #FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.35);">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
          <path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>
        </svg>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

function createVillageIcon(isSelectedTarget = false) {
  const bg = isSelectedTarget ? '#0E552B' : '#15703A';
  const ring = isSelectedTarget ? '#D97706' : '#FFFFFF';
  return L.divIcon({
    className: 'naam-custom-marker',
    html: `
      <div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${bg};border:3px solid ${ring};box-shadow:0 4px 12px rgba(14,85,43,0.35);">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
          <circle cx="12" cy="10" r="3"/>
        </svg>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

function createTruckIcon(status, isSelected = false) {
  const isTransit = status === DELIVERY_STATUSES.IN_TRANSIT;
  const isFlagged = status === DELIVERY_STATUSES.FLAGGED;
  const isCompleted = status === DELIVERY_STATUSES.COMPLETED;

  const bg = isFlagged
    ? '#DC2626'
    : isTransit
    ? '#D97706'
    : isCompleted
    ? '#0E552B'
    : '#7C3AED';

  const size = isSelected ? 42 : 36;
  const half = size / 2;

  return L.divIcon({
    className: 'naam-custom-marker',
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;">
        ${
          isTransit
            ? `<span class="truck-pulse-ring" style="position:absolute;inset:-4px;border-radius:9999px;background:${bg};opacity:0.45;"></span>`
            : ''
        }
        <div style="position:relative;z-index:2;display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid ${
      isSelected ? '#0F172A' : '#FFFFFF'
    };box-shadow:0 6px 16px rgba(15,23,42,0.35);">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/>
            <path d="M15 18H9"/>
            <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/>
            <circle cx="17" cy="18" r="2"/>
            <circle cx="7" cy="18" r="2"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [half, half],
    popupAnchor: [0, -half],
  });
}

// Controller component to smoothly fly the map to the selected delivery
function MapFlyController({ coords, zoom = 11 }) {
  const map = useMap();

  useEffect(() => {
    if (Array.isArray(coords) && coords.length === 2) {
      map.flyTo(coords, zoom, {
        duration: 1.0,
        easeLinearity: 0.25,
      });
    }
  }, [coords?.[0], coords?.[1], zoom, map]);

  return null;
}

export default function LiveTrackingMapView() {
  const {
    godowns,
    villages,
    deliveries,
    selectedMapDeliveryId,
    setSelectedMapDeliveryId,
    advanceTruckAlongRoute,
    simulateArrivalInsideGeofence,
    setAuditDeliveryId,
    setActiveView,
    currentUser,
  } = useApp();

  const [filterMode, setFilterMode] = useState('active'); // 'active' | 'all'

  const filteredOrders = useMemo(() => {
    if (filterMode === 'all') return deliveries;
    return deliveries.filter(
      (d) =>
        d.status === DELIVERY_STATUSES.IN_TRANSIT ||
        d.status === DELIVERY_STATUSES.ASSIGNED ||
        d.status === DELIVERY_STATUSES.RECEIVED ||
        d.status === DELIVERY_STATUSES.FLAGGED
    );
  }, [deliveries, filterMode]);

  const selectedDelivery = useMemo(() => {
    return (
      deliveries.find((d) => d.id === selectedMapDeliveryId) ||
      filteredOrders[0] ||
      deliveries[0] ||
      null
    );
  }, [deliveries, selectedMapDeliveryId, filteredOrders]);

  const selectedTelemetry = useMemo(() => {
    if (!selectedDelivery) return null;
    const geo = isWithinGeofence(
      selectedDelivery.currentCoords,
      selectedDelivery.destinationCoords,
      GEOFENCE_RADIUS_METERS
    );
    const eta = estimateEta(geo.distanceMeters, selectedDelivery.speedKmph);
    return {
      ...geo,
      eta,
    };
  }, [selectedDelivery]);

  const godownIcon = useMemo(() => createGodownIcon(), []);

  // Split selected route into traversed (Source -> Current) and remaining (Current -> Destination)
  const selectedRouteSegments = useMemo(() => {
    if (!selectedDelivery) return { traversed: [], remaining: [] };
    const { sourceCoords, currentCoords, destinationCoords } = selectedDelivery;
    return {
      traversed: [sourceCoords, currentCoords],
      remaining: [currentCoords, destinationCoords],
    };
  }, [selectedDelivery]);

  const targetZoom = useMemo(() => {
    if (!selectedDelivery || !selectedTelemetry) return 8;
    if (selectedTelemetry.within) return 16;
    if (selectedDelivery.status === DELIVERY_STATUSES.IN_TRANSIT) return 10;
    return 11;
  }, [selectedDelivery, selectedTelemetry]);

  return (
    <div className="flex h-full min-h-[calc(100vh-65px)] w-full flex-col lg:flex-row">
      {/* Left Sidebar: Active Orders & Telemetry Panel */}
      <aside className="flex w-full shrink-0 flex-col border-b border-naam-border bg-white lg:h-full lg:w-[390px] lg:border-b-0 lg:border-r xl:w-[420px]">
        {/* Sidebar Header & Filter */}
        <div className="border-b border-naam-border bg-slate-50/90 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-naam-green text-white">
                <Radio className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Live Fleet Telemetry
                </h2>
                <p className="text-[11px] text-slate-500">
                  Click an order to fly to truck &amp; geofence
                </p>
              </div>
            </div>

            <div className="inline-flex rounded-lg border border-naam-border bg-white p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFilterMode('active')}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  filterMode === 'active'
                    ? 'bg-naam-green text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  filterMode === 'all'
                    ? 'bg-naam-green text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({deliveries.length})
              </button>
            </div>
          </div>
        </div>

        {/* Selected Order Telemetry & Demo Simulation Controls */}
        {selectedDelivery && selectedTelemetry && (
          <div className="border-b border-naam-border bg-emerald-50/40 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-slate-900">
                    {selectedDelivery.id}
                  </span>
                  <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 border border-slate-200">
                    {selectedDelivery.sealNumber}
                  </span>
                </div>
                <p className="mt-0.5 text-xs font-bold text-naam-green">
                  {selectedDelivery.destinationName}
                </p>
                <p className="text-[11px] text-slate-500">
                  From {selectedDelivery.sourceName}
                </p>
              </div>
              <StatusBadge status={selectedDelivery.status} compact />
            </div>

            {/* Live Telemetry Grid */}
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-naam-border bg-white p-2.5">
                <p className="text-[10px] font-semibold uppercase text-slate-400">
                  Truck &amp; Driver
                </p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {selectedDelivery.truckReg}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {selectedDelivery.driverName}
                </p>
              </div>

              <div className="rounded-lg border border-naam-border bg-white p-2.5">
                <p className="text-[10px] font-semibold uppercase text-slate-400">
                  NM Village Coordinator
                </p>
                <p className="mt-0.5 truncate font-bold text-slate-900">
                  {selectedDelivery.coordinatorName}
                </p>
                <p className="text-[11px] text-slate-500">
                  {selectedDelivery.dispatchedQty} × {selectedDelivery.kitTitle}
                </p>
              </div>

              <div className="rounded-lg border border-naam-border bg-white p-2.5">
                <p className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-400">
                  <Gauge className="h-3 w-3 text-naam-amber" />
                  Speed &amp; Distance
                </p>
                <p className="mt-0.5 font-bold text-slate-900">
                  {selectedDelivery.speedKmph} km/h •{' '}
                  {formatDistance(selectedTelemetry.distanceMeters)}
                </p>
                <p className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Clock className="h-3 w-3" />
                  ETA: {selectedTelemetry.eta}
                </p>
              </div>

              <div
                className={`rounded-lg border p-2.5 ${
                  selectedTelemetry.within
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-600">
                  {selectedTelemetry.within ? (
                    <Unlock className="h-3 w-3 text-naam-green" />
                  ) : (
                    <Lock className="h-3 w-3 text-naam-amber" />
                  )}
                  100m Geofence
                </p>
                <p
                  className={`mt-0.5 text-xs font-extrabold ${
                    selectedTelemetry.within
                      ? 'text-naam-green'
                      : 'text-amber-800'
                  }`}
                >
                  {selectedTelemetry.within ? 'UNLOCKED' : 'LOCKED'}
                </p>
                <p className="text-[10px] text-slate-600">
                  {selectedTelemetry.within
                    ? `Inside (${selectedTelemetry.distanceMeters}m)`
                    : `${formatDistance(selectedTelemetry.distanceMeters)} remaining`}
                </p>
              </div>
            </div>

            {/* Demo Simulation Controls */}
            {selectedDelivery.status === DELIVERY_STATUSES.IN_TRANSIT && (
              <div className="mt-3 space-y-2 rounded-xl border border-naam-green/20 bg-white p-3 shadow-sm">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-naam-green">
                  <Navigation className="h-3.5 w-3.5" />
                  Live Demo Simulation Controls
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => advanceTruckAlongRoute(selectedDelivery.id)}
                    className="btn-secondary w-full py-2 text-xs"
                  >
                    <FastForward className="h-3.5 w-3.5 text-naam-amber" />
                    <span>Advance Truck</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      simulateArrivalInsideGeofence(selectedDelivery.id)
                    }
                    className="btn-primary w-full py-2 text-xs"
                  >
                    <Target className="h-3.5 w-3.5" />
                    <span>Arrive in Geofence</span>
                  </button>
                </div>
              </div>
            )}

            {/* Quick Action Bar */}
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveView('mobile-simulator')}
                className="btn-secondary flex-1 py-1.5 text-xs"
              >
                <Smartphone className="h-3.5 w-3.5 text-naam-green" />
                <span>Open Mobile App</span>
              </button>
              {currentUser?.role === 'Admin' && (
                <button
                  type="button"
                  onClick={() => setAuditDeliveryId(selectedDelivery.id)}
                  className="btn-secondary flex-1 py-1.5 text-xs"
                >
                  <Eye className="h-3.5 w-3.5 text-slate-700" />
                  <span>Audit Drawer</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Order List */}
        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              No active deliveries to display. Switch to &ldquo;All&rdquo; to
              view completed shipments.
            </div>
          ) : (
            filteredOrders.map((dlv) => {
              const isSelected = selectedDelivery?.id === dlv.id;
              const geo = isWithinGeofence(
                dlv.currentCoords,
                dlv.destinationCoords,
                GEOFENCE_RADIUS_METERS
              );

              return (
                <button
                  key={dlv.id}
                  type="button"
                  onClick={() => setSelectedMapDeliveryId(dlv.id)}
                  className={`w-full rounded-xl border p-3 text-left transition-all ${
                    isSelected
                      ? 'border-naam-green bg-naam-green-soft/60 shadow-sm ring-1 ring-naam-green/25'
                      : 'border-naam-border bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      {dlv.id}
                    </span>
                    <StatusBadge status={dlv.status} compact />
                  </div>

                  <p className="mt-1 text-xs font-bold text-naam-green">
                    {dlv.destinationName}
                  </p>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Truck className="h-3 w-3 text-slate-400" />
                      {dlv.truckReg}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Package className="h-3 w-3 text-slate-400" />
                      {dlv.dispatchedQty} {dlv.kitTitle}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-1.5 text-[10px] font-semibold">
                    <span className="font-mono text-slate-500">
                      {dlv.sealNumber}
                    </span>
                    <span
                      className={
                        geo.within ? 'text-naam-green' : 'text-amber-700'
                      }
                    >
                      {geo.within
                        ? `Inside Geofence (${geo.distanceMeters}m)`
                        : `${formatDistance(geo.distanceMeters)} to target`}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Full-Screen Interactive OpenStreetMap Canvas */}
      <div className="relative h-[560px] flex-1 lg:h-full">
        {/* Map Legend Overlay */}
        <div className="pointer-events-auto absolute right-3 top-3 z-[400] hidden rounded-xl border border-naam-border bg-white/95 p-3 shadow-elevated backdrop-blur-sm sm:block">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <Filter className="h-3 w-3 text-naam-green" />
            Map Legend
          </p>
          <div className="space-y-1.5 text-[11px] font-semibold text-slate-700">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded bg-slate-900" />
              <span>Central Godown ({godowns.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-naam-green" />
              <span>Village + 100m Geofence ({villages.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-naam-amber" />
              <span>Truck In Transit (Live GPS)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-red-600" />
              <span>Flagged / Mismatch Lot</span>
            </div>
          </div>
        </div>

        <MapContainer
          center={selectedDelivery?.currentCoords || MAHARASHTRA_CENTER}
          zoom={8}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {selectedDelivery && (
            <MapFlyController
              coords={selectedDelivery.currentCoords}
              zoom={targetZoom}
            />
          )}

          {/* Godown Markers */}
          {godowns.map((godown) => (
            <Marker
              key={godown.id}
              position={godown.coords}
              icon={godownIcon}
            >
              <Popup>
                <div className="min-w-[210px] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <Warehouse className="h-3.5 w-3.5 text-naam-green" />
                    <span>{godown.name}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {godown.address}
                  </p>
                  <p className="mt-1.5 border-t border-slate-100 pt-1.5 font-mono text-[10px] text-slate-500">
                    {formatCoordinates(godown.coords)}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Village Markers + 100m Geofence Circles */}
          {villages.map((village) => {
            const isTarget = selectedDelivery?.villageId === village.id;
            return (
              <React.Fragment key={village.id}>
                {/* Actual 100m Enforcement Geofence Circle */}
                <Circle
                  center={village.coords}
                  radius={GEOFENCE_RADIUS_METERS}
                  pathOptions={{
                    color: isTarget ? '#0E552B' : '#15703A',
                    fillColor: '#10B981',
                    fillOpacity: isTarget ? 0.25 : 0.14,
                    weight: isTarget ? 2.5 : 1.5,
                  }}
                />
                {/* Outer Visibility Ring for Regional Zoom */}
                <Circle
                  center={village.coords}
                  radius={1200}
                  pathOptions={{
                    color: isTarget ? '#D97706' : '#0E552B',
                    fillOpacity: 0.03,
                    weight: 1,
                    dashArray: '5 6',
                  }}
                />
                <Marker
                  position={village.coords}
                  icon={createVillageIcon(isTarget)}
                >
                  <Popup>
                    <div className="min-w-[210px] p-3">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-naam-green">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>{village.name}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Taluka: {village.taluka}, District: {village.district}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-slate-700">
                        Geofence Lock Radius: {GEOFENCE_RADIUS_METERS}m
                      </p>
                      <p className="mt-1.5 border-t border-slate-100 pt-1.5 font-mono text-[10px] text-slate-500">
                        {formatCoordinates(village.coords)}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              </React.Fragment>
            );
          })}

          {/* Route Polylines for Selected Delivery */}
          {selectedDelivery && (
            <>
              {/* Full planned highway curve */}
              <Polyline
                positions={selectedDelivery.routeWaypoints}
                pathOptions={{
                  color: '#94A3B8',
                  weight: 3,
                  opacity: 0.5,
                  dashArray: '6 8',
                }}
              />
              {/* Traversed path: Source -> Truck */}
              <Polyline
                positions={selectedRouteSegments.traversed}
                pathOptions={{
                  color: '#0E552B',
                  weight: 4,
                  opacity: 0.9,
                }}
              />
              {/* Remaining path: Truck -> Destination */}
              <Polyline
                positions={selectedRouteSegments.remaining}
                pathOptions={{
                  color: '#D97706',
                  weight: 3.5,
                  opacity: 0.9,
                  dashArray: '8 6',
                }}
              />
            </>
          )}

          {/* Truck Markers for Active / Selected Deliveries */}
          {filteredOrders.map((dlv) => {
            if (!dlv.truckId) return null;
            const isSelected = selectedDelivery?.id === dlv.id;
            const geo = isWithinGeofence(
              dlv.currentCoords,
              dlv.destinationCoords,
              GEOFENCE_RADIUS_METERS
            );

            return (
              <Marker
                key={dlv.id}
                position={dlv.currentCoords}
                icon={createTruckIcon(dlv.status, isSelected)}
                eventHandlers={{
                  click: () => setSelectedMapDeliveryId(dlv.id),
                }}
              >
                <Popup>
                  <div className="min-w-[235px] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">
                        {dlv.truckReg}
                      </span>
                      <StatusBadge status={dlv.status} compact />
                    </div>
                    <p className="mt-1 text-[11px] font-bold text-naam-green">
                      {dlv.id} • {dlv.dispatchedQty} {dlv.kitTitle}
                    </p>
                    <div className="mt-1.5 space-y-0.5 text-[11px] text-slate-600">
                      <p>
                        <strong>Driver:</strong> {dlv.driverName}
                      </p>
                      <p>
                        <strong>Seal:</strong>{' '}
                        <span className="font-mono">{dlv.sealNumber}</span>
                      </p>
                      <p>
                        <strong>NM Coord:</strong> {dlv.coordinatorName}
                      </p>
                      <p>
                        <strong>Geofence:</strong>{' '}
                        <span
                          className={
                            geo.within
                              ? 'font-bold text-naam-green'
                              : 'font-semibold text-amber-700'
                          }
                        >
                          {geo.within
                            ? `Unlocked (${geo.distanceMeters}m)`
                            : `Locked (${formatDistance(geo.distanceMeters)})`}
                        </span>
                      </p>
                      {dlv.handoverOtp && (
                        <p className="inline-flex items-center gap-1 font-mono font-bold text-purple-700">
                          <KeyRound className="h-3 w-3" />
                          OTP: {dlv.handoverOtp}
                        </p>
                      )}
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}