import React, { useEffect, useRef } from 'react';
import { KeyRound } from 'lucide-react';
import { DELIVERY_STATUSES } from '../../utils/geoAndFormat';

const isArrived = (d) => d.status === DELIVERY_STATUSES.ARRIVED;
const isOpen = (d) => [DELIVERY_STATUSES.ARRIVED, DELIVERY_STATUSES.IN_TRANSIT, DELIVERY_STATUSES.ASSIGNED].includes(d.status);

// The stop that needs work first: arrived (waiting for the OTP), then on the way, then not started
export const firstOpenStop = (deliveries) =>
  deliveries.find(isArrived) || deliveries.find((d) => d.status === DELIVERY_STATUSES.IN_TRANSIT) || deliveries.find(isOpen);

// Opens a stop by itself when it arrives, and opens a new trip when the stop on the screen is finished.
// "paused" keeps the screen as it is, for example while a form is being filled.
export function useOpenNextStop(deliveries, selectedId, open, { paused = false, afterHandover = false } = {}) {
  const known = useRef(null);
  useEffect(() => {
    const before = known.current;
    known.current = new Map(deliveries.map((d) => [d.id, d.status]));
    if (!before || paused) return;
    const selected = deliveries.find((d) => d.id === selectedId);
    if (selected && isArrived(selected)) return; // its OTP is on the screen now
    const arrivedNow = deliveries.find((d) => isArrived(d) && before.get(d.id) !== d.status);
    const finished = !selected || !isOpen(selected);
    const added = finished && deliveries.find((d) => isOpen(d) && !before.has(d.id));
    const justHandedOver = afterHandover && finished && before.get(selectedId) === DELIVERY_STATUSES.ARRIVED;
    const next = arrivedNow || added || (justHandedOver && firstOpenStop(deliveries));
    if (next) open(next.id);
  }, [deliveries, selectedId, open, paused, afterHandover]);
}

// Shows every other stop that is waiting for its OTP, so it cannot be missed
export function ArrivedStops({ deliveries, selectedId, onOpen, text }) {
  return deliveries.filter((d) => isArrived(d) && d.id !== selectedId).map((d) => (
    <button key={d.id} type="button" onClick={() => onOpen(d.id)}
      className="flex w-full items-center gap-2.5 rounded-xl border-2 border-purple-300 bg-purple-50 p-3 text-left text-xs text-purple-900 hover:border-purple-500">
      <KeyRound className="h-5 w-5 shrink-0 text-purple-600" />
      <span className="min-w-0 flex-1">
        <span className="block font-extrabold">{d.id} • {d.destinationName}: vehicle has arrived</span>
        <span className="block text-[11px]">{text(d)}</span>
      </span>
      <span className="shrink-0 rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white">Open</span>
    </button>
  ));
}
