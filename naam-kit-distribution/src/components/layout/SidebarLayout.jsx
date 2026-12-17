import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  Map as MapIcon,
  Send,
  Smartphone,
  Package,
  Truck,
  Users,
  UserCheck,
  FileBarChart2,
  Settings,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  AlertTriangle,
  ChevronDown,
  RotateCcw,
  Radio,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import NaamLogo from '../common/NaamLogo';
import { DELIVERY_STATUSES } from '../../utils/geoAndFormat';

const VIEW_META = {
  dashboard: {
    title: 'Operations Command Dashboard',
    subtitle: 'Statewide relief kit inventory, live dispatch progress & audit KPIs',
  },
  'live-map': {
    title: 'Live GPS Fleet & Geofence Tracker',
    subtitle: 'Monitor Maharashtra routes, 100m village geofence locks & truck telemetry',
  },
  distribution: {
    title: 'Distribution & 5-Stage Verification',
    subtitle: 'Allocate godown stock, issue tamper seals & audit handover gates',
  },
  'mobile-simulator': {
    title: 'Mobile Field Workflow Simulator',
    subtitle: 'Driver dispatch/arrival & NM Village Coordinator pickup / live selfie issuance',
  },
  inventory: {
    title: 'Kit Inventory & Batch Ledger',
    subtitle: 'Manage central godown stock, batch codes & kit manifests',
  },
  fleet: {
    title: 'Fleet Vehicles & Drivers',
    subtitle: 'Trucks, carrying capacity, DL verification & trip assignment status',
  },
  users: {
    title: 'User & Role Management',
    subtitle: 'Manage Admins, Drivers, NM Village Coordinators & Beneficiary accounts',
  },
  'beneficiary-portal': {
    title: 'Beneficiary / Villager Registry',
    subtitle: 'Masked Aadhaar deduplication, OTP logs, live selfie proofs & kit IDs',
  },
  reports: {
    title: 'Reports & Distribution Certificates',
    subtitle: 'Filter verified deliveries, export CSV logs & print audit certificates',
  },
  settings: {
    title: 'Settings & Demo Controls',
    subtitle: 'Branding config, geofence policies, role switcher & demo seed reset',
  },
};

const ROLE_OPTIONS = [
  { role: 'Admin', label: 'Admin', desc: 'Full web & audit access' },
  { role: 'Driver', label: 'Driver', desc: 'Dispatch & 100m GPS app' },
  {
    role: 'Field Executive',
    label: 'NM Coordinator',
    desc: 'Godown/driver pickup & villager selfie',
  },
  { role: 'Beneficiary', label: 'Beneficiary', desc: 'Issued kit portal' },
];

function formatRoleLabel(role) {
  if (role === 'Field Executive') return 'NM Coordinator';
  return role || 'Admin';
}

