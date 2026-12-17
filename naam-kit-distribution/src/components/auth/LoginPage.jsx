import React, { useState } from 'react';
import {
  ShieldCheck,
  Truck,
  ClipboardCheck,
  UserCheck,
  Lock,
  Mail,
  Eye,
  EyeOff,
  MapPin,
  ArrowRight,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import NaamLogo from '../common/NaamLogo';

const DEMO_ROLES = [
  {
    role: 'Admin',
    title: 'Admin Panel',
    person: 'Ananya Joshi',
    email: 'admin@naamfoundation.org',
    description: 'Dashboard, Fleet, Inventory, Dispatch, Live Map & Audit Lock',
    icon: ShieldCheck,
    accentClass:
      'border-emerald-200 bg-emerald-50/70 hover:border-naam-green hover:bg-emerald-50 text-naam-green',
    iconBg: 'bg-naam-green text-white',
  },
  {
    role: 'Driver',
    title: 'Driver Mobile App',
    person: 'Ramesh Shinde',
    email: 'driver@naamfoundation.org',
    description: 'Stage 1 Seal & Loading Proof, Stage 2 100m Geofence & OTP',
    icon: Truck,
    accentClass:
      'border-amber-200 bg-amber-50/70 hover:border-naam-amber hover:bg-amber-50 text-amber-900',
    iconBg: 'bg-naam-amber text-white',
  },
  {
    role: 'Field Executive',
    title: 'NM Village Coordinator',
    person: 'Suresh Deshpande',
    email: 'coordinator@naamfoundation.org',
    description: 'Stage 3 OTP & Qty Handover, Stage 4 Villager Distribution',
    icon: ClipboardCheck,
    accentClass:
      'border-purple-200 bg-purple-50/70 hover:border-purple-600 hover:bg-purple-50 text-purple-900',
    iconBg: 'bg-purple-600 text-white',
  },
  {
    role: 'Beneficiary',
    title: 'Beneficiary Portal',
    person: 'Tukaram Gaikwad',
    email: 'beneficiary@naamfoundation.org',
    description: 'View Serialized Kit IDs, Village Handover & Verification Proofs',
    icon: UserCheck,
    accentClass:
      'border-blue-200 bg-blue-50/70 hover:border-blue-600 hover:bg-blue-50 text-blue-900',
    iconBg: 'bg-blue-600 text-white',
  },
];

const WORKFLOW_HIGHLIGHTS = [
  '4-Node Field Chain: Godown → Transport → NM Village Coordinator → Villagers',
  '5-Stage Mandatory Verification Gates with 100m GPS Geofence Lock',
  'Tamper-Evident Seal Tracking, 4-Digit Handover OTP & Duplicate-Claim Blocking',
  'Live OpenStreetMap Telemetry & Printable Verified Distribution Certificates',
];

export default function LoginPage() {
  const { loginWithCredentials, loginAsRole } = useApp();

  const [email, setEmail] = useState('admin@naamfoundation.org');
  const [password, setPassword] = useState('naam@2026');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();
    loginWithCredentials(email, password);
  };

  return (
    <div className="min-h-screen w-full bg-naam-canvas lg:grid lg:grid-cols-12">
      {/* Left Brand & Mission Panel */}
      <section className="relative flex flex-col justify-between overflow-hidden bg-naam-green px-6 py-10 text-white sm:px-10 lg:col-span-5 lg:px-12 lg:py-12 xl:col-span-5">
        {/* Subtle Decorative Geometric Backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/5 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-naam-amber/15 blur-3xl"
        />

        {/* Brand Logo Header */}
        <div className="relative z-10">
          <NaamLogo size="lg" variant="dark" showTagline />

          <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-amber-200">
            <MapPin className="h-3.5 w-3.5" />
            <span>Maharashtra Rural Relief Operations</span>
          </div>

          <h1 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl xl:text-4xl">
            Kit Distribution Management &amp; Verification System
          </h1>

          <p className="mt-4 max-w-lg text-sm leading-relaxed text-emerald-100/90 sm:text-base">
            End-to-end accountability from central godowns to every rural
            household across Maharashtra—powered by live GPS geofencing,
            dual-party OTP handovers, and immutable audit locks.
          </p>

          {/* Key Capabilities */}
          <div className="mt-8 space-y-3">
            {WORKFLOW_HIGHLIGHTS.map((point) => (
              <div key={point} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-300" />
                <p className="text-xs leading-relaxed text-emerald-50/90 sm:text-sm">
                  {point}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Mission & Coverage Strip */}
        <div className="relative z-10 mt-10 border-t border-white/15 pt-6">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl border border-white/10 bg-naam-green-dark/60 px-3 py-2.5">
              <p className="text-lg font-extrabold text-white">3</p>
              <p className="text-[11px] font-medium text-emerald-200/80">
                Central Godowns
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-naam-green-dark/60 px-3 py-2.5">
              <p className="text-lg font-extrabold text-amber-300">5 Gates</p>
              <p className="text-[11px] font-medium text-emerald-200/80">
                Audit Verification
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-naam-green-dark/60 px-3 py-2.5">
              <p className="text-lg font-extrabold text-white">100m</p>
              <p className="text-[11px] font-medium text-emerald-200/80">
                GPS Geofence Lock
              </p>
            </div>
          </div>

          <p className="mt-4 text-center text-[11px] text-emerald-200/70">
            NAAM Foundation • Transparent Last-Mile Relief Logistics
          </p>
        </div>
      </section>

      {/* Right Authentication & 1-Click Demo Role Panel */}
      <section className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:col-span-7 lg:px-14 xl:px-20">
        <div className="mx-auto w-full max-w-xl">
          {/* Sign In Card */}
          <div className="card-surface p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
                  Sign in to Operations Portal
                </h2>
                <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                  Use your registered NAAM Foundation credentials or launch an
                  instant demo role below.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-naam-green-soft px-2.5 py-1 text-[11px] font-semibold text-naam-green">
                <Lock className="h-3 w-3" />
                RBAC Protected
              </span>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Official Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@naamfoundation.org"
                    className="input-field pl-9"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    Password
                  </label>
                  <span className="text-[11px] font-medium text-slate-400">
                    Demo password: any non-empty value
                  </span>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="input-field pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn-primary mt-2 w-full py-2.5 text-sm"
              >
                <span>Sign In to Dashboard</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {/* 1-Click Demo Login Section */}
          <div className="mt-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-naam-amber" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  1-Click Demo Login (All 4 Roles)
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-400">
                Live synced across views
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {DEMO_ROLES.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => loginAsRole(item.role)}
                    className={`group flex flex-col rounded-xl border p-3.5 text-left transition-all shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-naam-green/30 ${item.accentClass}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-sm ${item.iconBg}`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold leading-tight text-slate-900">
                            {item.title}
                          </p>
                          <p className="text-[11px] font-medium text-slate-600">
                            {item.person}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </div>
                    <p className="mt-2 text-[11px] leading-snug text-slate-600">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}