import React, { useEffect, useMemo, useState } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Circle,
} from 'react-leaflet';
import L from 'leaflet';
import {
  Truck,
  Warehouse,
  MapPin,
  Radio,
  Lock,
  Unlock,
  Eye,
  Smartphone,
  KeyRound,
  Package,
  Filter,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, deliveryText, useList } from '../common/ListTools';
import {
  DELIVERY_STATUSES,
  calculateDistanceMeters,
  formatDistance,
  formatCoordinates,
} from '../../utils/geoAndFormat';
import { StatusBadge } from '../common/StatusBadge';
import { FromTo, MAP_CREDIT, MovingTruck, RouteCamera, godownIcon, stopIcon } from '../common/TripRoute';
import { hasArrived, tripProgress, useRoadRoute } from '../../services/roadRoute';

const MAHARASHTRA_CENTER = [18.35, 74.95];

// Only the server decides that a stop is reached, because it creates the OTP at the same moment.
// So "Reached" on the map always means that the OTP form is open too.
const geoOf = (d) => ({ within: hasArrived(d), distanceMeters: calculateDistanceMeters(d.currentCoords, d.destinationCoords) });
const isWaitingForOtp = (d) => d.status === DELIVERY_STATUSES.ARRIVED;

// Custom SVG Leaflet DivIcons
const villageIcon = L.divIcon({
  className: 'naam-custom-marker',
  html: `
    <div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:#15703A;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(14,85,43,0.35);">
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

export default function LiveTrackingMapView() {
  const {
    godowns,
    villages,
    deliveries,
    selectedMapDeliveryId,
    setSelectedMapDeliveryId,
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
        d.status === DELIVERY_STATUSES.ARRIVED ||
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

  // The search changes only this list. The map keeps every vehicle.
  const list = useList(filteredOrders, deliveryText, { filterKey: filterMode });
  const { showRow } = list;
  useEffect(() => {
    showRow((d) => d.id === selectedMapDeliveryId);
  }, [selectedMapDeliveryId]); // eslint-disable-line -- only when another delivery is opened, not when the pages change

  const route = useRoadRoute(selectedDelivery, deliveries);
  const [follow, setFollow] = useState(false);
  const within = selectedDelivery ? geoOf(selectedDelivery).within : false;
  const stopNumberOf = (villageId) => deliveries.find((d) => d.tripId === selectedDelivery?.tripId && d.villageId === villageId)?.stopNumber;

  // Stops of the same trip share one vehicle, so it is drawn once
  const truckMarkers = useMemo(() => {
    const byTrip = new Map();
    filteredOrders.forEach((d) => {
      if (!byTrip.has(d.tripId) || d.id === selectedDelivery?.id) byTrip.set(d.tripId, d);
    });
    return [...byTrip.values()];
  }, [filteredOrders, selectedDelivery]);

  return (
    <div className="flex w-full flex-col lg:h-full lg:min-h-[calc(100vh-65px)] lg:flex-row">
      {/* Left Sidebar: Active Orders & Telemetry Panel */}
      <aside className="flex w-full shrink-0 flex-col border-b border-naam-border bg-white lg:h-full lg:w-[390px] lg:border-b-0 lg:border-r xl:w-[420px]">
        {/* Sidebar Header & Filter */}
        <div className="border-b border-naam-border bg-slate-50/90 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-naam-green text-white">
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

            <div className="inline-flex shrink-0 whitespace-nowrap rounded-lg border border-naam-border bg-white p-0.5 text-[11px] font-bold">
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
        {selectedDelivery && (
          <div className="border-b border-naam-border bg-emerald-50/40 p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="whitespace-nowrap text-xs font-extrabold text-slate-900">
                    {selectedDelivery.id}
                  </span>
                  <span className="whitespace-nowrap rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 border border-slate-200">
                    {selectedDelivery.sealNumber}
                  </span>
                </div>
              </div>
              <StatusBadge status={selectedDelivery.status} compact />
            </div>

            <div className="mt-3 rounded-lg border border-naam-border bg-white p-3">
              <FromTo key={selectedDelivery.id} delivery={selectedDelivery} route={route} />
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
                  {selectedDelivery.kitSummary}
                </p>
              </div>

              <div
                className={`col-span-2 rounded-lg border p-2.5 ${
                  within
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                <p className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-600">
                  {within ? (
                    <Unlock className="h-3 w-3 text-naam-green" />
                  ) : (
                    <Lock className="h-3 w-3 text-naam-amber" />
                  )}
                  {selectedDelivery.geofenceMeters}m Geofence
                </p>
                <p
                  className={`mt-0.5 text-xs font-extrabold ${
                    within
                      ? 'text-naam-green'
                      : 'text-amber-800'
                  }`}
                >
                  {within ? 'UNLOCKED' : 'LOCKED'}
                </p>
                <p className="text-[10px] text-slate-600">
                  {within ? (isWaitingForOtp(selectedDelivery) ? 'The vehicle has arrived. The OTP is needed now.' : 'The kits are received. No OTP is needed.') : 'Opens when the vehicle reaches the village'}
                </p>
              </div>
            </div>

            {/* Quick Action Bar */}
            <div className="mt-3 flex items-center gap-2">
              {currentUser?.role !== 'Admin' && (
              <button
                type="button"
                onClick={() => setActiveView('mobile-simulator')}
                className={`${isWaitingForOtp(selectedDelivery) ? 'btn-primary' : 'btn-secondary'} flex-1 py-1.5 text-xs`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>{!isWaitingForOtp(selectedDelivery) ? 'Open My Work' : currentUser?.role === 'Driver' ? 'Show the OTP' : 'Enter OTP & Receive Kits'}</span>
              </button>
              )}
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
        <div data-list className="flex-1 space-y-2 overflow-y-auto p-3">
          {filteredOrders.length > 0 && <SearchBox list={list} placeholder="Search order, village, vehicle, driver..." label="Search deliveries" className="w-full" />}
          {list.found.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500">
              {filteredOrders.length ? 'Nothing matches your search.' : 'No active deliveries to display. Switch to “All” to view completed shipments.'}
            </div>
          ) : (
            list.shown.map((dlv) => {
              const isSelected = selectedDelivery?.id === dlv.id;
              const geo = geoOf(dlv);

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
                      {dlv.kitSummary}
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
                      {geo.within && (isWaitingForOtp(dlv) ? 'Reached, OTP needed' : 'Kits received')}
                      {!geo.within && (isSelected && route.isRoad
                        ? `${formatDistance(tripProgress(dlv, route).left)} by road`
                        : `${formatDistance(geo.distanceMeters)} straight line`)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
          <Pager list={list} compact />
        </div>
      </aside>

      {/* Right Full-Screen Interactive OpenStreetMap Canvas */}
      <div className="relative order-first h-[52vh] min-h-[300px] shrink-0 lg:order-none lg:h-full lg:min-h-0 lg:flex-1 lg:shrink">
        {/* Map Legend Overlay */}
        <div className="pointer-events-auto absolute bottom-7 right-3 z-[400] hidden rounded-xl border border-naam-border bg-white/95 p-3 shadow-elevated backdrop-blur-sm sm:block">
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
              <span>Village + Geofence ({villages.length})</span>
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
            attribution={MAP_CREDIT}
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {selectedDelivery && (
            <RouteCamera delivery={selectedDelivery} deliveries={deliveries} route={route} follow={follow} setFollow={setFollow} />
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
            const stopNumber = stopNumberOf(village.id);
            return (
              <React.Fragment key={village.id}>
                {/* Actual 100m Enforcement Geofence Circle */}
                <Circle
                  center={village.coords}
                  radius={village.geofenceMeters}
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
                  icon={stopNumber ? stopIcon(stopNumber, isTarget) : villageIcon}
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
                        Allowed distance: {village.geofenceMeters} m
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

          {/* Truck Markers for Active / Selected Deliveries */}
          {truckMarkers.map((dlv) => {
            if (!dlv.truckId) return null;
            const isSelected = selectedDelivery?.id === dlv.id;
            const geo = geoOf(dlv);

            return (
              <MovingTruck
                key={dlv.id}
                delivery={dlv}
                route={isSelected ? route : null}
                isSelected={isSelected}
                follow={isSelected && follow === true}
                onClick={() => setSelectedMapDeliveryId(dlv.id)}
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
                      {dlv.id} • {dlv.kitSummary}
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
                          {geo.within ? 'Unlocked' : 'Locked'}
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
              </MovingTruck>
            );
          })}
        </MapContainer>
      </div>
    </div>
  );
}