function getInitials(name) {
  const parts = String(name || 'NF')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'NF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const NAV_GROUPS = [
  {
    id: 'operations',
    label: 'Operations',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: LayoutDashboard,
        roles: ['Admin'],
        getBadge: () => null,
      },
      {
        id: 'live-map',
        label: 'Live GPS Map',
        icon: MapIcon,
        roles: ['Admin', 'Driver', 'Field Executive'],
        getBadge: (m) =>
          m.activeTransitCount > 0
            ? {
                value: m.activeTransitCount,
                tone: 'amber',
                title: `${m.activeTransitCount} active in-transit trucks`,
              }
            : null,
      },
      {
        id: 'distribution',
        label: 'Distribution & Audit',
        icon: Send,
        roles: ['Admin'],
        getBadge: (m) =>
          m.flaggedCount > 0
            ? {
                value: m.flaggedCount,
                tone: 'red',
                title: `${m.flaggedCount} flagged mismatch lot(s)`,
              }
            : m.pendingAuditCount > 0
            ? {
                value: m.pendingAuditCount,
                tone: 'emerald',
                title: `${m.pendingAuditCount} ready for Stage 5 lock`,
              }
            : null,
      },
      {
        id: 'mobile-simulator',
        label: 'Mobile App View',
        icon: Smartphone,
        roles: ['Admin', 'Driver', 'Field Executive'],
        getBadge: (m) =>
          m.pendingMobileCount > 0
            ? {
                value: m.pendingMobileCount,
                tone: 'purple',
                title: `${m.pendingMobileCount} active mobile task(s)`,
              }
            : null,
      },
    ],
  },
  {
    id: 'registry',
    label: 'Inventory & Registry',
    items: [
      {
        id: 'inventory',
        label: 'Kit Inventory',
        icon: Package,
        roles: ['Admin'],
        getBadge: () => null,
      },
      {
        id: 'fleet',
        label: 'Fleet & Drivers',
        icon: Truck,
        roles: ['Admin'],
        getBadge: (m) =>
          m.availableTrucksCount > 0
            ? {
                value: m.availableTrucksCount,
                tone: 'slate',
                title: `${m.availableTrucksCount} available truck(s)`,
              }
            : null,
      },
      {
        id: 'users',
        label: 'Users & Roles',
        icon: Users,
        roles: ['Admin'],
        getBadge: () => null,
      },
      {
        id: 'beneficiary-portal',
        label: 'Beneficiary Portal',
        icon: UserCheck,
        roles: ['Admin', 'Field Executive', 'Beneficiary'],
        getBadge: (m) =>
          m.totalBeneficiaries > 0
            ? {
                value: m.totalBeneficiaries,
                tone: 'emerald',
                title: `${m.totalBeneficiaries} verified villager handovers`,
              }
            : null,
      },
    ],
  },
  {
    id: 'system',
    label: 'Audit & System',
    items: [
      {
        id: 'reports',
        label: 'Reports & Certs',
        icon: FileBarChart2,
        roles: ['Admin'],
        getBadge: () => null,
      },
      {
        id: 'settings',
        label: 'Settings & Demo',
        icon: Settings,
        roles: ['Admin', 'Driver', 'Field Executive', 'Beneficiary'],
        getBadge: () => null,
      },
    ],
  },
];

const BADGE_CLASSES = {
  amber: 'bg-amber-400/20 text-amber-200 border border-amber-300/30',
  red: 'bg-red-500 text-white border border-red-400/40',
  emerald: 'bg-emerald-400/20 text-emerald-100 border border-emerald-300/30',
  purple: 'bg-purple-400/25 text-purple-100 border border-purple-300/30',
  slate: 'bg-white/15 text-emerald-100 border border-white/15',
};

