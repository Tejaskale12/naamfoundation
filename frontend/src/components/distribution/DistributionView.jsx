import React, { useState, useMemo } from 'react';
import {
  Send,
  MapPin,
  Eye,
  Printer,
  Plus,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  Filter,
  Warehouse,
  Ban,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, deliveryText, useList } from '../common/ListTools';
import Select from '../common/Select';
import {
  DELIVERY_STATUSES,
  ddmmyyyyToIsoDate,
  generateSealNumber,
  formatDateTime,
} from '../../utils/geoAndFormat';
import {
  StatusBadge,
  VerificationProgressBar,
} from '../common/StatusBadge';
import { ConfirmDialog } from '../common/Modal';
import { IconButton } from '../common/RowActions';

const STATUS_FILTER_OPTIONS = [
  'All',
  DELIVERY_STATUSES.ASSIGNED,
  DELIVERY_STATUSES.IN_TRANSIT,
  DELIVERY_STATUSES.ARRIVED,
  DELIVERY_STATUSES.RECEIVED,
  DELIVERY_STATUSES.COMPLETED,
  DELIVERY_STATUSES.FLAGGED,
  DELIVERY_STATUSES.CANCELLED,
];
// Stops that have not received their kits yet: only these are cancelled when a trip is stopped
const NOT_RECEIVED = [DELIVERY_STATUSES.ASSIGNED, DELIVERY_STATUSES.IN_TRANSIT, DELIVERY_STATUSES.ARRIVED];

