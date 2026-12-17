import React, { useState } from 'react';
import {
  Smartphone,
  Columns2,
  Truck,
  ClipboardCheck,
  RefreshCw,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import DriverMobileView from './DriverMobileView';
import FieldExecutiveMobileView from './FieldExecutiveMobileView';

export default function MobileSimulatorView() {
  const { currentUser, deliveries, resetDemoData, setActiveView } = useApp();

  // When logged in directly as Driver or Field Executive, default to focused single-device view
  const isDedicatedFieldRole =
    currentUser?.role === 'Driver' || currentUser?.role === 'Field Executive';

  const [deviceMode, setDeviceMode] = useState(() =>
    isDedicatedFieldRole ? 'single' : 'split'
  );
  const [singleRole, setSingleRole] = useState(() =>
    currentUser?.role === 'Field Executive' ? 'coordinator' : 'driver'
  );

  // Keep singleRole aligned if user switches roles via the top navbar
  const effectiveSingleRole =
    currentUser?.role === 'Driver'
      ? 'driver'
      : currentUser?.role === 'Field Executive'
      ? 'coordinator'
      : singleRole;

  const activeTripCount = deliveries.filter(
    (d) => d.status === 'In Transit' || d.status === 'Assigned'
  ).length;
  const pendingReceiptCount = deliveries.filter(
    (d) =>
      d.status === 'Received by NM Village Coordinator' &&
      !d.verification?.stage3Handover?.verified
  ).length;

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Simulator Control Header */}
      <section className="card-surface flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-naam-green text-white shadow-sm">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Interactive Mobile Field Workflow Simulator
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-naam-green-soft px-2.5 py-0.5 text-[11px] font-bold text-naam-green">
                <ShieldCheck className="h-3 w-3" />
                Live Synced with Admin &amp; GPS Map
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Test Driver dispatch, 100m village geofence lock, 4-Digit Handover OTP, NM Village Coordinator receipt verification, and Villager distribution in real time.
            </p>
          </div>
        </div>

        {/* View Mode Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-naam-border bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setDeviceMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                deviceMode === 'split'
                  ? 'bg-naam-green text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Dual-Device Split</span>
              <span className="sm:hidden">Split</span>
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode('single')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                deviceMode === 'single'
                  ? 'bg-naam-green text-white shadow-sm'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>Single Phone</span>
            </button>
          </div>

          {deviceMode === 'single' && (
            <div className="inline-flex rounded-xl border border-naam-border bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setSingleRole('driver')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${
                  effectiveSingleRole === 'driver'
                    ? 'bg-naam-amber text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Truck className="h-3.5 w-3.5" />
                <span>Driver</span>
              </button>
              <button
                type="button"
                onClick={() => setSingleRole('coordinator')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-all ${
                  effectiveSingleRole === 'coordinator'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                <span>NM Coordinator</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setActiveView('live-map')}
            className="btn-secondary px-3 py-2 text-xs"
          >
            <MapPin className="h-3.5 w-3.5 text-naam-green" />
            <span>Live Map</span>
          </button>

          {currentUser?.role === 'Admin' && (
            <button
              type="button"
              onClick={resetDemoData}
              className="btn-secondary px-3 py-2 text-xs"
              title="Reset demo state"
            >
              <RefreshCw className="h-3.5 w-3.5 text-slate-600" />
              <span className="hidden md:inline">Reset Demo</span>
            </button>
          )}
        </div>
      </section>

      {/* Quick Demo Walkthrough Strip */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-cyan-200 bg-cyan-50/50 p-3.5 text-xs">
          <p className="font-extrabold text-cyan-950">
            1. Driver Dispatch &amp; Geofence ({activeTripCount} active)
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-cyan-800">
            Select <strong>DLV-2026-1002</strong> (Assigned) to verify seal &amp; loading photo, or <strong>DLV-2026-1001</strong> (In Transit) and click <strong>Simulate Arrival</strong> to unlock the 4-Digit Handover OTP.
          </p>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 text-xs">
          <p className="font-extrabold text-purple-950">
            2. NM Village Coordinator Receipt ({pendingReceiptCount} awaiting OTP)
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-purple-800">
            Select <strong>DLV-2026-1003</strong> (OTP <span className="font-mono font-bold">4829</span>), enter the OTP &amp; seal, complete the checklist, upload a POD photo, and tap <strong>Confirm Received</strong>.
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs">
          <p className="font-extrabold text-naam-green">
            3. Villager Distribution &amp; Anti-Duplicate
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-emerald-900">
            Switch to <strong>Villager Dist.</strong> on <strong>DLV-2026-1007</strong> or <strong>DLV-2026-1005</strong> and try issuing a kit to <strong>Tukaram Dagdu Gaikwad</strong> to see duplicate-claim blocking in action.
          </p>
        </div>
      </section>

      {/* Smartphone Frames Stage */}
      {deviceMode === 'split' ? (
        <section className="grid grid-cols-1 items-start justify-items-center gap-8 xl:grid-cols-2">
          <div className="w-full max-w-[400px] space-y-2">
            <div className="flex items-center justify-between px-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                <Truck className="h-4 w-4 text-naam-amber" />
                Driver Smartphone View
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Stages 1 &amp; 2
              </span>
            </div>
            <DriverMobileView compactFrame />
          </div>

          <div className="w-full max-w-[400px] space-y-2">
            <div className="flex items-center justify-between px-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                <ClipboardCheck className="h-4 w-4 text-purple-600" />
                NM Village Coordinator View
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Stages 3 &amp; 4
              </span>
            </div>
            <FieldExecutiveMobileView compactFrame />
          </div>
        </section>
      ) : (
        <section className="flex justify-center py-2">
          <div className="w-full max-w-[400px]">
            {effectiveSingleRole === 'driver' ? (
              <DriverMobileView compactFrame />
            ) : (
              <FieldExecutiveMobileView compactFrame />
            )}
          </div>
        </section>
      )}
    </div>
  );
}