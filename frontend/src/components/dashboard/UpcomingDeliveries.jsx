import React from 'react';
import { CalendarClock, MapPin, Truck, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, deliveryText, useList } from '../common/ListTools';
import { DELIVERY_STATUSES } from '../../utils/geoAndFormat';

// Deliveries that are planned but not started: which kits, to which village, and for which NM Coordinator
export default function UpcomingDeliveries() {
  const { deliveries, setActiveView } = useApp();
  const upcoming = deliveries
    .filter((d) => d.status === DELIVERY_STATUSES.ASSIGNED)
    .sort((a, b) => b.tripId - a.tripId || a.stopNumber - b.stopNumber);
  const list = useList(upcoming, deliveryText, { size: 6 });

  return (
    <section data-list className="card-surface scroll-mt-20 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <CalendarClock className="h-4 w-4 text-naam-green" />
            Upcoming Deliveries ({upcoming.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Planned, but the truck has not started yet. Newest first.</p>
        </div>
        <button type="button" onClick={() => setActiveView('distribution')} className="btn-secondary shrink-0 px-3 py-1.5 text-xs">View All</button>
      </div>

      {upcoming.length > 0 && <SearchBox list={list} placeholder="Search village, coordinator, kit, driver..." label="Search upcoming deliveries" className="mt-3 w-full sm:w-80" />}
      {list.found.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
          {upcoming.length ? 'Nothing matches your search.' : 'No upcoming deliveries. A new delivery shows here as soon as it is added.'}
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.shown.map((d) => (
            <li key={d.id} className="space-y-2.5 rounded-xl border border-naam-border bg-slate-50 p-3.5 text-xs">
              <p className="flex justify-between gap-2 text-[11px] text-slate-500">
                <span className="font-mono font-bold">{d.id}</span>
                <span>{d.dispatchDate}</span>
              </p>
              <div className="flex items-start gap-2">
                <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
                <p><span className="block text-[11px] text-slate-500">NM Coordinator</span><strong className="text-slate-900">{d.coordinatorName}</strong></p>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-naam-green" />
                <p>
                  <span className="block text-[11px] text-slate-500">Location</span>
                  <strong className="text-slate-900">{d.destinationName}</strong>
                  <span className="block text-[11px] text-slate-500">From {d.sourceName}</span>
                </p>
              </div>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white px-2.5">
                {d.kits.map((k) => (
                  <li key={k.kitId} className="flex justify-between gap-2 py-1.5"><span>{k.title}</span><strong>{k.quantity}</strong></li>
                ))}
              </ul>
              <p className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <Truck className="h-3.5 w-3.5 shrink-0" />
                {d.truckReg} • {d.driverName}
              </p>
            </li>
          ))}
        </ul>
      )}
      <Pager list={list} compact />
    </section>
  );
}
