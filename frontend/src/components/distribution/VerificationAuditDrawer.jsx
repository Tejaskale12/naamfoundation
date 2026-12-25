import React, { useState, useMemo, useEffect } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  MapPin,
  Lock,
  Printer,
  Camera,
  KeyRound,
  Truck,
  Users,
  FileCheck2,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, useList } from '../common/ListTools';
import AuthImage from '../common/AuthImage';
import KitLines from '../common/KitLines';
import { ConfirmDialog, SlideOverDrawer } from '../common/Modal';
import { StatusBadge, VerificationProgressBar } from '../common/StatusBadge';
import {
  DELIVERY_STATUSES,
  formatDateTime,
  formatDistance,
  getVerificationSummary,
} from '../../utils/geoAndFormat';

// Every stage names the coordinator of this stop, because each stop of a trip has its own
function StageCoordinator({ delivery }) {
  return (
    <p className="mt-1 text-xs text-slate-600">
      NM Coordinator: <strong className="text-purple-800">{delivery.coordinatorName}</strong> ({delivery.destinationName})
    </p>
  );
}

// The photo is allowed from any place, but the admin must see when the place looks wrong
function FarWarning({ children }) {
  return (
    <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] font-semibold text-amber-900">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-naam-amber" />
      <span>{children}</span>
    </p>
  );
}

const NO_ENTRIES = [];

