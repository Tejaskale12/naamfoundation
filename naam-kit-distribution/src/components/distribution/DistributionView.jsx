import React, { useState, useMemo, useEffect } from 'react';
import {
  Send,
  Search,
  MapPin,
  Eye,
  Printer,
  RefreshCw,
  Truck,
  Package,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  UserPlus,
  Filter,
  Warehouse,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  DELIVERY_STATUSES,
  generateSealNumber,
  formatDateTime,
} from '../../utils/geoAndFormat';
import {
  StatusBadge,
  VerificationProgressBar,
} from '../common/StatusBadge';
import { Modal } from '../common/Modal';

const STATUS_FILTER_OPTIONS = [
  'All',
  DELIVERY_STATUSES.CREATED,
  DELIVERY_STATUSES.ASSIGNED,
  DELIVERY_STATUSES.IN_TRANSIT,
  DELIVERY_STATUSES.RECEIVED,
  DELIVERY_STATUSES.COMPLETED,
  DELIVERY_STATUSES.FLAGGED,
];

export default function DistributionView() {
  const {
    godowns,
    villages,
    kits,
    trucks,
    drivers,
    users,
    deliveries,
    getKitStockStats,
    createDelivery,
    assignTransportToDelivery,
    setAuditDeliveryId,
    setCertificateDeliveryId,
    openLiveMapForDelivery,
  } = useApp();

  const fieldExecutives = useMemo(
    () => users.filter((u) => u.role === 'Field Executive' && u.active),
    [users]
  );

  // Assign Delivery Form State
  const [formState, setFormState] = useState({
    godownId: godowns[0]?.id || '',
    villageId: villages[0]?.id || '',
    kitId: kits[0]?.id || '',
    quantity: '50',
    kitDescription: kits[0]?.description || '',
    sealNumber: generateSealNumber(),
    truckId: trucks.find((t) => t.status === 'Available')?.id || trucks[0]?.id || '',
    driverId: drivers.find((d) => d.status === 'Available')?.id || drivers[0]?.id || '',
    coordinatorId:
      villages[0]?.defaultCoordinatorId || fieldExecutives[0]?.id || '',
  });

  // Table Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Quick Transport Assignment Modal for "Created" Orders
  const [assignModalDelivery, setAssignModalDelivery] = useState(null);
  const [assignTransportForm, setAssignTransportForm] = useState({
    truckId: '',
    driverId: '',
    sealNumber: '',
  });

  // Sync kit description when kit selection changes
  const selectedKit = useMemo(
    () => kits.find((k) => k.id === formState.kitId) || null,
    [kits, formState.kitId]
  );

  const selectedKitStock = useMemo(
    () => (selectedKit ? getKitStockStats(selectedKit.id) : null),
    [selectedKit, getKitStockStats]
  );

  const selectedTruck = useMemo(
    () => trucks.find((t) => t.id === formState.truckId) || null,
    [trucks, formState.truckId]
  );

  useEffect(() => {
    if (selectedKit) {
      setFormState((prev) => ({
        ...prev,
        kitDescription: selectedKit.description,
      }));
    }
  }, [selectedKit?.id]);

  // Auto-select village's default NM Village Coordinator when village changes
  const handleVillageChange = (villageId) => {
    const village = villages.find((v) => v.id === villageId);
    setFormState((prev) => ({
      ...prev,
      villageId,
      coordinatorId:
        village?.defaultCoordinatorId || prev.coordinatorId || fieldExecutives[0]?.id || '',
    }));
  };

  // Auto-pair driver when truck changes if a driver is linked to that truck
  const handleTruckChange = (truckId) => {
    const linkedDriver = drivers.find((d) => d.assignedTruckId === truckId);
    setFormState((prev) => ({
      ...prev,
      truckId,
      driverId: linkedDriver ? linkedDriver.id : prev.driverId,
    }));
  };

  const handleCreateDelivery = (event) => {
    event.preventDefault();
    const created = createDelivery(formState);
    if (created) {
      setFormState((prev) => ({
        ...prev,
        quantity: '40',
        sealNumber: generateSealNumber(),
      }));
    }
  };

  const openAssignTransportModal = (delivery) => {
    const defaultTruck =
      trucks.find((t) => t.status === 'Available') || trucks[0];
    const defaultDriver =
      drivers.find((d) => d.assignedTruckId === defaultTruck?.id) ||
      drivers.find((d) => d.status === 'Available') ||
      drivers[0];

    setAssignModalDelivery(delivery);
    setAssignTransportForm({
      truckId: defaultTruck?.id || '',
      driverId: defaultDriver?.id || '',
      sealNumber: delivery.sealNumber || generateSealNumber(),
    });
  };

  const handleConfirmTransportAssign = (event) => {
    event.preventDefault();
    if (!assignModalDelivery) return;
    const ok = assignTransportToDelivery(
      assignModalDelivery.id,
      assignTransportForm
    );
    if (ok) {
      setAssignModalDelivery(null);
    }
  };

  // Filtered Deliveries Table
  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.kitTitle.toLowerCase().includes(q) ||
        d.batchCode.toLowerCase().includes(q) ||
        d.sourceName.toLowerCase().includes(q) ||
        d.destinationName.toLowerCase().includes(q) ||
        d.truckReg.toLowerCase().includes(q) ||
        d.driverName.toLowerCase().includes(q) ||
        d.coordinatorName.toLowerCase().includes(q) ||
        d.sealNumber.toLowerCase().includes(q)
      );
    });
  }, [deliveries, searchQuery, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts = { All: deliveries.length };
    STATUS_FILTER_OPTIONS.slice(1).forEach((st) => {
      counts[st] = deliveries.filter((d) => d.status === st).length;
    });
    return counts;
  }, [deliveries]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* ASSIGN NEW DELIVERY DISPATCH FORM */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-naam-border bg-naam-green px-5 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-amber-300">
              <Send className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold sm:text-base">
                Assign New Kit Delivery &amp; Seal Dispatch
              </h2>
              <p className="text-xs text-emerald-100/85">
                Allocate godown stock, tamper-evident truck seal, driver, and NM Village Coordinator
              </p>
            </div>
          </div>

          {selectedKitStock && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-naam-green-dark/70 px-3 py-1.5 text-xs">
              <Package className="h-3.5 w-3.5 text-amber-300" />
              <span>
                {selectedKit?.title}:{' '}
                <strong className="text-white">
                  {selectedKitStock.available}
                </strong>{' '}
                available in stock
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleCreateDelivery} className="p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {/* Source Godown */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Source Godown *
              </label>
              <select
                required
                value={formState.godownId}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, godownId: e.target.value }))
                }
                className="input-field"
              >
                {godowns.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.district})
                  </option>
                ))}
              </select>
            </div>

            {/* Destination Village */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Destination Village *
              </label>
              <select
                required
                value={formState.villageId}
                onChange={(e) => handleVillageChange(e.target.value)}
                className="input-field"
              >
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.district})
                  </option>
                ))}
              </select>
            </div>

            {/* Kit Type */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kit Type &amp; Batch *
              </label>
              <select
                required
                value={formState.kitId}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, kitId: e.target.value }))
                }
                className="input-field"
              >
                {kits.map((k) => {
                  const st = getKitStockStats(k.id);
                  return (
                    <option key={k.id} value={k.id}>
                      {k.title} ({k.batchCode}) — {st.available} avail
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Quantity */}
            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Quantity (Kits) *</span>
                {selectedTruck && (
                  <span className="text-[10px] font-medium text-slate-500">
                    Truck Max: {selectedTruck.maxKits}
                  </span>
                )}
              </label>
              <input
                type="number"
                min="1"
                max={selectedKitStock?.available || 500}
                required
                value={formState.quantity}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, quantity: e.target.value }))
                }
                className="input-field"
              />
            </div>

            {/* Truck Seal Number */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tamper-Evident Truck Seal No. *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  value={formState.sealNumber}
                  onChange={(e) =>
                    setFormState((p) => ({
                      ...p,
                      sealNumber: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="SEAL-MH-8841"
                  className="input-field font-mono uppercase"
                />
                <button
                  type="button"
                  onClick={() =>
                    setFormState((p) => ({
                      ...p,
                      sealNumber: generateSealNumber(),
                    }))
                  }
                  className="shrink-0 rounded-lg border border-naam-border bg-slate-50 p-2 text-slate-600 transition-colors hover:bg-slate-100 hover:text-naam-green"
                  title="Generate new seal number"
                  aria-label="Generate new seal number"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Select Truck */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Select Truck
              </label>
              <select
                value={formState.truckId}
                onChange={(e) => handleTruckChange(e.target.value)}
                className="input-field"
              >
                <option value="">-- Leave Unassigned (Created) --</option>
                {trucks.map((t) => (
                  <option
                    key={t.id}
                    value={t.id}
                    disabled={t.status === 'Maintenance'}
                  >
                    {t.regNumber} • {t.truckType} (Max {t.maxKits}) [{t.status}]
                  </option>
                ))}
              </select>
            </div>

            {/* Select Driver */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Select Driver
              </label>
              <select
                value={formState.driverId}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, driverId: e.target.value }))
                }
                className="input-field"
              >
                <option value="">-- Leave Unassigned --</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({d.licenseClass}) [{d.status}]
                  </option>
                ))}
              </select>
            </div>

            {/* Assign NM Village Coordinator / Field Executive */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                NM Village Coordinator / Field Exec *
              </label>
              <select
                required
                value={formState.coordinatorId}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, coordinatorId: e.target.value }))
                }
                className="input-field"
              >
                {fieldExecutives.map((fe) => (
                  <option key={fe.id} value={fe.id}>
                    {fe.fullName} ({fe.assignedLocation})
                  </option>
                ))}
              </select>
            </div>

            {/* Kit Description */}
            <div className="md:col-span-2 lg:col-span-3">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kit Description &amp; Dispatch Manifest Notes
              </label>
              <input
                type="text"
                value={formState.kitDescription}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    kitDescription: e.target.value,
                  }))
                }
                placeholder="Items included in this consignment..."
                className="input-field"
              />
            </div>

            {/* Submit CTA */}
            <div className="flex items-end">
              <button type="submit" className="btn-primary w-full py-2.5">
                <Send className="h-4 w-4" />
                <span>Create &amp; Assign Delivery</span>
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* LIVE ASSIGNMENTS & AUDIT TABLE */}
      <section className="card-surface overflow-hidden">
        <div className="space-y-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Live Assignments &amp; 5-Stage Verification Ledger ({filteredDeliveries.length})
              </h2>
              <p className="text-xs text-slate-500">
                Monitor sequential gate completion, resolve flagged mismatches, and open printable certificates
              </p>
            </div>

            <div className="relative min-w-[260px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order ID, village, truck, seal, driver..."
                className="input-field pl-9 py-2 text-xs sm:text-sm"
              />
            </div>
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
          <table className="w-full border-collapse text-left text-sm">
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
              {filteredDeliveries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No delivery assignments match your current filter.
                  </td>
                </tr>
              ) : (
                filteredDeliveries.map((dlv) => {
                  const isFlagged = dlv.status === DELIVERY_STATUSES.FLAGGED;
                  const isCompleted = dlv.status === DELIVERY_STATUSES.COMPLETED;
                  const isCreated = dlv.status === DELIVERY_STATUSES.CREATED;

                  return (
                    <tr
                      key={dlv.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        isFlagged ? 'bg-red-50/35' : ''
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900">
                            {dlv.id}
                          </span>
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
                        <p className="mt-0.5 text-xs font-semibold text-slate-800">
                          {dlv.kitTitle}{' '}
                          <span className="font-normal text-slate-500">
                            ({dlv.batchCode})
                          </span>
                        </p>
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

                      <td className="px-4 py-3.5">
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

                      <td className="px-4 py-3.5">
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

                      <td className="px-4 py-3.5">
                        <StatusBadge status={dlv.status} showIcon compact />
                      </td>

                      <td className="px-4 py-3.5">
                        <VerificationProgressBar delivery={dlv} />
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {isCreated && (
                            <button
                              type="button"
                              onClick={() => openAssignTransportModal(dlv)}
                              className="inline-flex items-center gap-1 rounded-lg bg-cyan-600 px-2.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-cyan-700"
                              title="Assign Truck & Driver"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              <span>Assign</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openLiveMapForDelivery(dlv.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-naam-border bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-naam-green"
                            title="Track on Live Map"
                          >
                            <MapPin className="h-3.5 w-3.5" />
                            <span>Map</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setAuditDeliveryId(dlv.id)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                              isFlagged
                                ? 'bg-red-600 text-white hover:bg-red-700'
                                : 'bg-naam-green/10 text-naam-green hover:bg-naam-green hover:text-white'
                            }`}
                            title="Open 5-Stage Verification Audit Drawer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>{isFlagged ? 'Resolve' : 'Audit'}</span>
                          </button>

                          {isCompleted && (
                            <button
                              type="button"
                              onClick={() => setCertificateDeliveryId(dlv.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-naam-green transition-colors hover:bg-naam-green hover:text-white"
                              title="Print Verified Distribution Certificate"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Cert</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ASSIGN TRANSPORT MODAL FOR "CREATED" ORDERS */}
      <Modal
        isOpen={Boolean(assignModalDelivery)}
        onClose={() => setAssignModalDelivery(null)}
        title={`Assign Transport — ${assignModalDelivery?.id || ''}`}
        subtitle={`Allocate a verified truck, driver, and tamper seal for ${assignModalDelivery?.destinationName || ''}`}
        size="md"
      >
        <form onSubmit={handleConfirmTransportAssign} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Select Truck *
            </label>
            <select
              required
              value={assignTransportForm.truckId}
              onChange={(e) => {
                const tId = e.target.value;
                const linked = drivers.find((d) => d.assignedTruckId === tId);
                setAssignTransportForm((p) => ({
                  ...p,
                  truckId: tId,
                  driverId: linked ? linked.id : p.driverId,
                }));
              }}
              className="input-field"
            >
              {trucks.map((t) => (
                <option
                  key={t.id}
                  value={t.id}
                  disabled={t.status === 'Maintenance'}
                >
                  {t.regNumber} ({t.truckType} • Max {t.maxKits} kits) [{t.status}]
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Select Driver *
            </label>
            <select
              required
              value={assignTransportForm.driverId}
              onChange={(e) =>
                setAssignTransportForm((p) => ({
                  ...p,
                  driverId: e.target.value,
                }))
              }
              className="input-field"
            >
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.dlNumber}) [{d.status}]
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Tamper-Evident Seal Number *
            </label>
            <input
              type="text"
              required
              value={assignTransportForm.sealNumber}
              onChange={(e) =>
                setAssignTransportForm((p) => ({
                  ...p,
                  sealNumber: e.target.value.toUpperCase(),
                }))
              }
              className="input-field font-mono uppercase"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
            <button
              type="button"
              onClick={() => setAssignModalDelivery(null)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              <span>Confirm Assignment</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}