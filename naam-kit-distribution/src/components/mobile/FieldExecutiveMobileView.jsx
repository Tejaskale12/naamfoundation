import React, { useState, useMemo, useEffect } from 'react';
import {
  ClipboardCheck,
  Users,
  Lock,
  CheckCircle2,
  AlertTriangle,
  UserPlus,
  ShieldCheck,
  Package,
  MapPin,
  Truck,
  Warehouse,
  CreditCard,
  Camera,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import NaamLogo from '../common/NaamLogo';
import { StatusBadge } from '../common/StatusBadge';
import LiveCameraCapture from '../common/LiveCameraCapture';
import { DELIVERY_STATUSES, formatDateTime } from '../../utils/geoAndFormat';

const EMPTY_CHECKLIST = {
  sealIntact: false,
  packagingDry: false,
  batchMatched: false,
  quantityCounted: false,
};

function formatAadhaarInput(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 12);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export default function FieldExecutiveMobileView({ compactFrame = false }) {
  const {
    deliveries,
    beneficiaryDistributions,
    currentUser,
    verifyStage3Handover,
    distributeKitToBeneficiary,
  } = useApp();

  const [subTab, setSubTab] = useState('verify'); // 'verify' | 'distribute'

  // Include Created & Assigned lots so coordinator can collect directly from Godown too
  const coordinatorDeliveries = useMemo(() => {
    if (currentUser?.role === 'Field Executive') {
      const own = deliveries.filter((d) => d.coordinatorId === currentUser.id);
      if (own.length > 0) return own;
    }
    return deliveries;
  }, [deliveries, currentUser]);

  const [selectedDeliveryId, setSelectedDeliveryId] = useState(() => {
    const pendingVerify = coordinatorDeliveries.find(
      (d) =>
        d.status === DELIVERY_STATUSES.RECEIVED &&
        !d.verification?.stage3Handover?.verified
    );
    return (
      pendingVerify?.id ||
      coordinatorDeliveries.find((d) => d.status === DELIVERY_STATUSES.ASSIGNED)
        ?.id ||
      coordinatorDeliveries[0]?.id ||
      ''
    );
  });

  useEffect(() => {
    if (
      !selectedDeliveryId ||
      !coordinatorDeliveries.some((d) => d.id === selectedDeliveryId)
    ) {
      setSelectedDeliveryId(coordinatorDeliveries[0]?.id || '');
    }
  }, [coordinatorDeliveries, selectedDeliveryId]);

  const activeDelivery = useMemo(
    () =>
      coordinatorDeliveries.find((d) => d.id === selectedDeliveryId) || null,
    [coordinatorDeliveries, selectedDeliveryId]
  );

  // Tab 1: Kit Collection (From Driver OR Direct Godown Pickup)
  const [collectionSource, setCollectionSource] = useState('driver'); // 'driver' | 'godown'
  const [otpInput, setOtpInput] = useState('');
  const [sealInput, setSealInput] = useState('');
  const [receivedQtyInput, setReceivedQtyInput] = useState('');
  const [checklist, setChecklist] = useState(EMPTY_CHECKLIST);
  const [remarks, setRemarks] = useState('');
  const [podPhotoUrl, setPodPhotoUrl] = useState('');

  // Tab 2: Villager Distribution (Aadhaar + OTP + Live Selfie)
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [beneficiaryMobile, setBeneficiaryMobile] = useState('');
  const [beneficiaryOtp, setBeneficiaryOtp] = useState('');
  const [selfiePhotoUrl, setSelfiePhotoUrl] = useState('');

  useEffect(() => {
    if (activeDelivery) {
      const canPickupFromGodown =
        activeDelivery.status === DELIVERY_STATUSES.CREATED ||
        activeDelivery.status === DELIVERY_STATUSES.ASSIGNED;

      setCollectionSource(
        activeDelivery.collectionSource ||
          (canPickupFromGodown ? 'godown' : 'driver')
      );
      setOtpInput('');
      setSealInput(activeDelivery.sealNumber || '');
      setReceivedQtyInput(
        activeDelivery.receivedQty !== null &&
          activeDelivery.receivedQty !== undefined
          ? String(activeDelivery.receivedQty)
          : String(activeDelivery.dispatchedQty || '')
      );
      setChecklist(
        activeDelivery.verification?.stage3Handover?.checklist || EMPTY_CHECKLIST
      );
      setRemarks(activeDelivery.verification?.stage3Handover?.remarks || '');
      setPodPhotoUrl(
        activeDelivery.verification?.stage3Handover?.podPhotoUrl || ''
      );
    }
  }, [activeDelivery?.id]);

  const stage3AlreadyDone = Boolean(
    activeDelivery?.verification?.stage3Handover?.verified
  );
  const stage2Arrived = Boolean(
    activeDelivery?.verification?.stage2GpsArrival?.verified
  );

  const isDirectGodown = collectionSource === 'godown';
  const canVerifyNow = isDirectGodown || stage2Arrived;

  const parsedQty = Number(receivedQtyInput);
  const isQtyMismatch =
    activeDelivery &&
    receivedQtyInput !== '' &&
    !Number.isNaN(parsedQty) &&
    parsedQty !== Number(activeDelivery.dispatchedQty);

  const distributionSummary = useMemo(() => {
    if (!activeDelivery) {
      return {
        unlocked: false,
        receivedPool: 0,
        issuedCount: 0,
        remainingCount: 0,
        records: [],
      };
    }

    const s3 = activeDelivery.verification?.stage3Handover || {};
    const unlocked = Boolean(s3.verified && !s3.hasMismatch);
    const receivedPool = Number(
      activeDelivery.receivedQty ?? activeDelivery.dispatchedQty ?? 0
    );
    const issuedCount = Number(
      activeDelivery.verification?.stage4Beneficiary?.distributedCount || 0
    );
    const remainingCount = Math.max(0, receivedPool - issuedCount);
    const records = beneficiaryDistributions.filter(
      (r) => r.deliveryId === activeDelivery.id
    );

    return { unlocked, receivedPool, issuedCount, remainingCount, records };
  }, [activeDelivery, beneficiaryDistributions]);

  const handleConfirmCollection = (event) => {
    event.preventDefault();
    if (!activeDelivery) return;

    const result = verifyStage3Handover(activeDelivery.id, {
      collectionSource,
      otpInput,
      sealInput,
      receivedQty: receivedQtyInput,
      checklist,
      remarks,
      podPhotoUrl,
    });

    if (result?.ok && !result?.hasMismatch) {
      setSubTab('distribute');
    }
  };

  const handleBeneficiarySubmit = (event) => {
    event.preventDefault();
    if (!activeDelivery) return;

    const res = distributeKitToBeneficiary(activeDelivery.id, {
      beneficiaryName,
      aadhaarNumber,
      beneficiaryMobile,
      otpCode: beneficiaryOtp,
      selfiePhotoUrl,
    });

    if (res?.ok) {
      setBeneficiaryName('');
      setAadhaarNumber('');
      setBeneficiaryMobile('');
      setBeneficiaryOtp('');
      setSelfiePhotoUrl('');
    }
  };

  const checklistConfig = [
    { key: 'sealIntact', label: 'Tamper-evident seal / batch label intact' },
    { key: 'packagingDry', label: 'Kit bags/cartons dry & undamaged' },
    { key: 'batchMatched', label: 'Batch code matches dispatch record' },
    { key: 'quantityCounted', label: 'Physical kit count verified on ground' },
  ];

  return (
    <div
      className={`flex flex-col overflow-hidden bg-slate-50 ${
        compactFrame
          ? 'h-[760px] rounded-[2rem] border-[6px] border-slate-900 shadow-2xl'
          : 'mx-auto min-h-[720px] max-w-md rounded-2xl border border-naam-border shadow-elevated'
      }`}
    >
      {/* Mobile Header */}
      <header className="shrink-0 bg-naam-green px-4 pb-3 pt-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <NaamLogo size="xs" variant="dark" showText />
          <span className="inline-flex items-center gap-1 rounded-full bg-purple-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
            <ClipboardCheck className="h-3 w-3" />
            NM Coordinator
          </span>
        </div>

        {/* Lot Selector */}
        <div className="mt-3">
          <label
            htmlFor="fe-delivery-select"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-emerald-200/90"
          >
            Select Kit Lot ({coordinatorDeliveries.length})
          </label>
          <select
            id="fe-delivery-select"
            value={selectedDeliveryId}
            onChange={(e) => setSelectedDeliveryId(e.target.value)}
            className="w-full rounded-xl border border-white/20 bg-naam-green-dark/80 px-3 py-2 text-xs font-semibold text-white focus:border-amber-300 focus:outline-none"
          >
            {coordinatorDeliveries.map((d) => (
              <option key={d.id} value={d.id} className="text-slate-900">
                {d.id} • {d.destinationName.replace('Village – ', '')} (
                {d.dispatchedQty} {d.kitTitle}) [
                {d.status === DELIVERY_STATUSES.RECEIVED ? 'Received' : d.status}
                ]
              </option>
            ))}
          </select>
        </div>

        {/* 2-Tab Switcher */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-naam-green-dark/85 p-1">
          <button
            type="button"
            onClick={() => setSubTab('verify')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition-all ${
              subTab === 'verify'
                ? 'bg-white text-naam-green shadow-sm'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>Collect Kits</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('distribute')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-bold transition-all ${
              subTab === 'distribute'
                ? 'bg-white text-naam-green shadow-sm'
                : 'text-emerald-100 hover:bg-white/10'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Villager Dist.</span>
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="phone-scroll flex-1 space-y-3.5 overflow-y-auto p-3.5">
        {!activeDelivery ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            No kit lots available for this coordinator.
          </div>
        ) : (
          <>
            {/* Lot Summary Strip */}
            <section className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {activeDelivery.id} • {activeDelivery.kitTitle}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                    Godown: {activeDelivery.sourceName}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-naam-green">
                    <MapPin className="h-3 w-3 shrink-0" />
                    Village: {activeDelivery.destinationName}
                  </p>
                </div>
                <StatusBadge status={activeDelivery.status} compact />
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center text-[11px]">
                <div>
                  <span className="block text-[10px] text-slate-400">Qty</span>
                  <span className="font-extrabold text-slate-900">
                    {activeDelivery.dispatchedQty}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Seal</span>
                  <span className="font-mono text-[10px] font-bold text-slate-800">
                    {activeDelivery.sealNumber}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">
                    Driver OTP
                  </span>
                  <span className="font-mono text-[11px] font-extrabold text-purple-700">
                    {activeDelivery.handoverOtp || 'N/A'}
                  </span>
                </div>
              </div>
            </section>

            {/* TAB 1: COLLECT KITS FROM DRIVER OR GODOWN */}
            {subTab === 'verify' && (
              <>
                {stage3AlreadyDone ? (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-naam-green">
                      <CheckCircle2 className="h-5 w-5" />
                      <div>
                        <h3 className="text-xs font-extrabold text-slate-900">
                          Kits Collected (
                          {activeDelivery.collectionSource === 'godown'
                            ? 'Direct Godown Pickup'
                            : 'From Driver'}
                          )
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Received {activeDelivery.receivedQty} of{' '}
                          {activeDelivery.dispatchedQty} kits
                        </p>
                      </div>
                    </div>

                    {activeDelivery.verification?.stage3Handover?.podPhotoUrl && (
                      <img
                        src={
                          activeDelivery.verification.stage3Handover.podPhotoUrl
                        }
                        alt="Live Collection Proof"
                        className="h-28 w-full rounded-lg border border-slate-200 object-cover"
                      />
                    )}

                    <button
                      type="button"
                      onClick={() => setSubTab('distribute')}
                      className="btn-primary w-full py-2 text-xs"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Proceed to Villager Distribution</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-xl border border-purple-200 bg-white p-3.5 shadow-sm">
                    {/* Collection Source Selector: Driver vs. Godown */}
                    <div>
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Kit Collection Responsibility Source
                      </p>
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                        <button
                          type="button"
                          onClick={() => setCollectionSource('driver')}
                          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition-all ${
                            collectionSource === 'driver'
                              ? 'bg-naam-green text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>From Driver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCollectionSource('godown')}
                          className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold transition-all ${
                            collectionSource === 'godown'
                              ? 'bg-naam-amber text-white shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Warehouse className="h-3.5 w-3.5" />
                          <span>From Godown</span>
                        </button>
                      </div>
                    </div>

                    {!canVerifyNow ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                        <div className="flex items-center gap-2 font-bold">
                          <Lock className="h-4 w-4 text-naam-amber" />
                          <span>Awaiting Driver Arrival (100m Geofence)</span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                          Wait for truck {activeDelivery.truckReg} to reach the
                          village, OR switch above to{' '}
                          <strong>From Godown</strong> if you are collecting
                          this lot directly from {activeDelivery.sourceName}.
                        </p>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleConfirmCollection}
                        className="space-y-3"
                      >
                        <div className="grid grid-cols-2 gap-2.5">
                          {!isDirectGodown && (
                            <div>
                              <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                                <span>Driver OTP *</span>
                                {activeDelivery.handoverOtp && (
                                  <span className="font-mono text-[10px] text-purple-600">
                                    ({activeDelivery.handoverOtp})
                                  </span>
                                )}
                              </label>
                              <input
                                type="text"
                                maxLength={4}
                                required
                                value={otpInput}
                                onChange={(e) =>
                                  setOtpInput(e.target.value.replace(/\D/g, ''))
                                }
                                placeholder="0000"
                                className="input-field font-mono text-center text-sm font-extrabold tracking-widest"
                              />
                            </div>
                          )}

                          <div className={isDirectGodown ? 'col-span-2' : ''}>
                            <label className="mb-1 block text-[11px] font-bold text-slate-700">
                              Verify Seal Number *
                            </label>
                            <input
                              type="text"
                              required
                              value={sealInput}
                              onChange={(e) =>
                                setSealInput(e.target.value.toUpperCase())
                              }
                              placeholder={activeDelivery.sealNumber}
                              className="input-field font-mono text-xs uppercase"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-700">
                            <span>Collected Kit Quantity *</span>
                            <span className="text-[10px] text-slate-500">
                              Allocated: {activeDelivery.dispatchedQty}
                            </span>
                          </label>
                          <input
                            type="number"
                            min="0"
                            required
                            value={receivedQtyInput}
                            onChange={(e) => setReceivedQtyInput(e.target.value)}
                            className={`input-field text-xs font-bold ${
                              isQtyMismatch
                                ? 'border-red-400 bg-red-50/50 text-red-900'
                                : ''
                            }`}
                          />
                        </div>

                        {isQtyMismatch && (
                          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-red-800">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                            <span>
                              Mismatch ({parsedQty} vs{' '}
                              {activeDelivery.dispatchedQty}). Remarks are
                              mandatory and will alert Admin.
                            </span>
                          </div>
                        )}

                        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                          {checklistConfig.map((item) => (
                            <label
                              key={item.key}
                              className="flex cursor-pointer items-center gap-2 text-[11px]"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(checklist[item.key])}
                                onChange={(e) =>
                                  setChecklist((prev) => ({
                                    ...prev,
                                    [item.key]: e.target.checked,
                                  }))
                                }
                                className="h-3.5 w-3.5 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                              />
                              <span className="text-slate-700">{item.label}</span>
                            </label>
                          ))}
                        </div>

                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700">
                            {isQtyMismatch
                              ? 'Shortage / Damage Remarks *'
                              : 'Collection Remarks'}
                          </label>
                          <textarea
                            rows={2}
                            required={isQtyMismatch}
                            value={remarks}
                            onChange={(e) => setRemarks(e.target.value)}
                            placeholder="Optional notes..."
                            className="input-field text-xs"
                          />
                        </div>

                        {/* Live Camera ONLY — No Upload Button */}
                        <LiveCameraCapture
                          label={
                            isDirectGodown
                              ? 'Godown Pickup Live Photo Proof'
                              : 'Village Handover (POD) Live Photo'
                          }
                          facingMode="environment"
                          stampTitle={
                            isDirectGodown
                              ? 'DIRECT GODOWN PICKUP'
                              : 'VILLAGE POD VERIFIED'
                          }
                          stampSubtitle={`${activeDelivery.id} • ${
                            receivedQtyInput || activeDelivery.dispatchedQty
                          } Kits`}
                          stampMeta={`Seal ${activeDelivery.sealNumber}`}
                          value={podPhotoUrl}
                          onCapture={setPodPhotoUrl}
                          accentColor={isQtyMismatch ? '#DC2626' : '#0E552B'}
                        />

                        <button
                          type="submit"
                          className={`w-full py-2.5 text-xs ${
                            isQtyMismatch ? 'btn-amber' : 'btn-primary'
                          }`}
                        >
                          <ShieldCheck className="h-4 w-4" />
                          <span>
                            {isQtyMismatch
                              ? 'Submit & Flag Mismatch'
                              : isDirectGodown
                              ? 'Confirm Direct Godown Collection'
                              : 'Confirm Driver Handover'}
                          </span>
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </>
            )}

            {/* TAB 2: VILLAGER DISTRIBUTION (AADHAAR + OTP + LIVE SELFIE) */}
            {subTab === 'distribute' && (
              <div className="space-y-3.5">
                {!distributionSummary.unlocked ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    <div className="flex items-center gap-2 font-bold">
                      <Lock className="h-4 w-4 text-naam-amber" />
                      <span>Villager Distribution Locked</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-800">
                      Collect and verify this kit lot (from Driver or Godown) in
                      Tab 1 first to unlock villager issuance.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
                      <div className="flex items-center justify-between font-bold text-naam-green">
                        <span>Village Kit Pool</span>
                        <span>
                          {distributionSummary.remainingCount} Remaining /{' '}
                          {distributionSummary.receivedPool} Collected
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600">
                        Verified by <strong>Aadhaar Card</strong> +{' '}
                        <strong>OTP</strong> + <strong>Live Selfie</strong>.
                        Duplicate Aadhaar claims for batch{' '}
                        <span className="font-mono font-bold">
                          {activeDelivery.batchCode}
                        </span>{' '}
                        are automatically blocked.
                      </p>
                    </div>

                    <form
                      onSubmit={handleBeneficiarySubmit}
                      className="space-y-2.5 rounded-xl border border-naam-border bg-white p-3.5 shadow-sm"
                    >
                      <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <UserPlus className="h-4 w-4 text-naam-green" />
                        <span>Add Villager / Beneficiary</span>
                      </h3>

                      <div>
                        <label className="mb-1 block text-[11px] font-bold text-slate-700">
                          Beneficiary Full Name (As per Aadhaar) *
                        </label>
                        <input
                          type="text"
                          required
                          value={beneficiaryName}
                          onChange={(e) => setBeneficiaryName(e.target.value)}
                          placeholder="e.g., Tukaram Dagdu Gaikwad"
                          className="input-field text-xs"
                        />
                      </div>

                      <div>
                        <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-700">
                          <CreditCard className="h-3.5 w-3.5 text-naam-green" />
                          <span>12-Digit Aadhaar Card Number *</span>
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={14}
                          required
                          value={aadhaarNumber}
                          onChange={(e) =>
                            setAadhaarNumber(formatAadhaarInput(e.target.value))
                          }
                          placeholder="XXXX XXXX XXXX"
                          className="input-field font-mono text-xs font-bold tracking-wider"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700">
                            Mobile Number *
                          </label>
                          <input
                            type="text"
                            required
                            value={beneficiaryMobile}
                            onChange={(e) =>
                              setBeneficiaryMobile(e.target.value)
                            }
                            placeholder="+91 98XXXXXXXX"
                            className="input-field text-xs"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-bold text-slate-700">
                            4-Digit OTP *
                          </label>
                          <input
                            type="text"
                            maxLength={4}
                            required
                            value={beneficiaryOtp}
                            onChange={(e) =>
                              setBeneficiaryOtp(
                                e.target.value.replace(/\D/g, '')
                              )
                            }
                            placeholder="Enter 4 digits"
                            className="input-field font-mono text-center text-xs font-bold tracking-widest"
                          />
                        </div>
                      </div>

                      {/* Live Selfie Camera Verification — No File Upload */}
                      <LiveCameraCapture
                        label="Beneficiary Live Selfie Verification"
                        facingMode="user"
                        stampTitle="LIVE SELFIE VERIFIED"
                        stampSubtitle={beneficiaryName || 'Villager Handover'}
                        stampMeta={`Aadhaar Linked • OTP ${
                          beneficiaryOtp || '----'
                        }`}
                        value={selfiePhotoUrl}
                        onCapture={setSelfiePhotoUrl}
                      />

                      <button
                        type="submit"
                        disabled={distributionSummary.remainingCount <= 0}
                        className="btn-primary w-full py-2.5 text-xs"
                      >
                        <Package className="h-3.5 w-3.5" />
                        <span>
                          {distributionSummary.remainingCount > 0
                            ? 'Verify Aadhaar, OTP & Selfie → Issue Kit'
                            : 'All Collected Kits Issued'}
                        </span>
                      </button>
                    </form>
                  </>
                )}

                {/* Issued Villagers List */}
                <div className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Issued Villagers ({distributionSummary.records.length})
                  </h4>
                  {distributionSummary.records.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-400">
                      No villager handovers logged for this lot yet.
                    </p>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {distributionSummary.records.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs"
                        >
                          {rec.selfiePhotoUrl ? (
                            <img
                              src={rec.selfiePhotoUrl}
                              alt={`${rec.beneficiaryName} Live Selfie`}
                              className="h-11 w-11 shrink-0 rounded-lg border border-emerald-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-500">
                              <Camera className="h-4 w-4" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <p className="truncate font-bold text-slate-900">
                                {rec.beneficiaryName}
                              </p>
                              <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-naam-green">
                                {rec.serializedKitId}
                              </span>
                            </div>
                            <p className="mt-0.5 font-mono text-[10px] font-semibold text-slate-700">
                              Aadhaar: {rec.aadhaarMasked || 'XXXX-XXXX-XXXX'}
                            </p>
                            <p className="mt-0.5 text-[10px] text-slate-500">
                              {rec.beneficiaryMobile} • OTP {rec.otpCode} •{' '}
                              {formatDateTime(rec.distributedAt)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}