// People who got a kit from this delivery
function HandoverList({ records }) {
  const list = useList(records, (r) => `${r.beneficiaryName} ${r.beneficiaryMobile} ${r.serializedKitId} ${r.kitTitle}`, { size: 5 });
  if (!records.length) return null;
  return (
    <div className="mt-3 space-y-1.5 border-t border-emerald-200/60 pt-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Recent Logged Beneficiary Handovers ({records.length})</p>
      <SearchBox list={list} placeholder="Search name, mobile, kit ID..." label="Search handovers" className="w-full" />
      {list.found.length === 0 && <p className="text-xs text-slate-500">Nothing matches your search.</p>}
      <div className="space-y-1.5">
        {list.shown.map((rec) => (
          <div
            key={rec.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
          >
            <div>
              <p className="font-bold text-slate-900">
                {rec.beneficiaryName}
              </p>
              <p className="text-[11px] text-slate-500">
                {rec.beneficiaryMobile} • OTP confirmed
              </p>
            </div>
            <div className="text-right">
              <span className="inline-block rounded bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-naam-green border border-emerald-200">
                {rec.serializedKitId}
              </span>
              <p className="mt-0.5 text-[10px] text-slate-400">
                {formatDateTime(rec.distributedAt)}
              </p>
            </div>
            {rec.farFromVillageMeters && (
              <p className="flex w-full items-center gap-1 text-[11px] font-semibold text-amber-800">
                <AlertTriangle className="h-3 w-3 shrink-0" />
                Photo taken {formatDistance(rec.farFromVillageMeters)} from {rec.villageName}
              </p>
            )}
          </div>
        ))}
      </div>
      <Pager list={list} compact />
    </div>
  );
}

// Everything that happened, newest first
function AuditTrail({ entries }) {
  const newestFirst = useMemo(() => [...entries].reverse(), [entries]);
  const list = useList(newestFirst, (e) => `${e.action} ${e.actor} ${e.role} ${e.details} ${formatDateTime(e.timestamp)}`);
  return (
    <div data-list className="scroll-mt-20">
      {entries.length > 0 && <SearchBox list={list} placeholder="Search event, person, details..." label="Search the audit trail" className="mb-3 w-full" />}
      {entries.length > 0 && list.found.length === 0 && <p className="text-xs text-slate-500">Nothing matches your search.</p>}
      <div className="relative space-y-3 pl-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-0.5 before:bg-slate-200">
        {list.shown.map((entry, idx) => (
          <div
            key={entry.id || idx}
            className="relative rounded-xl border border-naam-border bg-white p-3.5 shadow-sm"
          >
            <span
              aria-hidden="true"
              className={`absolute -left-[21px] top-4 h-3 w-3 rounded-full border-2 border-white shadow-sm ${
                entry.action.toLowerCase().includes('mismatch') ||
                entry.action.toLowerCase().includes('flagged')
                  ? 'bg-red-600'
                  : entry === newestFirst[0]
                  ? 'bg-naam-green'
                  : 'bg-slate-400'
              }`}
            />

            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  {entry.action}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {entry.actor}
                  </span>{' '}
                  • {entry.role}
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                {formatDateTime(entry.timestamp)}
              </span>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {entry.details}
            </p>

          </div>
        ))}
      </div>
      <Pager list={list} compact />
    </div>
  );
}

export default function VerificationAuditDrawer() {
  const {
    deliveries,
    cancelledDeliveries,
    beneficiaryDistributions,
    currentUser,
    auditDeliveryId,
    setAuditDeliveryId,
    setCertificateDeliveryId,
    openLiveMapForDelivery,
    approveAndLockAudit,
    resolveMismatchFlag,
  } = useApp();

  const [resolutionNotes, setResolutionNotes] = useState('');
  const [expandedPhoto, setExpandedPhoto] = useState(null);
  const [askLock, setAskLock] = useState(false);

  const delivery = useMemo(
    () => [...deliveries, ...cancelledDeliveries].find((d) => d.id === auditDeliveryId) || null,
    [deliveries, cancelledDeliveries, auditDeliveryId]
  );

  useEffect(() => {
    setResolutionNotes('');
    setExpandedPhoto(null);
    setAskLock(false);
  }, [auditDeliveryId]);

  const linkedBeneficiaries = useMemo(() => {
    if (!delivery) return [];
    return beneficiaryDistributions.filter((b) => b.deliveryId === delivery.id);
  }, [beneficiaryDistributions, delivery]);

  // Kits that this coordinator gave after receiving this delivery, but from other deliveries
  const givenElsewhere = useMemo(() => {
    const since = delivery?.verification?.stage3Handover?.timestamp;
    if (!since) return [];
    const others = new Set(deliveries.filter((d) => d.coordinatorId === delivery.coordinatorId && d.id !== delivery.id).map((d) => d.id));
    return beneficiaryDistributions.filter((b) => others.has(b.deliveryId) && new Date(b.distributedAt) > new Date(since));
  }, [beneficiaryDistributions, deliveries, delivery]);

  if (!delivery) return null;

  const isAdmin = currentUser?.role === 'Admin';
  const v = delivery.verification || {};
  const summary = getVerificationSummary(delivery);
  const isFlagged = delivery.status === DELIVERY_STATUSES.FLAGGED;
  const isLocked = Boolean(v.stage5AdminAudit?.locked);
  const isCancelled = delivery.status === DELIVERY_STATUSES.CANCELLED;

  const canApproveAndLock =
    isAdmin &&
    !isLocked &&
    !isFlagged &&
    !isCancelled &&
    Boolean(v.stage1Dispatch?.verified) &&
    Boolean(v.stage2GpsArrival?.verified) &&
    Boolean(v.stage3Handover?.verified) &&
    (Boolean(v.stage4Beneficiary?.verified) || delivery.receivedQty === 0); // 0 = every kit was lost

  // Exactly what is missing before the lock, so nobody has to guess
  const missing = isCancelled ? 'This delivery is cancelled, so it cannot be locked.'
    : isFlagged ? 'Clear the quantity mismatch in Stage 3 first.'
    : !v.stage1Dispatch?.verified ? 'Stage 1 is missing: the driver has not started the trip.'
    : !v.stage2GpsArrival?.verified ? 'Stage 2 is missing: the vehicle has not reached the village.'
    : !v.stage3Handover?.verified ? `Stage 3 is missing: ${delivery.coordinatorName} has not received the kits.`
    : `Stage 4 is missing: ${delivery.coordinatorName} has not given any kit from ${delivery.id} yet.`;
  const kitsLeft = (delivery.receivedQty || 0) - (v.stage4Beneficiary?.distributedCount || 0);

  const handleClose = () => {
    setAuditDeliveryId(null);
  };

  const handleResolveMismatch = async (event) => {
    event.preventDefault();
    const ok = await resolveMismatchFlag(delivery, resolutionNotes);
    if (ok) {
      setResolutionNotes('');
    }
  };

  const handleApproveLock = () => approveAndLockAudit(delivery);

  const handleOpenCertificate = () => {
    setAuditDeliveryId(null); // the drawer would cover the certificate
    setCertificateDeliveryId(delivery.id);
  };

  const handleJumpToMap = () => {
    setAuditDeliveryId(null);
    openLiveMapForDelivery(delivery.id);
  };

  const tripStops = [...deliveries, ...cancelledDeliveries]
    .filter((d) => d.tripId === delivery.tripId)
    .sort((a, b) => a.stopNumber - b.stopNumber);

  return (
    <>
    <SlideOverDrawer
      isOpen={Boolean(delivery)}
      onClose={handleClose}
      title={`Verification Audit — ${delivery.id}`}
      subtitle={`${delivery.kitSummary} • ${delivery.sourceName} → ${delivery.destinationName}`}
      widthClass="max-w-3xl"
      headerRight={<StatusBadge status={delivery.status} showIcon compact />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
          {isCancelled ? <span /> : (
          <button
            type="button"
            onClick={handleJumpToMap}
            className="btn-secondary text-xs"
          >
            <MapPin className="h-3.5 w-3.5 text-naam-green" />
            <span>Track on Live Map</span>
          </button>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {isLocked && (
              <button
                type="button"
                onClick={handleOpenCertificate}
                className="btn-primary text-xs"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print Verified Certificate</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="btn-secondary text-xs"
            >
              Close Drawer
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {isCancelled && (
          <section className="rounded-xl border border-slate-300 bg-slate-100 p-4 text-xs text-slate-700">
            <p className="text-sm font-extrabold text-slate-900">This Delivery Is Cancelled</p>
            <p className="mt-0.5">{delivery.cancelReason ? `Reason: ${delivery.cancelReason}` : 'It was cancelled before the vehicle started.'}</p>
          </section>
        )}
        {/* Who receives the kits. A trip can have more stops, each with its own coordinator. */}
        <section className="rounded-xl border border-purple-200 bg-purple-50/70 p-4 text-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-purple-700">NM Coordinator</p>
          <p className="mt-0.5 text-base font-extrabold text-slate-900">{delivery.coordinatorName}</p>
          <p className="text-slate-600">{delivery.destinationName} • Stop {delivery.stopNumber} of {delivery.tripLotCount}</p>
          {tripStops.length > 1 && (
            <div className="mt-3 border-t border-purple-200 pt-2.5">
              <p className="font-bold text-slate-700">All Stops of This Trip</p>
              <ul className="mt-1 divide-y divide-purple-100">
                {tripStops.map((d) => (
                  <li key={d.id} className={`flex justify-between gap-3 py-1.5 ${d.id === delivery.id ? 'font-bold text-slate-900' : 'text-slate-600'}`}>
                    <span>{d.stopNumber}. {d.destinationName}</span>
                    <span className="text-right">{d.coordinatorName}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Progress & Core Consignment Metadata */}
        <section className="rounded-xl border border-naam-border bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                5-Stage Verification Progress
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {summary.completedCount} of 5 Sequential Gates Verified
              </p>
            </div>
            <div className="w-full sm:w-52">
              <VerificationProgressBar delivery={delivery} />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-3.5 text-xs sm:grid-cols-4">
            <div>
              <p className="text-[11px] text-slate-500">Dispatched / Received</p>
              <p className="mt-0.5 font-bold text-slate-900">
                {delivery.dispatchedQty} /{' '}
                <span
                  className={
                    delivery.receivedQty !== null &&
                    delivery.receivedQty !== delivery.dispatchedQty
                      ? 'text-red-600'
                      : 'text-naam-green'
                  }
                >
                  {delivery.receivedQty !== null ? delivery.receivedQty : '—'}
                </span>{' '}
                kits
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Truck Seal No.</p>
              <p className="mt-0.5 font-mono font-bold text-slate-900">
                {delivery.sealNumber}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Truck &amp; Driver</p>
              <p className="mt-0.5 font-bold text-slate-900">
                {delivery.truckReg}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {delivery.driverName}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Handover OTP</p>
              <p className="mt-0.5 font-mono font-bold text-purple-700">
                {delivery.handoverOtp || 'Pending'}
              </p>
            </div>
          </div>
        </section>

        <KitLines kits={delivery.kits} />

        {/* Flagged Mismatch Alert & Admin Reconciliation Box */}
        {isFlagged && (
          <section className="rounded-xl border border-red-200 bg-red-50/90 p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-extrabold text-red-900">
                  Flagged / Quantity Mismatch Hold ({delivery.receivedQty} Received vs{' '}
                  {delivery.dispatchedQty} Dispatched)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-red-800">
                  <span className="font-bold">Coordinator Remarks: </span>
                  {v.stage3Handover?.remarks || 'No remarks provided.'}
                </p>

                {isAdmin && (
                  <form
                    onSubmit={handleResolveMismatch}
                    className="mt-3 space-y-2.5 border-t border-red-200 pt-3"
                  >
                    <label className="block text-xs font-bold text-red-900">
                      Admin Shortage Reconciliation Notes (Clears Hold for Stage 4)
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={resolutionNotes}
                      onChange={(e) => setResolutionNotes(e.target.value)}
                      placeholder="e.g., Vendor claim logged for 2 damaged kits; approved 98 intact kits for village distribution..."
                      className="input-field border-red-300 text-xs focus:border-red-500 focus:ring-red-200"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-red-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Reconcile Mismatch &amp; Unlock Stage 4</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 5 Sequential Verification Gate Cards */}
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Mandatory 5-Stage Verification Gates
          </h3>

          {/* STAGE 1 */}
          <div
            className={`rounded-xl border p-4 ${
              v.stage1Dispatch?.verified
                ? 'border-emerald-200 bg-emerald-50/40'
                : 'border-naam-border bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    v.stage1Dispatch?.verified
                      ? 'bg-naam-green text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  1
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Stage 1 – Dispatch Verification (Godown)
                  </h4>
                  <p className="text-xs text-slate-500">
                    Batch ID, Physical Load Count, Tamper Seal, Driver DL &amp; Loading Photo
                  </p>
                  <StageCoordinator delivery={delivery} />
                </div>
              </div>
              {v.stage1Dispatch?.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-naam-green">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Pending
                </span>
              )}
            </div>

            {v.stage1Dispatch?.verified && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-emerald-200/60 pt-3 sm:grid-cols-12">
                <div className="space-y-1 text-xs text-slate-700 sm:col-span-7">
                  <p>
                    <span className="font-semibold text-slate-900">Seal Confirmed:</span>{' '}
                    <span className="font-mono font-bold text-naam-green">
                      {v.stage1Dispatch.sealNumberConfirmed}
                    </span>
                  </p>
                  <p>
                    <span className="font-semibold text-slate-900">Driver DL:</span>{' '}
                    {delivery.driverDl} (Verified)
                  </p>
                  <p>
                    <span className="font-semibold text-slate-900">Verified By:</span>{' '}
                    {v.stage1Dispatch.verifiedBy}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Timestamp: {formatDateTime(v.stage1Dispatch.timestamp)}
                  </p>
                </div>
                {v.stage1Dispatch.loadingPhotoUrl && (
                  <div className="sm:col-span-5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPhoto({
                          title: 'Stage 1 — Godown Loading Photo Proof',
                          url: v.stage1Dispatch.loadingPhotoUrl,
                        })
                      }
                      className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-sm"
                    >
                      <AuthImage
                        src={v.stage1Dispatch.loadingPhotoUrl}
                        alt="Godown Loading Proof"
                        className="h-24 w-full object-cover transition-transform group-hover:scale-105"
                      />
                      <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Camera className="h-3 w-3" />
                        Inspect
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
            {v.stage1Dispatch?.farFromGodownMeters && (
              <FarWarning>The loading photo was taken {formatDistance(v.stage1Dispatch.farFromGodownMeters)} from {delivery.sourceName}. Please check it.</FarWarning>
            )}
          </div>

          {/* STAGE 2 */}
          <div
            className={`rounded-xl border p-4 ${
              v.stage2GpsArrival?.verified
                ? 'border-emerald-200 bg-emerald-50/40'
                : 'border-naam-border bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    v.stage2GpsArrival?.verified
                      ? 'bg-naam-green text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  2
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Stage 2 – In-Transit GPS &amp; {delivery.geofenceMeters}m Geofence Lock
                  </h4>
                  <p className="text-xs text-slate-500">
                    Truck must arrive within {delivery.geofenceMeters}m of village coordinates to unlock delivery &amp; OTP
                  </p>
                  <StageCoordinator delivery={delivery} />
                </div>
              </div>
              {v.stage2GpsArrival?.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-naam-green">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Geofence Cleared
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                  <Truck className="h-3.5 w-3.5" />
                  {delivery.status === DELIVERY_STATUSES.IN_TRANSIT
                    ? `${Math.round((delivery.routeProgress || 0) * 100)}% En Route`
                    : 'Awaiting Transit'}
                </span>
              )}
            </div>

            {v.stage2GpsArrival?.verified && (
              <div className="mt-3 grid grid-cols-1 gap-2 border-t border-emerald-200/60 pt-3 text-xs text-slate-700 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] text-slate-500">Arrival Time</p>
                  <p className="font-mono font-semibold text-slate-900">
                    {formatDateTime(v.stage2GpsArrival.timestamp)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Distance from Village</p>
                  <p className="font-bold text-naam-green">
                    {v.stage2GpsArrival.distanceAtArrivalMeters ?? '—'} m (inside the allowed area)
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Handover OTP Generated</p>
                  <p className="inline-flex items-center gap-1 font-mono font-bold text-purple-700">
                    <KeyRound className="h-3.5 w-3.5" />
                    {delivery.handoverOtp}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* STAGE 3 */}
          <div
            className={`rounded-xl border p-4 ${
              v.stage3Handover?.hasMismatch
                ? 'border-red-200 bg-red-50/40'
                : v.stage3Handover?.verified
                ? 'border-emerald-200 bg-emerald-50/40'
                : 'border-naam-border bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    v.stage3Handover?.hasMismatch
                      ? 'bg-red-600 text-white'
                      : v.stage3Handover?.verified
                      ? 'bg-naam-green text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  3
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Stage 3 – Dual-Party Handover (Driver ↔ NM Village Coordinator)
                  </h4>
                  <p className="text-xs text-slate-500">
                    4-Digit OTP match, Seal check, Dispatched vs. Received Qty, Checklist &amp; POD Photo
                  </p>
                  <StageCoordinator delivery={delivery} />
                </div>
              </div>
              {v.stage3Handover?.hasMismatch ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Flagged Mismatch
                </span>
              ) : v.stage3Handover?.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-naam-green">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Pending Handover
                </span>
              )}
            </div>

            {v.stage3Handover?.verified && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-200/70 pt-3 sm:grid-cols-12">
                <div className="space-y-1.5 text-xs text-slate-700 sm:col-span-7">
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-naam-green border border-emerald-200">
                      OTP Matched
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-naam-green border border-emerald-200">
                      Seal {delivery.sealNumber}
                    </span>
                  </div>
                  <p>
                    <span className="font-semibold text-slate-900">Quantity Check:</span>{' '}
                    Received{' '}
                    <span className="font-bold">
                      {v.stage3Handover.receivedQty}
                    </span>{' '}
                    vs Dispatched{' '}
                    <span className="font-bold">{delivery.dispatchedQty}</span>
                  </p>
                  {v.stage3Handover.remarks && (
                    <p className="rounded-lg bg-white/80 p-2 text-[11px] text-slate-600 border border-slate-200">
                      <span className="font-semibold text-slate-800">Remarks: </span>
                      {v.stage3Handover.remarks}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500">
                    Verified by {v.stage3Handover.verifiedBy} •{' '}
                    {formatDateTime(v.stage3Handover.timestamp)}
                  </p>
                </div>

                {v.stage3Handover.podPhotoUrl && (
                  <div className="sm:col-span-5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPhoto({
                          title: 'Stage 3 — Village Proof of Delivery (POD) Photo',
                          url: v.stage3Handover.podPhotoUrl,
                        })
                      }
                      className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-sm"
                    >
                      <AuthImage
                        src={v.stage3Handover.podPhotoUrl}
                        alt="Proof of Delivery"
                        className="h-28 w-full object-cover transition-transform group-hover:scale-105"
                      />
                      <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-slate-900/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                        <Camera className="h-3 w-3" />
                        Inspect POD
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* STAGE 4 */}
          <div
            className={`rounded-xl border p-4 ${
              v.stage4Beneficiary?.verified
                ? 'border-emerald-200 bg-emerald-50/40'
                : 'border-naam-border bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    v.stage4Beneficiary?.verified
                      ? 'bg-naam-green text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  4
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Stage 4 – Villager / Beneficiary Distribution Verification
                  </h4>
                  <p className="text-xs text-slate-500">
                    Serialized kit IDs, beneficiary OTP confirmation &amp; duplicate-claim prevention
                  </p>
                  <StageCoordinator delivery={delivery} />
                </div>
              </div>
              {v.stage4Beneficiary?.verified ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-naam-green">
                  <Users className="h-3.5 w-3.5" />
                  {v.stage4Beneficiary.distributedCount} /{' '}
                  {delivery.receivedQty ?? delivery.dispatchedQty} Issued
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5" />
                  Pending Village Issue
                </span>
              )}
            </div>

            {v.stage3Handover?.verified && !v.stage4Beneficiary?.verified && !isLocked && delivery.receivedQty > 0 && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                <p>No kit of this delivery is given yet. {delivery.coordinatorName} must select <strong>{delivery.id}</strong> in My Work → Give Kits.</p>
                {givenElsewhere.length > 0 && (
                  <p className="mt-1">
                    {givenElsewhere.length} {givenElsewhere.length === 1 ? 'kit was' : 'kits were'} given after this delivery was received, but from{' '}
                    <strong>{[...new Set(givenElsewhere.map((b) => b.deliveryId))].join(', ')}</strong>. They count for that delivery.
                  </p>
                )}
              </div>
            )}

            <HandoverList key={`people-${delivery.id}`} records={linkedBeneficiaries} />
          </div>

          {/* STAGE 5 */}
          <div
            className={`rounded-xl border p-4 ${
              isLocked
                ? 'border-naam-green bg-naam-green-soft/70'
                : 'border-naam-border bg-white'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isLocked
                      ? 'bg-naam-green text-white'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  5
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">
                    Stage 5 – Admin Audit &amp; Verification Lock
                  </h4>
                  <p className="text-xs text-slate-500">
                    Final sign-off marks order Completed and issues a printable Verified Distribution Certificate
                  </p>
                  <StageCoordinator delivery={delivery} />
                </div>
              </div>
              {isLocked ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-naam-green px-2.5 py-0.5 text-[11px] font-bold text-white">
                  <Lock className="h-3 w-3" />
                  Audit Locked
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  <FileCheck2 className="h-3.5 w-3.5" />
                  Awaiting Approval
                </span>
              )}
            </div>

            {isLocked ? (
              <div className="mt-3 space-y-2 border-t border-emerald-200 pt-3 text-xs text-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p>
                      <span className="font-semibold text-slate-900">Certificate ID:</span>{' '}
                      <span className="font-mono font-bold text-naam-green">
                        {v.stage5AdminAudit.certificateId}
                      </span>
                    </p>
                    <p className="mt-0.5">
                      <span className="font-semibold text-slate-900">Approved By:</span>{' '}
                      {v.stage5AdminAudit.approvedBy} •{' '}
                      {formatDateTime(v.stage5AdminAudit.approvedAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenCertificate}
                    className="btn-primary px-3 py-1.5 text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Open Certificate</span>
                  </button>
                </div>
                {v.stage5AdminAudit.notes && (
                  <p className="rounded-lg bg-white/90 p-2.5 text-[11px] text-slate-600 border border-emerald-200">
                    {v.stage5AdminAudit.notes}
                  </p>
                )}
              </div>
            ) : (
              isAdmin && (
                <div className="mt-3 space-y-3 border-t border-slate-200/80 pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500">
                      {canApproveAndLock
                        ? `Stages 1–4 are done.${kitsLeft > 0 ? ` Kits not given yet: ${kitsLeft}. They cannot be given after the lock.` : ''}`
                        : missing}
                      {!currentUser.isSuperAdmin && <strong className="block text-slate-700">Only the Superadmin can approve and lock.</strong>}
                    </p>
                    {currentUser.isSuperAdmin && (
                    <button
                      type="button"
                      disabled={!canApproveAndLock}
                      onClick={() => setAskLock(true)}
                      className="btn-primary text-xs"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Approve &amp; Lock Audit</span>
                    </button>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </section>

        {/* Expanded Photo Lightbox Preview (Inline inside Drawer) */}
        {expandedPhoto && (
          <section className="rounded-xl border border-naam-green/30 bg-slate-900 p-4 text-white">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold">
                <Camera className="h-4 w-4 text-amber-300" />
                {expandedPhoto.title}
              </p>
              <button
                type="button"
                onClick={() => setExpandedPhoto(null)}
                className="rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
              >
                Close Preview
              </button>
            </div>
            <AuthImage
              src={expandedPhoto.url}
              alt={expandedPhoto.title}
              className="max-h-72 w-full rounded-lg bg-white object-contain"
            />
          </section>
        )}

        {/* Immutable Verification Audit Trail */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
              <ClipboardCheck className="h-4 w-4 text-naam-green" />
              Immutable Verification Audit Trail ({delivery.auditTrail?.length || 0} Events)
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
              <Sparkles className="h-3 w-3 text-naam-amber" />
              Append-Only Log
            </span>
          </div>

          <AuditTrail key={`trail-${delivery.id}`} entries={delivery.auditTrail || NO_ENTRIES} />
        </section>
      </div>
    </SlideOverDrawer>
    <ConfirmDialog isOpen={askLock} onClose={() => setAskLock(false)} onConfirm={handleApproveLock}
      title={`Lock ${delivery.id} for Ever?`} confirmLabel="Approve & Lock">
      <p>After the lock nothing in this delivery can be changed, and the certificate is made.</p>
      <p>{delivery.destinationName}, {delivery.coordinatorName}: {v.stage4Beneficiary?.distributedCount || 0} of {delivery.receivedQty} kits given.</p>
      {kitsLeft > 0 && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 font-bold text-amber-900">
          {kitsLeft} {kitsLeft === 1 ? 'kit is' : 'kits are'} not given yet and cannot be given after the lock.
        </p>
      )}
    </ConfirmDialog>
    </>
  );
}