export default function SidebarLayout({ children }) {
  const {
    metrics,
    dashboardMetrics,
    deliveries = [],
    beneficiaryDistributions = [],
    trucks = [],
    currentUser,
    activeView,
    setActiveView,
    switchRole,
    logout,
    resetDemoData,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const roleDropdownRef = useRef(null);

  // Close role switcher dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        roleDropdownRef.current &&
        !roleDropdownRef.current.contains(event.target)
      ) {
        setRoleDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Safe metrics wrapper prevents crashes if AppContext metrics is unavailable
  const safeMetrics = useMemo(() => {
    const source = metrics || dashboardMetrics || {};

    const fallbackActiveTransit = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.IN_TRANSIT
    ).length;
    const fallbackAssigned = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.ASSIGNED
    ).length;
    const fallbackFlagged = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.FLAGGED
    ).length;
    const fallbackPendingReceipt = deliveries.filter(
      (d) =>
        d.status === DELIVERY_STATUSES.RECEIVED &&
        !d.verification?.stage3Handover?.verified
    ).length;
    const fallbackPendingAudit = deliveries.filter(
      (d) =>
        d.verification?.stage4Beneficiary?.verified &&
        !d.verification?.stage5AdminAudit?.locked
    ).length;
    const fallbackAvailableTrucks = trucks.filter(
      (t) => t.status === 'Available'
    ).length;

    return {
      activeTransitCount:
        source.activeTransitCount ??
        source.inTransitCount ??
        fallbackActiveTransit,
      flaggedCount: source.flaggedCount ?? fallbackFlagged,
      pendingAuditCount: source.pendingAuditCount ?? fallbackPendingAudit,
      pendingMobileCount:
        source.pendingMobileCount ??
        fallbackAssigned + fallbackActiveTransit + fallbackPendingReceipt,
      availableTrucksCount:
        source.availableTrucksCount ?? fallbackAvailableTrucks,
      totalBeneficiaries:
        source.totalBeneficiaries ?? beneficiaryDistributions.length,
    };
  }, [metrics, dashboardMetrics, deliveries, beneficiaryDistributions, trucks]);

  const role = currentUser?.role || 'Admin';
  const currentMeta = VIEW_META[activeView] || VIEW_META.dashboard;
  const isLiveMap = activeView === 'live-map';

  const visibleNavGroups = useMemo(() => {
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => item.roles.includes(role)),
    })).filter((group) => group.items.length > 0);
  }, [role]);

  const handleNavigate = (viewId) => {
    if (typeof setActiveView === 'function') {
      setActiveView(viewId);
    }
    setMobileMenuOpen(false);
  };

  const handleRoleSwitch = (nextRole) => {
    if (typeof switchRole === 'function') {
      switchRole(nextRole);
    }
    setRoleDropdownOpen(false);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-naam-green text-white">
      {/* Sidebar Brand Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <button
          type="button"
          onClick={() =>
            handleNavigate(
              role === 'Admin'
                ? 'dashboard'
                : role === 'Beneficiary'
                ? 'beneficiary-portal'
                : 'mobile-simulator'
            )
          }
          className="text-left focus:outline-none"
        >
          <NaamLogo size="sm" variant="dark" showText />
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-emerald-100 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Live System Pill */}
      <div className="mx-3 mt-3 rounded-xl border border-white/10 bg-naam-green-dark/65 px-3 py-2 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-bold text-emerald-200">
            <Radio className="h-3.5 w-3.5 text-amber-300" />
            Live Field Sync
          </span>
          <span className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
            {safeMetrics.activeTransitCount} Active
          </span>
        </div>
        <p className="mt-1 text-[10px] text-emerald-100/75">
          {safeMetrics.flaggedCount > 0
            ? `${safeMetrics.flaggedCount} mismatch alert(s) awaiting review`
            : '100m geofence & live cam enforced'}
        </p>
      </div>

      {/* Grouped Navigation Links */}
      <nav
        className="mt-3 flex-1 space-y-5 overflow-y-auto px-3 pb-4"
        aria-label="Primary navigation"
      >
        {visibleNavGroups.map((group) => (
          <div key={group.id}>
            <p className="mb-1.5 px-2.5 text-[10px] font-bold uppercase tracking-wider text-emerald-200/65">
              {group.label}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const badge = item.getBadge ? item.getBadge(safeMetrics) : null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`group flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-white text-naam-green shadow-sm'
                        : 'text-emerald-50/90 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive
                            ? 'text-naam-green'
                            : 'text-emerald-200/80 group-hover:text-white'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>

                    {badge && (
                      <span
                        title={badge.title}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                          isActive
                            ? badge.tone === 'red'
                              ? 'bg-red-600 text-white'
                              : 'bg-naam-green text-white'
                            : BADGE_CLASSES[badge.tone] || BADGE_CLASSES.slate
                        }`}
                      >
                        {badge.value}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom User Card & Actions */}
      <div className="border-t border-white/10 bg-naam-green-dark/55 p-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-white/10 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-xs font-extrabold text-slate-950">
            {getInitials(currentUser?.fullName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">
              {currentUser?.fullName || 'NAAM User'}
            </p>
            <p className="truncate text-[10px] font-semibold text-amber-300">
              {formatRoleLabel(role)}
            </p>
          </div>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          {role === 'Admin' && typeof resetDemoData === 'function' && (
            <button
              type="button"
              onClick={resetDemoData}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-white/15 hover:text-white"
              title="Restore initial demo seed data"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Seed</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => typeof logout === 'function' && logout()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-2 text-[11px] font-semibold text-emerald-100 transition-colors hover:bg-red-500/80 hover:border-red-400 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-naam-canvas text-slate-900">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-[258px] shrink-0 border-r border-naam-green-dark shadow-lg lg:sticky lg:top-0 lg:block lg:h-screen print:hidden">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-[1200] flex lg:hidden print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            aria-label="Dismiss navigation backdrop"
          />
          <div className="relative z-10 h-full w-[272px] max-w-[85vw] shadow-2xl">
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navbar */}
        <header className="sticky top-0 z-[500] flex h-[65px] shrink-0 items-center justify-between gap-3 border-b border-naam-border bg-white/95 px-4 backdrop-blur-sm sm:px-6 print:hidden">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-naam-border bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
                {currentMeta.title}
              </h1>
              <p className="hidden truncate text-[11px] text-slate-500 sm:block">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Flagged Mismatch Alert Shortcut for Admin */}
            {role === 'Admin' && safeMetrics.flaggedCount > 0 && (
              <button
                type="button"
                onClick={() => handleNavigate('distribution')}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700 transition-colors hover:bg-red-100"
                title="Open Distribution & Audit to resolve flagged mismatch lots"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {safeMetrics.flaggedCount} Mismatch
                  {safeMetrics.flaggedCount > 1 ? 'es' : ''}
                </span>
                <span className="sm:hidden">{safeMetrics.flaggedCount}</span>
              </button>
            )}

            {/* Quick Live Map Toggle (when not on map and permitted) */}
            {role !== 'Beneficiary' && !isLiveMap && (
              <button
                type="button"
                onClick={() => handleNavigate('live-map')}
                className="hidden items-center gap-1.5 rounded-xl border border-naam-border bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:border-naam-green/40 hover:bg-emerald-50 hover:text-naam-green md:inline-flex"
              >
                <MapIcon className="h-3.5 w-3.5 text-naam-green" />
                <span>Live Map</span>
                {safeMetrics.activeTransitCount > 0 && (
                  <span className="rounded-full bg-naam-amber px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    {safeMetrics.activeTransitCount}
                  </span>
                )}
              </button>
            )}

            {/* Quick Role Switcher Dropdown */}
            <div className="relative" ref={roleDropdownRef}>
              <button
                type="button"
                onClick={() => setRoleDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-naam-green-soft px-2.5 py-1.5 text-xs font-bold text-naam-green transition-colors hover:bg-emerald-100/80 sm:px-3"
                aria-expanded={roleDropdownOpen}
                aria-haspopup="menu"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[110px] truncate sm:max-w-none">
                  {formatRoleLabel(role)}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    roleDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {roleDropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-naam-border bg-white p-1.5 shadow-elevated"
                >
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Switch Demo Role
                  </p>
                  {ROLE_OPTIONS.map((opt) => {
                    const active = role === opt.role;
                    return (
                      <button
                        key={opt.role}
                        type="button"
                        role="menuitem"
                        onClick={() => handleRoleSwitch(opt.role)}
                        className={`flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'bg-naam-green text-white'
                            : 'text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-xs font-bold">{opt.label}</span>
                        <span
                          className={`text-[10px] ${
                            active ? 'text-emerald-100' : 'text-slate-500'
                          }`}
                        >
                          {opt.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Module Workspace */}
        <main
          className={`flex-1 ${
            isLiveMap
              ? 'h-[calc(100vh-65px)] p-0'
              : 'p-4 sm:p-6 print:p-0'
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}