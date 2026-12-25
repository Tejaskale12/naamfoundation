import React, { useEffect, useState } from 'react';
import { Circle, MapContainer, Marker, TileLayer } from 'react-leaflet';
import { useApp } from '../../context/AppContext';
import { useRoadRoute } from '../../services/roadRoute';
import { FromTo, MAP_CREDIT, MovingTruck, RouteCamera, godownIcon, stopIcon } from './TripRoute';

// From -> To and the live truck. Same card for the driver and the coordinator.
export default function LiveVehicle({ delivery }) {
  const { deliveries } = useApp();
  const route = useRoadRoute(delivery, deliveries);
  const stops = deliveries.filter((d) => d.tripId === delivery.tripId);
  const running = delivery.onTheWay;
  const [follow, setFollow] = useState(running); // follows the truck from the moment the trip starts
  useEffect(() => setFollow(running), [running]);
  const isOld = Date.now() - new Date(delivery.locationAt) > 2 * 60 * 1000;

  return (
    <section className="space-y-3 rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-extrabold text-slate-900">{running ? 'Live Vehicle Location' : 'Route'}</h3>
        {running && (
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${isOld ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-naam-green'}`}>
            {isOld ? 'Old signal' : 'Live'}
          </span>
        )}
      </div>
      <FromTo key={delivery.id} delivery={delivery} route={route} />
      <div className="isolate h-64 overflow-hidden rounded-lg border border-naam-border">
        <MapContainer center={delivery.currentCoords} zoom={12} className="h-full w-full">
          <TileLayer attribution={MAP_CREDIT} url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <RouteCamera delivery={delivery} deliveries={deliveries} route={route} follow={follow} setFollow={setFollow} />
          <Marker position={delivery.sourceCoords} icon={godownIcon} />
          {stops.map((d) => (
            <React.Fragment key={d.id}>
              <Circle center={d.destinationCoords} radius={d.geofenceMeters} pathOptions={{ color: '#0f5c2e', weight: 2, fillOpacity: 0.12 }} />
              <Marker position={d.destinationCoords} icon={stopIcon(d.stopNumber, d.id === delivery.id)} />
            </React.Fragment>
          ))}
          <MovingTruck key={delivery.id} delivery={delivery} route={route} follow={follow} isSelected />
        </MapContainer>
      </div>
    </section>
  );
}
