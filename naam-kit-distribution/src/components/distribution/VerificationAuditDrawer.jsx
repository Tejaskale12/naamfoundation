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
  UserCheck,
  Users,
  FileCheck2,
  ClipboardCheck,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SlideOverDrawer } from '../common/Modal';
import { StatusBadge, VerificationProgressBar } from '../common/StatusBadge';
import {
  DELIVERY_STATUSES,
  formatDateTime,
  formatCoordinates,
  getVerificationSummary,
} from '../../utils/geoAndFormat';

export default function VerificationAuditDrawer() {
  const {
    deliveries,
    beneficiaryDistributions,
    currentUser,
    auditDeliveryId,
    setAuditDeliveryId,
    setCertificateDeliveryId,
    openLiveMapForDelivery,
    approveAndLockAudit,
    resolveMismatchFlag,
  } = useApp();

  const [auditNotes, setAuditNotes] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [expandedPhoto, setExpandedPhoto] = useState(null);

  const delivery = useMemo(
    () => deliveries.find((d) => d.id === auditDeliveryId) || null,
    [deliveries, auditDeliveryId]
  );

  useEffect(() => {
    setAuditNotes('');
    setResolutionNotes('');
    setExpandedPhoto(null);
  }, [auditDeliveryId]);

  const linkedBeneficiaries = useMemo(() => {
    if (!delivery) return [];
    return beneficiaryDistributions.filter((b) => b.deliveryId === delivery.id);
  }, [beneficiaryDistributions, delivery]);

  if (!delivery) return null;

  const isAdmin = currentUser?.role === 'Admin';
  const v = delivery.verification || {};
  const summary = getVerificationSummary(delivery);
  const isFlagged = delivery.status === DELIVERY_STATUSES.FLAGGED;
  const isLocked = Boolean(v.stage5AdminAudit?.locked);

  const canApproveAndLock =
    isAdmin &&
    !isLocked &&
    !isFlagged &&
    Boolean(v.stage1Dispatch?.verified) &&
    Boolean(v.stage2GpsArrival?.verified) &&
    Boolean(v.stage3Handover?.verified) &&
    Boolean(v.stage4Beneficiary?.verified);

  const handleClose = () => {
    setAuditDeliveryId(null);
  };

  const handleResolveMismatch = (event) => {
    event.preventDefault();
    const ok = resolveMismatchFlag(delivery.id, resolutionNotes);
    if (ok) {
      setResolutionNotes('');
    }
  };

  const handleApproveLock = () => {
    const ok = approveAndLockAudit(delivery.id, auditNotes);
    if (ok) {
      setAuditNotes('');
    }
  };

  const handleOpenCertificate = () => {
    setCertificateDeliveryId(delivery.id);
  };

  const handleJumpToMap = () => {
    setAuditDeliveryId(null);
    openLiveMapForDelivery(delivery.id);
  };

  const checklistItems = [
    { key: 'sealIntact', label: 'Tamper-evident seal intact on arrival' },
    { key: 'packagingDry', label: 'Outer cartons dry & undamaged' },
    { key: 'batchMatched', label: 'Batch code matches dispatch manifest' },
    { key: 'quantityCounted', label: 'Physical kit count completed on site' },
  ];

  return (
    <SlideOverDrawer
      isOpen={Boolean(delivery)}
      onClose={handleClose}
      title={`Verification Audit — ${delivery.id}`}
      subtitle={`${delivery.kitTitle} (${delivery.batchCode}) • ${delivery.sourceName} → ${delivery.destinationName}`}
      widthClass="max-w-3xl"
      headerRight={<StatusBadge status={delivery.status} showIcon compact />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleJumpToMap}
            className="btn-secondary text-xs"
          >
            <MapPin className="h-3.5 w-3.5 text-naam-green" />
            <span>Track on Live Map</span>
          </button>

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
              <p className="text-[11px] text-slate-500">NM Coordinator</p>
              <p className="mt-0.5 font-bold text-slate-900">
                {delivery.coordinatorName}
              </p>
              <p className="text-[11px] text-slate-500">
                OTP:{' '}
                <span className="font-mono font-bold text-purple-700">
                  {delivery.handoverOtp || 'Pending'}
                </span>
              </p>
            </div>
          </div>
        </section>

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
                      <img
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
                    Stage 2 – In-Transit GPS &amp; 100m Geofence Lock
                  </h4>
                  <p className="text-xs text-slate-500">
                    Truck must arrive within 100m of village coordinates to unlock delivery &amp; OTP
                  </p>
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
                  <p className="text-[11px] text-slate-500">Arrival GPS Stamp</p>
                  <p className="font-mono font-semibold text-slate-900">
                    {formatCoordinates(v.stage2GpsArrival.arrivalCoords)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Distance from Village</p>
                  <p className="font-bold text-naam-green">
                    {v.stage2GpsArrival.distanceAtArrivalMeters}m (Within 100m)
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
                      OTP Matched ({delivery.handoverOtp})
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-naam-green border border-emerald-200">
                      Seal Matched ({delivery.sealNumber})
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
                  <div className="grid grid-cols-1 gap-1 pt-1">
                    {checklistItems.map((item) => {
                      const passed = Boolean(v.stage3Handover.checklist?.[item.key]);
                      return (
                        <div
                          key={item.key}
                          className="flex items-center gap-1.5 text-[11px]"
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              passed ? 'bg-naam-green' : 'bg-red-500'
                            }`}
                          />
                          <span className={passed ? 'text-slate-700' : 'font-semibold text-red-700'}>
                            {item.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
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
                      <img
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

            {linkedBeneficiaries.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-emerald-200/60 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Recent Logged Beneficiary Handovers ({linkedBeneficiaries.length})
                </p>
                <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {linkedBeneficiaries.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {rec.beneficiaryName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {rec.beneficiaryMobile} • OTP {rec.otpCode} Confirmed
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
                    </div>
                  ))}
                </div>
              </div>
            )}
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
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Admin Audit Review Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={auditNotes}
                      onChange={(e) => setAuditNotes(e.target.value)}
                      placeholder="Verify GPS, seal, OTP, POD photo, and beneficiary logs before locking..."
                      className="input-field text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-500">
                      {canApproveAndLock
                        ? 'All preceding stages (1–4) passed. Ready for immutable lock.'
                        : 'Requires Stages 1–4 verified (with no open mismatch flags) to unlock.'}
                    </p>
                    <button
                      type="button"
                      disabled={!canApproveAndLock}
                      onClick={handleApproveLock}
                      className="btn-primary text-xs"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>Approve &amp; Lock Audit</span>
                    </button>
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
            <img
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

          <div className="relative space-y-3 pl-5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-0.5 before:bg-slate-200">
            {[...(delivery.auditTrail || [])].reverse().map((entry, idx) => (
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
                      : idx === 0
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

                <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-[10px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded bg-slate-50 px-2 py-0.5 font-mono text-slate-600 border border-slate-200">
                    <MapPin className="h-3 w-3 text-naam-green" />
                    {formatCoordinates(entry.coords)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-2 py-0.5 text-purple-700 border border-purple-100">
                    <KeyRound className="h-3 w-3" />
                    OTP: {entry.otpStatus}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-naam-green border border-emerald-100">
                    <UserCheck className="h-3 w-3" />
                    Seal: {entry.sealStatus}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </SlideOverDrawer>
  );
}