const today = () => {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const EMPTY_KIT = { kitId: '', quantity: '' };
const EMPTY_STOP = { villageId: '', coordinatorId: '', kits: [EMPTY_KIT] };
const emptyTrip = () => ({
  godownId: '',
  truckId: '',
  driverId: '',
  tripDate: today(),
  sealNumber: generateSealNumber(),
  stops: [EMPTY_STOP],
});

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

// One stop = one coordinator in one village, with one or more kit types
function StopCard({ number, stop, kits, villages, coordinators, onChange, onRemove }) {
  const setKit = (index, name, value) =>
    onChange({ kits: stop.kits.map((k, i) => (i === index ? { ...k, [name]: value } : k)) });

  return (
    <div className="space-y-3 rounded-xl border border-naam-border bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-xs font-bold text-slate-900">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-naam-green text-[11px] text-white">{number}</span>
          Stop {number}
        </p>
        {onRemove && (
          <button type="button" onClick={onRemove} className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50">
            <Trash2 className="h-3.5 w-3.5" />
            Remove Stop
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Village *">
          <Select required value={stop.villageId} onChange={(e) => onChange({ villageId: e.target.value })} className="input-field">
            <option value="">Select village</option>
            {villages.map((v) => <option key={v.id} value={v.id}>{v.name}{v.district && ` (${v.district})`}</option>)}
          </Select>
        </Field>
        <Field label="NM Coordinator *">
          <Select required value={stop.coordinatorId} onChange={(e) => onChange({ coordinatorId: e.target.value })} className="input-field">
            <option value="">Select coordinator</option>
            {coordinators.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
          </Select>
        </Field>
      </div>
      {stop.kits.map((line, index) => (
        <div key={index} className="grid grid-cols-[1fr_36px] items-end gap-2 sm:grid-cols-[1fr_90px_36px]">
          <div className="col-span-2 sm:col-span-1">
          <Field label="Kit *">
            <Select required value={line.kitId} onChange={(e) => setKit(index, 'kitId', e.target.value)} className="input-field">
              <option value="">{kits.length ? 'Select kit' : 'Select godown first'}</option>
              {kits.map((k) => (
                <option key={k.id} value={k.id} disabled={!k.availableQuantity || stop.kits.some((other, i) => i !== index && other.kitId === k.id)}>
                  {k.title} ({k.batchCode}) — {k.availableQuantity} available
                </option>
              ))}
            </Select>
          </Field>
          </div>
          <Field label="Quantity *">
            <input type="number" min="1" required value={line.quantity} onChange={(e) => setKit(index, 'quantity', e.target.value)} className="input-field" />
          </Field>
          <button
            type="button"
            disabled={stop.kits.length === 1}
            onClick={() => onChange({ kits: stop.kits.filter((_, i) => i !== index) })}
            aria-label="Remove this kit"
            className="flex h-10 w-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50 disabled:text-slate-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      {stop.kits.length < kits.length && (
        <button type="button" onClick={() => onChange({ kits: [...stop.kits, EMPTY_KIT] })} className="flex items-center gap-1 text-xs font-bold text-naam-green hover:underline">
          <Plus className="h-3.5 w-3.5" />
          Add Kit
        </button>
      )}
    </div>
  );
}

// One trip = one vehicle + one driver + many stops. All kits are loaded at one godown.
function CreateTripForm() {
  const { villages, kits, trucks, drivers, users, godowns, createTrip } = useApp();
  const [form, setForm] = useState(emptyTrip);
  const [saving, setSaving] = useState(false);

  const coordinators = users.filter((u) => u.role === 'NM Coordinator' && u.active);
  const godownKits = kits.filter((k) => k.godownId === form.godownId);
  const truck = trucks.find((t) => t.id === form.truckId);

  // Loading list: how many of each kit the whole trip needs
  const lines = form.stops.flatMap((stop) => stop.kits);
  const loading = godownKits
    .map((k) => ({ ...k, needed: lines.filter((l) => l.kitId === k.id).reduce((sum, l) => sum + (Number(l.quantity) || 0), 0) }))
    .filter((k) => k.needed > 0);
  const total = loading.reduce((sum, k) => sum + k.needed, 0);
  const short = loading.find((k) => k.needed > k.availableQuantity);
  // The server refuses an expired licence, so it is shown before the form is sent
  const licenceEnded = (d) => Boolean(d.dlExpiry && form.tripDate && ddmmyyyyToIsoDate(d.dlExpiry) < form.tripDate);
  const driver = drivers.find((d) => d.id === form.driverId);
  const problem = driver && licenceEnded(driver) ? `The driving licence of ${driver.fullName} ends on ${driver.dlExpiry}`
    : short ? `Only ${short.availableQuantity} ${short.title} are in stock`
    : truck && total > truck.maxKits ? `This vehicle can carry only ${truck.maxKits} kits` : '';

  const set = (name) => (e) => setForm((prev) => ({ ...prev, [name]: e.target.value }));
  // Kits belong to a godown, so another godown means choosing the kits again
  const setGodown = (e) =>
    setForm((prev) => ({ ...prev, godownId: e.target.value, stops: prev.stops.map((stop) => ({ ...stop, kits: [EMPTY_KIT] })) }));
  const setStop = (index, change) =>
    setForm((prev) => ({ ...prev, stops: prev.stops.map((stop, i) => (i === index ? { ...stop, ...change } : stop)) }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const created = await createTrip(form);
    setSaving(false);
    if (created) setForm(emptyTrip());
  };

  return (
    <section className="card-surface overflow-hidden">
      <div className="flex items-center gap-3 border-b border-naam-border bg-naam-green px-5 py-4 text-white">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-300">
          <Send className="h-4 w-4" />
        </div>
        <div>
          <h2 className="text-sm font-bold sm:text-base">Create New Trip</h2>
          <p className="text-xs text-emerald-100/85">One vehicle, many stops. Each coordinator gets their own kits and a separate OTP.</p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-5 p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <Field label="Loading Godown *">
            <Select required value={form.godownId} onChange={setGodown} className="input-field">
              <option value="">Select godown</option>
              {godowns.map((g) => {
                const types = kits.filter((k) => k.godownId === g.id && k.availableQuantity > 0).length;
                return <option key={g.id} value={g.id} disabled={!types}>{g.name} ({types} kit types)</option>;
              })}
            </Select>
          </Field>
          <Field label="Vehicle *">
            <Select required value={form.truckId} onChange={set('truckId')} className="input-field">
              <option value="">Select vehicle</option>
              {trucks.map((t) => (
                <option key={t.id} value={t.id} disabled={t.status !== 'Available'}>
                  {t.regNumber} (max {t.maxKits}) [{t.status}]
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Driver *">
            <Select required value={form.driverId} onChange={set('driverId')} className="input-field">
              <option value="">Select driver</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id} disabled={d.status !== 'Available' || licenceEnded(d)}>{d.fullName} [{licenceEnded(d) ? 'Licence expired' : d.status}]</option>
              ))}
            </Select>
          </Field>
          <Field label="Trip Date *">
            <input type="date" required min={today()} value={form.tripDate} onChange={set('tripDate')} className="input-field" />
          </Field>
          <Field label="Seal Number *">
            <input type="text" required maxLength={40} value={form.sealNumber} onChange={set('sealNumber')} className="input-field font-mono uppercase" />
          </Field>
        </div>

        <div className="space-y-3 rounded-xl border border-naam-border bg-slate-50/70 p-4">
          <p className="text-xs font-bold text-slate-900">Stops in This Trip ({form.stops.length})</p>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {form.stops.map((stop, index) => (
              <StopCard
                key={index}
                number={index + 1}
                stop={stop}
                kits={godownKits}
                villages={villages}
                coordinators={coordinators.filter((c) => !form.stops.some((other, i) => i !== index && other.coordinatorId === c.id))}
                onChange={(change) => setStop(index, change)}
                onRemove={form.stops.length > 1
                  ? () => setForm((prev) => ({ ...prev, stops: prev.stops.filter((_, i) => i !== index) }))
                  : null}
              />
            ))}
          </div>
          <button type="button" disabled={form.stops.length >= coordinators.length} onClick={() => setForm((prev) => ({ ...prev, stops: [...prev.stops, EMPTY_STOP] }))} className="btn-secondary text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span>Add Another Stop</span>
          </button>
          <p className="text-[11px] text-slate-500">Each stop needs a different coordinator.</p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-bold text-slate-900">Vehicle Load: {total}{truck && ` of ${truck.maxKits}`} kits</p>
            {loading.length > 0 && <p className="mt-0.5 text-slate-600">{loading.map((k) => `${k.needed} ${k.title}`).join(' + ')}</p>}
            {problem && <p role="alert" className="mt-0.5 font-semibold text-red-600">{problem}</p>}
          </div>
          <button type="submit" disabled={saving || Boolean(problem)} className="btn-primary px-6 py-2.5">
            <Send className="h-4 w-4" />
            <span>{saving ? 'Creating...' : 'Create Trip'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

export default function DistributionView() {
  const { deliveries, cancelledDeliveries, cancelTrip, setAuditDeliveryId, setCertificateDeliveryId, openLiveMapForDelivery } = useApp();
  const [statusFilter, setStatusFilter] = useState('All');
  const [tripToCancel, setTripToCancel] = useState(null);
  const stopsToCancel = deliveries.filter((d) => d.tripId === tripToCancel);
  const isOnRoad = stopsToCancel.some((d) => d.tripStatus === 'IN_TRANSIT');
  const keptStops = stopsToCancel.filter((d) => !NOT_RECEIVED.includes(d.status));

  // Filtered Deliveries Table
  const filteredDeliveries = useMemo(
    () => (statusFilter === DELIVERY_STATUSES.CANCELLED ? cancelledDeliveries : deliveries).filter((d) => statusFilter === 'All' || d.status === statusFilter),
    [deliveries, cancelledDeliveries, statusFilter]
  );
  const list = useList(filteredDeliveries, deliveryText, { filterKey: statusFilter });

  const statusCounts = useMemo(() => {
    const counts = { All: deliveries.length };
    STATUS_FILTER_OPTIONS.slice(1).forEach((st) => {
      counts[st] = deliveries.filter((d) => d.status === st).length;
    });
    counts[DELIVERY_STATUSES.CANCELLED] = cancelledDeliveries.length;
    return counts;
  }, [deliveries, cancelledDeliveries]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <CreateTripForm />

      {/* LIVE ASSIGNMENTS & AUDIT TABLE */}
      <section data-list className="card-surface scroll-mt-20 overflow-hidden">
        <div className="space-y-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Live Assignments &amp; 5-Stage Verification Ledger ({list.found.length})
              </h2>
              <p className="text-xs text-slate-500">
                Monitor sequential gate completion, resolve flagged mismatches, and open printable certificates
              </p>
            </div>

            <SearchBox list={list} placeholder="Search order ID, village, truck, seal, driver..." label="Search deliveries" className="min-w-[260px] lg:w-96" />
          </div>

          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <Filter className="h-3.5 w-3.5" />
              Status:
            </span>
            {STATUS_FILTER_OPTIONS.map((st) => {
              const active = statusFilter === st;
              const shortText =
                st === DELIVERY_STATUSES.RECEIVED
                  ? 'Received (NM Coord.)'
                  : st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                    active
                      ? 'border-naam-green bg-naam-green text-white shadow-sm'
                      : 'border-naam-border bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{shortText}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {statusCounts[st] || 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="stack-table w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Order &amp; Kit Details</th>
                <th className="px-4 py-3">Route &amp; Coordinator</th>
                <th className="px-4 py-3">Truck, Driver &amp; Seal</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Verification Progress</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-naam-border">
              {list.found.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No delivery assignments match your current filter.
                  </td>
                </tr>
              ) : (
                list.shown.map((dlv) => {
                  const isFlagged = dlv.status === DELIVERY_STATUSES.FLAGGED;
                  const isCompleted = dlv.status === DELIVERY_STATUSES.COMPLETED;
                  const isCancelled = dlv.status === DELIVERY_STATUSES.CANCELLED;
                  const canCancel = ['CREATED', 'IN_TRANSIT'].includes(dlv.tripStatus) && NOT_RECEIVED.includes(dlv.status);

                  return (
                    <tr
                      key={dlv.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        isFlagged ? 'bg-red-50/35' : ''
                      }`}
                    >
                      <td data-label="Order" className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {dlv.id}
                          </span>
                          <span className="text-[11px] text-slate-500">Trip {dlv.tripId}</span>
                          {isFlagged && (
                            <AlertTriangle
                              className="h-4 w-4 text-red-600"
                              title="Quantity Mismatch Flagged"
                            />
                          )}
                          {isCompleted && (
                            <ShieldCheck
                              className="h-4 w-4 text-naam-green"
                              title="Audit Locked"
                            />
                          )}
                        </div>
                        {dlv.kits.map((k) => (
                          <p key={k.kitId} className="mt-0.5 text-xs font-semibold text-slate-800">
                            {k.quantity} × {k.title}{' '}
                            <span className="font-mono text-[11px] font-normal text-slate-500">({k.batchCode})</span>
                          </p>
                        ))}
                        <p className="mt-0.5 text-xs text-slate-600">
                          Qty:{' '}
                          <strong className="text-slate-900">
                            {dlv.dispatchedQty}
                          </strong>
                          {dlv.receivedQty !== null && (
                            <span
                              className={
                                dlv.receivedQty !== dlv.dispatchedQty
                                  ? ' ml-1 font-bold text-red-600'
                                  : ' ml-1 font-semibold text-naam-green'
                              }
                            >
                              (Rec: {dlv.receivedQty})
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDateTime(dlv.createdAt)}
                        </p>
                      </td>

                      <td data-label="Route" className="px-4 py-3.5">
                        <p className="flex items-center gap-1 text-xs font-semibold text-slate-700">
                          <Warehouse className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{dlv.sourceName}</span>
                        </p>
                        <p className="mt-0.5 text-xs font-bold text-naam-green">
                          → {dlv.destinationName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          NM Coord: {dlv.coordinatorName}
                        </p>
                      </td>

                      <td data-label="Vehicle" className="px-4 py-3.5">
                        <p className="text-xs font-bold text-slate-900">
                          {dlv.truckReg}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {dlv.driverName}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                            {dlv.sealNumber}
                          </span>
                          {dlv.handoverOtp && (
                            <span className="rounded bg-purple-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-purple-700 border border-purple-200">
                              OTP: {dlv.handoverOtp}
                            </span>
                          )}
                        </div>
                      </td>

                      <td data-label="Status" className="px-4 py-3.5">
                        <StatusBadge status={dlv.status} showIcon compact />
                        {isCancelled && dlv.cancelReason && <p className="mt-1 max-w-[180px] text-[11px] text-slate-500">Reason: {dlv.cancelReason}</p>}
                      </td>

                      <td data-label="Progress" className="px-4 py-3.5">
                        <VerificationProgressBar delivery={dlv} />
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end sm:flex-nowrap gap-1.5">
                          {canCancel && (
                            <IconButton icon={Ban} tone="red" label={dlv.tripStatus === 'IN_TRANSIT' ? 'Stop Trip' : 'Cancel Trip'} onClick={() => setTripToCancel(dlv.tripId)} />
                          )}
                          {!isCancelled && <IconButton icon={MapPin} label="Track on Live Map" onClick={() => openLiveMapForDelivery(dlv.id)} />}
                          <IconButton icon={isFlagged ? AlertTriangle : Eye} tone={isFlagged ? 'alert' : 'plain'} label={isFlagged ? 'Resolve Mismatch' : 'View Audit'} onClick={() => setAuditDeliveryId(dlv.id)} />
                          {isCompleted && <IconButton icon={Printer} tone="green" label="Certificate" onClick={() => setCertificateDeliveryId(dlv.id)} />}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager list={list} />
      </section>

      <ConfirmDialog
        isOpen={tripToCancel !== null}
        onClose={() => setTripToCancel(null)}
        onConfirm={(reason) => cancelTrip(tripToCancel, reason)}
        title={isOnRoad ? `Stop Trip ${tripToCancel} on the Road?` : `Cancel Trip ${tripToCancel}?`}
        confirmLabel={isOnRoad ? 'Stop Trip' : 'Cancel Trip'}
        cancelLabel="Keep Trip"
        reasonLabel={isOnRoad ? 'Reason, for example a breakdown' : ''}
        danger
      >
        {isOnRoad ? (
          <>
            <p>Use this when the vehicle cannot finish the trip. These stops are cancelled and their kits go back to stock, so bring them back to the godown:</p>
            <ul className="list-disc pl-5 font-semibold text-slate-800">
              {stopsToCancel.filter((d) => NOT_RECEIVED.includes(d.status)).map((d) => <li key={d.id}>{d.id} • {d.destinationName} ({d.kitSummary})</li>)}
            </ul>
            {keptStops.length > 0 && <p>Already received, so not changed: {keptStops.map((d) => d.id).join(', ')}.</p>}
            <p>The vehicle and driver become free for a new trip.</p>
          </>
        ) : <p>All deliveries in this trip will be cancelled and the kits go back to stock.</p>}
      </ConfirmDialog>
    </div>
  );
}