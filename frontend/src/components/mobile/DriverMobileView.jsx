import React, { useState, useMemo, useEffect } from 'react';
import { ArrivedStops, firstOpenStop, useOpenNextStop } from './ArrivedStops';
import {
  Truck,
  CheckCircle2,
  Lock,
  Unlock,
  KeyRound,
  ShieldCheck,
  Navigation,
  AlertCircle,
  Radio,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_MODE } from '../../services/api';
import { IN_ANDROID_APP } from '../../services/tracker';
import NaamLogo from '../common/NaamLogo';
import Select from '../common/Select';
import { StatusBadge } from '../common/StatusBadge';
import LiveVehicle from '../common/LiveVehicle';
import LiveCameraCapture from '../common/LiveCameraCapture';
import {
  DELIVERY_STATUSES,
  isWithinGeofence,
  timeAgo,
} from '../../utils/geoAndFormat';

export default function DriverMobileView() {
  const {
    deliveries,
    verifyStage1Dispatch,
    markDriverDelivered,
    openLiveMapForDelivery,
    testDrive,
    setTestDrive,
    gpsError,
  } = useApp();

  // The server sends only this driver's own. Newest trip first, stops in order.
  const driverDeliveries = useMemo(
    () => [...deliveries].sort((a, b) => b.tripId - a.tripId || a.stopNumber - b.stopNumber),
    [deliveries]
  );

  const [selectedDeliveryId, setSelectedDeliveryId] = useState('');
  const firstId = (firstOpenStop(driverDeliveries) || driverDeliveries[0])?.id || '';
  useEffect(() => {
    if (!driverDeliveries.some((d) => d.id === selectedDeliveryId)) setSelectedDeliveryId(firstId);
  }, [driverDeliveries, selectedDeliveryId, firstId]);
  // The driver always sees the OTP of a stop that is reached, also after the stop before it is finished
  useOpenNextStop(driverDeliveries, selectedDeliveryId, setSelectedDeliveryId, { afterHandover: true });

  const activeDelivery = useMemo(
    () => driverDeliveries.find((d) => d.id === selectedDeliveryId) || null,
    [driverDeliveries, selectedDeliveryId]
  );

  // Stage 1 Form State
  const [batchVerified, setBatchVerified] = useState(false);
  const [loadCountVerified, setLoadCountVerified] = useState(false);
  const [dlVerified, setDlVerified] = useState(false);
  const [sealInput, setSealInput] = useState('');
  const [photo, setPhoto] = useState(null);
  const [saving, setSaving] = useState(false);

  // Reset Stage 1 inputs when switching delivery
  useEffect(() => {
    setBatchVerified(false);
    setLoadCountVerified(false);
    setDlVerified(false);
    setSealInput('');
    setPhoto(null);
  }, [activeDelivery?.id]);

  const geoStatus = useMemo(() => {
    if (!activeDelivery) return { within: false, distanceMeters: Infinity };
    return isWithinGeofence(
      activeDelivery.currentCoords,
      activeDelivery.destinationCoords,
      activeDelivery.geofenceMeters
    );
  }, [activeDelivery]);

  const run = async (action) => {
    setSaving(true);
    await action();
    setSaving(false);
  };
  const handleStage1Submit = (event) => {
    event.preventDefault();
    run(() => verifyStage1Dispatch(activeDelivery, { sealInput, photo }));
  };
  const handleMarkDelivered = () => run(() => markDriverDelivered(activeDelivery));
  const handedOver = Boolean(activeDelivery?.verification.stage3Handover.verified);


  return (
    <div
      className={`field-page flex flex-col overflow-hidden bg-slate-50 mx-auto min-h-[720px] max-w-md rounded-2xl border border-naam-border shadow-elevated`}
    >
      {/* Mobile App Top Bar */}
      <header className="shrink-0 bg-naam-green px-4 pb-3.5 pt-4 text-white">
        <div className="flex items-center justify-between gap-2">
          <NaamLogo size="xs" variant="dark" showText />
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-naam-amber px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-sm">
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
            Select Stop ({driverDeliveries.length})
          </label>
          <Select
            id="driver-trip-select"
            value={selectedDeliveryId}
            onChange={(e) => setSelectedDeliveryId(e.target.value)}
            className="w-full rounded-xl border border-white/20 bg-naam-green-dark/80 px-3 py-2 text-xs font-semibold text-white focus:border-amber-300 focus:outline-none"
          >
            {driverDeliveries.map((d) => (
              <option key={d.id} value={d.id} className="text-slate-900">
                {d.id} • Stop {d.stopNumber} • {d.destinationName.replace('Village – ', '')} [
                {d.status}
                ]
              </option>
            ))}
          </Select>
        </div>
      </header>

      {/* Scrollable Mobile Body */}
      <div className="phone-scroll flex-1 space-y-3.5 overflow-y-auto p-3.5">
        <ArrivedStops deliveries={driverDeliveries} selectedId={selectedDeliveryId} onOpen={setSelectedDeliveryId}
          text={(d) => `Open it to see the OTP for ${d.coordinatorName}.`} />
        {!activeDelivery ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
            No deliveries assigned to this driver yet.
          </div>
        ) : (
          <>
            {/* ARRIVED / OTP HANDOVER DISPLAY: first on the page, so the driver sees the OTP without scrolling */}
            {(activeDelivery.status === DELIVERY_STATUSES.ARRIVED ||
              activeDelivery.status === DELIVERY_STATUSES.RECEIVED ||
              activeDelivery.status === DELIVERY_STATUSES.FLAGGED ||
              activeDelivery.status === DELIVERY_STATUSES.COMPLETED) && (
              <section className="space-y-3 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2 text-naam-green">
                  <ShieldCheck className="h-5 w-5" />
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900">
                      {handedOver ? 'Kits Handed Over' : 'Arrived. OTP is Ready'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {handedOver ? 'The coordinator has received the kits' : 'Tell this OTP to the coordinator'}
                    </p>
                  </div>
                </div>

                {!handedOver && (
                  <div className="rounded-xl border-2 border-dashed border-purple-300 bg-purple-50/70 p-4 text-center">
                    <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-700">
                      <KeyRound className="h-3.5 w-3.5" />
                      4-Digit Handover OTP
                    </p>
                    <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.35em] text-purple-900">
                      {activeDelivery.handoverOtp || '----'}
                    </p>
                    <p className="mt-1.5 text-[11px] text-purple-700">
                      Only <strong>{activeDelivery.coordinatorName}</strong> can enter this OTP, in their own login.
                    </p>
                  </div>
                )}
                {!handedOver && (
                  <button type="button" onClick={handleMarkDelivered} disabled={saving} className="btn-secondary w-full py-2 text-xs">
                    <KeyRound className="h-3.5 w-3.5 text-purple-600" />
                    <span>Create New OTP</span>
                  </button>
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

            {/* Consignment Summary Card */}
            <section className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {activeDelivery.id} • Stop {activeDelivery.stopNumber} of {activeDelivery.tripLotCount}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-naam-green">
                    Unload here: {activeDelivery.kitSummary}
                  </p>
                </div>
                <StatusBadge status={activeDelivery.status} compact />
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 text-xs">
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

            {!handedOver && <LiveVehicle delivery={activeDelivery} />}

            {/* Live GPS */}
            {activeDelivery.onTheWay && (
              <section className={`rounded-xl border p-3 text-xs shadow-sm ${gpsError ? 'border-red-200 bg-red-50' : testDrive ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50/70'}`}>
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 font-extrabold text-slate-900">
                    <Radio className={`h-4 w-4 ${gpsError ? 'text-slate-400' : 'text-naam-green'}`} />
                    {testDrive ? 'Test Drive' : 'Live GPS On'}
                  </p>
                  {testDrive && (
                    <button type="button" onClick={() => setTestDrive(null)} className="btn-secondary px-2.5 py-1 text-[11px]">Use Live GPS</button>
                  )}
                </div>
                <p className={`mt-1 text-[11px] ${gpsError ? 'font-semibold text-red-700' : 'text-slate-600'}`}>
                  {gpsError || `Last sent: ${timeAgo(activeDelivery.locationAt)}. ${testDrive ? 'Not real GPS: the truck drives along the road by itself.' : IN_ANDROID_APP ? 'You can turn off the screen. Tracking stops after the last village.' : 'Keep this page open and the screen on while driving.'}`}
                </p>
                {DEMO_MODE && activeDelivery.status === DELIVERY_STATUSES.IN_TRANSIT && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {[[1, 'Test Drive (40 km/h)'], [10, 'Test Drive (10x faster)']].map(([speed, label]) => {
                      const isOn = testDrive?.deliveryId === activeDelivery.id && testDrive.speed === speed;
                      return (
                        <button key={speed} type="button" disabled={isOn} onClick={() => setTestDrive({ deliveryId: activeDelivery.id, speed })}
                          className={`px-2 py-1.5 text-[11px] ${isOn ? 'btn-amber' : 'btn-secondary'}`}>
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* All stops of this trip. Tap one to open it. */}
            {activeDelivery.tripLotCount > 1 && (
              <section className="rounded-xl border border-naam-border bg-white p-3.5 shadow-sm">
                <h3 className="text-xs font-extrabold text-slate-900">Stops of This Trip</h3>
                <div className="mt-2 space-y-1.5">
                  {driverDeliveries.filter((d) => d.tripId === activeDelivery.tripId).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setSelectedDeliveryId(d.id)}
                      className={`flex w-full flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border p-2 text-left text-xs sm:flex-nowrap ${
                        d.id === activeDelivery.id ? 'border-naam-green bg-emerald-50' : 'border-slate-200 bg-slate-50/70 hover:border-naam-green'
                      }`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-naam-green text-[11px] font-bold text-white">{d.stopNumber}</span>
                      <span className="min-w-0 flex-1 basis-[calc(100%-2.5rem)] sm:basis-0">
                        <span className="block font-bold text-slate-900">{d.destinationName}</span>
                        <span className="block text-[11px] text-slate-500">{d.coordinatorName}</span>
                        <span className="block text-[11px] font-semibold text-naam-green">{d.kitSummary}</span>
                      </span>
                      <span className="ml-[34px] sm:ml-0"><StatusBadge status={d.status} compact /></span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* STEP 1: START DELIVERY (STAGE 1 DISPATCH VERIFICATION — LIVE CAMERA ONLY) */}
            {activeDelivery.status === DELIVERY_STATUSES.ASSIGNED && (
              <form
                onSubmit={handleStage1Submit}
                className="space-y-3 rounded-xl border border-cyan-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-naam-green text-xs font-bold text-white">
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

                <div className="rounded-lg border border-cyan-200 bg-cyan-50/50 p-2.5 text-xs">
                  <p className="font-bold text-slate-900">Loading List ({activeDelivery.tripTotalQty} kits)</p>
                  {activeDelivery.tripKits.map((k) => (
                    <p key={k.kitId} className="mt-1 flex items-start justify-between gap-2 text-slate-700">
                      <span>{k.title} <span className="font-mono text-[10px] text-slate-500">({k.batchCode})</span></span>
                      <strong className="text-slate-900">{k.quantity}</strong>
                    </p>
                  ))}
                </div>

                <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      required
                      checked={batchVerified}
                      onChange={(e) => setBatchVerified(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                    />
                    <span className="text-slate-700">
                      Batch codes match the loading list
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      required
                      checked={loadCountVerified}
                      onChange={(e) => setLoadCountVerified(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                    />
                    <span className="text-slate-700">
                      Physical load count matched ({activeDelivery.tripTotalQty}{' '}
                      kits)
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      required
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
                  label="Photo of Loaded Kits"
                  title="NAAM - Godown loading"
                  value={photo}
                  onCapture={setPhoto}
                  demoCoords={activeDelivery.sourceCoords}
                />

                {activeDelivery.tripLotCount > 1 && (
                  <p className="rounded-lg bg-blue-50 p-2 text-[11px] text-blue-800">
                    This trip has {activeDelivery.tripLotCount} stops ({activeDelivery.tripTotalQty} kits). All of them start together.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!photo || saving}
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
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-naam-amber text-xs font-bold text-white">
                      2
                    </span>
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-900">
                        Step 2 – Reach the Village
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        The OTP comes by itself when you arrive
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

                {/* What to do now */}
                <div
                  className={`rounded-xl border p-3 text-xs ${
                    geoStatus.within
                      ? 'border-emerald-300 bg-emerald-50/70'
                      : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    {geoStatus.within
                      ? 'You are inside the village area. You can now mark the kits as delivered and get the OTP.'
                      : `Come within ${activeDelivery.geofenceMeters} m of the village to continue.`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!geoStatus.within || saving}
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
                      : 'Mark Delivered (Locked)'}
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

          </>
        )}
      </div>
    </div>
  );
}