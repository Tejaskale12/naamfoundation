import React, { useState } from 'react';
import {
  Settings,
  RotateCcw,
  Database,
  Image as ImageIcon,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Users,
  Truck,
  Package,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import NaamLogo from '../common/NaamLogo';
import { GEOFENCE_RADIUS_METERS } from '../../utils/geoAndFormat';

export default function SettingsView() {
  const {
    resetDemoData,
    switchRole,
    currentUser,
    deliveries,
    trucks,
    drivers,
    kits,
    users,
    beneficiaryDistributions,
  } = useApp();

  const [confirmReset, setConfirmReset] = useState(false);

  const handleReset = () => {
    resetDemoData();
    setConfirmReset(false);
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      {/* Organization & Brand Asset Card */}
      <section className="card-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-naam-border pb-5 sm:flex-row sm:items-center">
          <NaamLogo size="lg" variant="light" showTagline />
          <div className="rounded-xl border border-emerald-200 bg-naam-green-soft px-3.5 py-2 text-xs">
            <p className="font-bold text-naam-green">
              NAAM Foundation • KDMS v1.0
            </p>
            <p className="text-[11px] text-slate-600">
              Maharashtra Rural Relief Operations
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <ImageIcon className="h-4 w-4 text-naam-green" />
              <span>Logo Asset Configuration</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-slate-600">
              Attempts to load{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-naam-green border border-slate-200">
                ./assets/naam-logo.png
              </code>{' '}
              first and automatically falls back to a crisp vector emblem if the
              file is missing or blocked.
            </p>
          </div>

          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-naam-amber" />
              <span>Geofence &amp; Verification Policy</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-slate-600">
              Destination arrival verification enforces a{' '}
              <strong className="text-slate-900">
                {GEOFENCE_RADIUS_METERS}m GPS geofence radius
              </strong>{' '}
              around target Maharashtra villages before unlocking Stage 2 OTP
              generation and Stage 3 dual-party receipt verification.
            </p>
          </div>
        </div>
      </section>

      {/* Local Storage & Live Dataset Snapshot */}
      <section className="card-surface p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <Database className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Browser Persistence &amp; Live State Counters
            </h2>
            <p className="text-xs text-slate-500">
              All state mutations persist automatically in{' '}
              <code className="font-mono text-[11px] text-slate-700">
                localStorage
              </code>{' '}
              across page reloads and role switches
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Deliveries
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {deliveries.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Trucks
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {trucks.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Drivers
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {drivers.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Kit Batches
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {kits.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Villager Issues
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {beneficiaryDistributions.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Users
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {users.length}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Role Switcher & One-Click Demo Reset */}
      <section className="card-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 sm:text-base">
              <Sparkles className="h-4 w-4 text-naam-amber" />
              <span>Demo Role &amp; Reset Controls</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Active session:{' '}
              <strong className="text-slate-800">{currentUser?.fullName}</strong>{' '}
              ({currentUser?.role})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {['Admin', 'Driver', 'Field Executive', 'Beneficiary'].map(
              (role) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => switchRole(role)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                    currentUser?.role === role
                      ? 'border-naam-green bg-naam-green text-white'
                      : 'border-naam-border bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {role === 'Field Executive' ? 'NM Coordinator' : role}
                </button>
              )
            )}
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-naam-amber" />
              <div className="text-xs">
                <p className="font-bold text-slate-900">
                  Reset All Demo Data to Initial Maharashtra Seed
                </p>
                <p className="mt-0.5 text-slate-600">
                  Restores initial godowns, villages, kit batches, trucks,
                  drivers, deliveries, and villager distributions.
                </p>
              </div>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="btn-amber shrink-0 px-4 py-2 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Demo Data</span>
              </button>
            ) : (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Confirm Reset</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}