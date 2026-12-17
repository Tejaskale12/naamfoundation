import React, { useState, useMemo, useEffect } from 'react';
import {
  Truck,
  MapPin,
  CheckCircle2,
  Lock,
  Unlock,
  KeyRound,
  ShieldCheck,
  Navigation,
  Target,
  FastForward,
  AlertCircle,
  Warehouse,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import NaamLogo from '../common/NaamLogo';
import { StatusBadge } from '../common/StatusBadge';
import LiveCameraCapture from '../common/LiveCameraCapture';
import {
  DELIVERY_STATUSES,
  GEOFENCE_RADIUS_METERS,
  isWithinGeofence,
  formatDistance,
} from '../../utils/geoAndFormat';

export default function DriverMobileView({ compactFrame = false }) {
  const {
    deliveries,
    currentUser,
    verifyStage1Dispatch,
    markDriverDelivered,
    advanceTruckAlongRoute,
    simulateArrivalInsideGeofence,
    openLiveMapForDelivery,
  } = useApp();

  // Filter deliveries relevant to Driver workflow (exclude unassigned "Created")
  const driverDeliveries = useMemo(() => {
    const withTransport = deliveries.filter((d) => Boolean(d.truckId));
    if (currentUser?.role === 'Driver' && currentUser?.driverProfileId) {
      const own = withTransport.filter(
        (d) => d.driverId === currentUser.driverProfileId
      );
      if (own.length > 0) return own;
    }
    return withTransport;
  }, [deliveries, currentUser]);

  const [selectedDeliveryId, setSelectedDeliveryId] = useState(() => {
    const preferred =
      driverDeliveries.find((d) => d.status === DELIVERY_STATUSES.IN_TRANSIT) ||
      driverDeliveries.find((d) => d.status === DELIVERY_STATUSES.ASSIGNED) ||
      driverDeliveries[0];
    return preferred?.id || '';
  });

  // Ensure selectedDeliveryId stays valid if state resets
  useEffect(() => {
    if (
      !selectedDeliveryId ||
      !driverDeliveries.some((d) => d.id === selectedDeliveryId)
    ) {
      const fallback =
        driverDeliveries.find(
          (d) => d.status === DELIVERY_STATUSES.IN_TRANSIT
        ) ||
        driverDeliveries.find((d) => d.status === DELIVERY_STATUSES.ASSIGNED) ||
        driverDeliveries[0];
      setSelectedDeliveryId(fallback?.id || '');
    }
  }, [driverDeliveries, selectedDeliveryId]);

  const activeDelivery = useMemo(
    () => driverDeliveries.find((d) => d.id === selectedDeliveryId) || null,
    [driverDeliveries, selectedDeliveryId]
  );

  // Stage 1 Form State
  const [batchVerified, setBatchVerified] = useState(false);
  const [loadCountVerified, setLoadCountVerified] = useState(false);
  const [dlVerified, setDlVerified] = useState(false);
  const [sealInput, setSealInput] = useState('');
  const [loadingPhotoUrl, setLoadingPhotoUrl] = useState('');

  // Reset Stage 1 inputs when switching delivery
  useEffect(() => {
    setBatchVerified(false);
    setLoadCountVerified(false);
    setDlVerified(false);
    setSealInput(activeDelivery?.sealNumber || '');
    setLoadingPhotoUrl('');
  }, [activeDelivery?.id]);

  const geoStatus = useMemo(() => {
    if (!activeDelivery) return { within: false, distanceMeters: Infinity };
    return isWithinGeofence(
      activeDelivery.currentCoords,
      activeDelivery.destinationCoords,
      GEOFENCE_RADIUS_METERS
    );
  }, [activeDelivery]);

  const handleStage1Submit = (event) => {
    event.preventDefault();
    if (!activeDelivery) return;
    verifyStage1Dispatch(activeDelivery.id, {
      batchVerified,
      loadCountVerified,
      dlVerified,
      sealInput,
      loadingPhotoUrl,
    });
  };

  const handleMarkDelivered = () => {
    if (!activeDelivery) return;
    markDriverDelivered(activeDelivery.id);
  };

  const isDirectGodownPickup = activeDelivery?.collectionSource === 'godown';

  return (
    <div
      className={`flex flex-col overflow-hidden bg-slate-50 ${
        compactFrame
          ? 'h-[760px] rounded-[2rem] border-[6px] border-slate-900 shadow-2xl'
          : 'mx-auto min-h-[720px] max-w-md rounded-2xl border border-naam-border shadow-elevated'
      }`}
    >
      {/* Mobile App Top Bar */}
      <header className="shrink-0 bg-naam-green px-4 pb-3.5 pt-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <NaamLogo size="xs" variant="dark" showText />
          <span className="inline-flex items-center gap-1 rounded-full bg-naam-amber px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
            <Truck className="h-3 w-3" />
            Driver App
          </span>
        </div>

        {/* Active Trip Selector */}
        <div className="mt-3">
          <label
            htmlFor="driver-trip-select"
            className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-emerald-200/90"
          >
            Select Assigned Delivery Trip ({driverDeliveries.length})
          </label>
          <select
            id="driver-trip-select"
            value={selectedDeliveryId}
            onChange={(e) => setSelectedDeliveryId(e.target.value)}
            className="w-full rounded-xl border border-white/20 bg-naam-green-dark/80 px-3 py-2 text-xs font-semibold text-white focus:border-amber-300 focus:outline-none"
          >
            {driverDeliveries.map((d) => (
              <option key={d.id} value={d.id} className="text-slate-900">
                {d.id} • {d.destinationName.replace('Village – ', '')} [
                {d.status === DELIVERY_STATUSES.RECEIVED
                  ? d.collectionSource === 'godown'
                    ? 'Godown Pickup'
                    : 'Arrived / OTP'
                  : d.status}
                ]
              </option>
            ))}
          </select>
        </div>
      </header>

      {/* Scrollable Mobile Body */}
      <div className="phone-scroll flex-1 space-y-3.5 overflow-y-auto p-3.5">
        {!activeDelivery ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            No deliveries assigned to this driver yet.
          </div>
        ) : (
          <>
            {/* Consignment Summary Card */}
            <section className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {activeDelivery.id}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-naam-green">
                    Kits: {activeDelivery.dispatchedQty} | Title:{' '}
                    {activeDelivery.kitTitle}
                  </p>
                </div>
                <StatusBadge status={activeDelivery.status} compact />
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex items-start gap-2">
                  <Warehouse className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      Source Godown
                    </p>
                    <p className="font-semibold text-slate-800">
                      {activeDelivery.sourceName}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-naam-green" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase text-slate-400">
                      Destination Village
                    </p>
                    <p className="font-bold text-naam-green">
                      {activeDelivery.destinationName}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 text-[11px]">
                  <div>
                    <span className="block text-[10px] text-slate-400">
                      Vehicle Details
                    </span>
                    <span className="font-bold text-slate-900">
                      {activeDelivery.truckReg}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-slate-400">
                      Tamper Seal No.
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      {activeDelivery.sealNumber}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* STEP 1: START DELIVERY (STAGE 1 DISPATCH VERIFICATION — LIVE CAMERA ONLY) */}
            {activeDelivery.status === DELIVERY_STATUSES.ASSIGNED && (
              <form
                onSubmit={handleStage1Submit}
                className="space-y-3 rounded-xl border border-cyan-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-naam-green text-xs font-bold text-white">
                    1
                  </span>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900">
                      Step 1 – Start Delivery (Godown Gate)
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Verify batch, count, DL, seal &amp; live loading photo
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={batchVerified}
                      onChange={(e) => setBatchVerified(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                    />
                    <span className="text-slate-700">
                      Batch ID verified ({activeDelivery.batchCode})
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={loadCountVerified}
                      onChange={(e) => setLoadCountVerified(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                    />
                    <span className="text-slate-700">
                      Physical load count matched ({activeDelivery.dispatchedQty}{' '}
                      kits)
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={dlVerified}
                      onChange={(e) => setDlVerified(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                    />
                    <span className="text-slate-700">
                      Driver DL checked ({activeDelivery.driverDl})
                    </span>
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Confirm Truck Seal Number *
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

                {/* Live Camera Only — No File Upload */}
                <LiveCameraCapture
                  label="Godown Loading Live Photo Proof"
                  facingMode="environment"
                  stampTitle="GODOWN LOADING VERIFIED"
                  stampSubtitle={`${activeDelivery.dispatchedQty} ${activeDelivery.kitTitle} • ${activeDelivery.truckReg}`}
                  stampMeta={`Seal ${activeDelivery.sealNumber}`}
                  value={loadingPhotoUrl}
                  onCapture={setLoadingPhotoUrl}
                />

                <button
                  type="submit"
                  className="btn-primary w-full py-2.5 text-xs"
                >
                  <Truck className="h-4 w-4" />
                  <span>Verify &amp; Start Delivery (In Transit)</span>
                </button>
              </form>
            )}

            {/* STEP 2: IN-TRANSIT GEOFENCE LOCK & MARK DELIVERED */}
            {activeDelivery.status === DELIVERY_STATUSES.IN_TRANSIT && (
              <section className="space-y-3 rounded-xl border border-amber-200 bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-naam-amber text-xs font-bold text-white">
                      2
                    </span>
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-900">
                        Step 2 – Mark Delivered
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        100m Destination Geofence Lock
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      geoStatus.within
                        ? 'bg-emerald-100 text-naam-green'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {geoStatus.within ? (
                      <Unlock className="h-3 w-3" />
                    ) : (
                      <Lock className="h-3 w-3" />
                    )}
                    {geoStatus.within ? 'Unlocked' : 'Locked'}
                  </span>
                </div>

                {/* Distance & Progress Box */}
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    geoStatus.within
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">
                      Distance to Village Center
                    </span>
                    <span
                      className={`font-extrabold ${
                        geoStatus.within ? 'text-naam-green' : 'text-amber-800'
                      }`}
                    >
                      {formatDistance(geoStatus.distanceMeters)}
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80">
                    <div
                      style={{
                        width: `${Math.round(
                          (activeDelivery.routeProgress || 0) * 100
                        )}%`,
                      }}
                      className="h-full rounded-full bg-naam-green transition-all"
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {geoStatus.within
                      ? 'Truck is inside the 100m village geofence. You may now Mark Delivered to generate the 4-Digit Handover OTP.'
                      : 'Truck must be within 100m of destination coordinates before Mark Delivered unlocks.'}
                  </p>
                </div>

                {/* Quick GPS Demo Controls inside Mobile App */}
                {!geoStatus.within && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => advanceTruckAlongRoute(activeDelivery.id)}
                      className="btn-secondary py-2 text-[11px]"
                    >
                      <FastForward className="h-3.5 w-3.5 text-naam-amber" />
                      <span>Advance GPS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        simulateArrivalInsideGeofence(activeDelivery.id)
                      }
                      className="btn-amber py-2 text-[11px]"
                    >
                      <Target className="h-3.5 w-3.5" />
                      <span>Simulate Arrival</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!geoStatus.within}
                  onClick={handleMarkDelivered}
                  className="btn-primary w-full py-2.5 text-xs"
                >
                  {geoStatus.within ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  <span>
                    {geoStatus.within
                      ? 'Mark Delivered & Generate Handover OTP'
                      : 'Mark Delivered (Locked > 100m)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openLiveMapForDelivery(activeDelivery.id)}
                  className="btn-secondary w-full py-1.5 text-[11px]"
                >
                  <Navigation className="h-3.5 w-3.5 text-naam-green" />
                  <span>View Route on Full Live Map</span>
                </button>
              </section>
            )}

            {/* ARRIVED / OTP HANDOVER DISPLAY */}
            {(activeDelivery.status === DELIVERY_STATUSES.RECEIVED ||
              activeDelivery.status === DELIVERY_STATUSES.FLAGGED ||
              activeDelivery.status === DELIVERY_STATUSES.COMPLETED) && (
              <section className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2 text-naam-green">
                  <ShieldCheck className="h-5 w-5" />
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900">
                      {isDirectGodownPickup
                        ? 'Collected Directly at Godown'
                        : 'Arrival Verified & Handover OTP Issued'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {isDirectGodownPickup
                        ? 'NM Village Coordinator collected this lot directly from godown'
                        : 'Share this 4-digit OTP with NM Village Coordinator'}
                    </p>
                  </div>
                </div>

                {isDirectGodownPickup ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <p className="font-bold">Direct Godown Pickup Completed</p>
                    <p className="mt-0.5 text-[11px] text-amber-800">
                      Coordinator <strong>{activeDelivery.coordinatorName}</strong>{' '}
                      took custody directly at {activeDelivery.sourceName}. No
                      driver handover OTP required.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/70 p-4 text-center">
                    <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-700">
                      <KeyRound className="h-3.5 w-3.5" />
                      4-Digit Handover OTP
                    </p>
                    <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.35em] text-purple-900">
                      {activeDelivery.handoverOtp || '----'}
                    </p>
                    <p className="mt-1.5 text-[11px] text-purple-700">
                      Coordinator:{' '}
                      <strong>{activeDelivery.coordinatorName}</strong>
                    </p>
                  </div>
                )}

                {activeDelivery.status === DELIVERY_STATUSES.FLAGGED && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      Coordinator flagged a quantity mismatch (
                      {activeDelivery.receivedQty}/
                      {activeDelivery.dispatchedQty} kits). Escalated to Admin
                      Audit.
                    </span>
                  </div>
                )}

                {activeDelivery.status === DELIVERY_STATUSES.COMPLETED && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-[11px] font-semibold text-naam-green">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Delivery fully verified &amp; audit-locked by Admin!
                    </span>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}