import React, { useMemo } from 'react';
import {
  Package,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Users,
  MapPin,
  Send,
  Eye,
  Printer,
  Warehouse,
  ShieldCheck,
  ArrowRight,
  Activity,
  Camera,
  Clock,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, deliveryText, useList } from '../common/ListTools';
import { DELIVERY_STATUSES, formatDateTime } from '../../utils/geoAndFormat';
import { StatusBadge, VerificationProgressBar } from '../common/StatusBadge';
import { IconButton } from '../common/RowActions';
import UpcomingDeliveries from './UpcomingDeliveries';

const STATUS_COLORS = {
  [DELIVERY_STATUSES.CREATED]: '#64748B',
  [DELIVERY_STATUSES.ASSIGNED]: '#0891B2',
  [DELIVERY_STATUSES.IN_TRANSIT]: '#D97706',
  [DELIVERY_STATUSES.ARRIVED]: '#4F46E5',
  [DELIVERY_STATUSES.RECEIVED]: '#7C3AED',
  [DELIVERY_STATUSES.COMPLETED]: '#0E552B',
  [DELIVERY_STATUSES.FLAGGED]: '#DC2626',
};

const SHORT_STATUS_LABELS = {
  [DELIVERY_STATUSES.CREATED]: 'Created',
  [DELIVERY_STATUSES.ASSIGNED]: 'Assigned',
  [DELIVERY_STATUSES.IN_TRANSIT]: 'In Transit',
  [DELIVERY_STATUSES.ARRIVED]: 'Arrived',
  [DELIVERY_STATUSES.RECEIVED]: 'Received (Coord.)',
  [DELIVERY_STATUSES.COMPLETED]: 'Completed',
  [DELIVERY_STATUSES.FLAGGED]: 'Flagged',
};

const MAX_CHART_VILLAGES = 8;

export default function DashboardView() {
  const app = useApp() || {};
  const {
    metrics,
    dashboardMetrics,
    godowns = [],
    villages = [],
    kits = [],
    trucks = [],
    drivers = [],
    deliveries = [],
    beneficiaryDistributions = [],
    getKitStockStats,
    currentUser,
    setActiveView,
    openLiveMapForDelivery,
    setAuditDeliveryId,
    setCertificateDeliveryId,
  } = app;

  const computeStockForKit = useMemo(() => {
    return (kit) => {
      if (!kit) {
        return { total: 0, available: 0, assigned: 0, verified: 0, flagged: 0 };
      }

      if (typeof getKitStockStats === 'function') {
        const res = getKitStockStats(kit.id);
        if (res && typeof res.total === 'number') return res;
      }

      const total = Number(kit.totalQuantity) || 0;
      let assigned = 0;
      let verified = 0;
      let flagged = 0;

      deliveries.forEach((dlv) => {
        const line = dlv?.kits.find((k) => k.kitId === kit.id);
        if (!line) return;
        const disp = line.quantity;
        if (dlv.status === DELIVERY_STATUSES.COMPLETED) {
          verified += line.received ?? disp;
        } else if (dlv.status === DELIVERY_STATUSES.FLAGGED) {
          flagged += disp;
        } else {
          assigned += disp;
        }
      });

      return {
        total,
        available: Math.max(0, total - assigned - verified - flagged),
        assigned,
        verified,
        flagged,
      };
    };
  }, [getKitStockStats, deliveries]);

  const safeStats = useMemo(() => {
    const src = metrics || dashboardMetrics || {};

    const totalKitsInventoryFallback = kits.reduce(
      (sum, k) => sum + (Number(k?.totalQuantity) || 0),
      0
    );

    const stockRollup = kits.reduce(
      (acc, k) => {
        const st = computeStockForKit(k);
        acc.available += st.available;
        acc.assigned += st.assigned;
        acc.verified += st.verified;
        acc.flagged += st.flagged;
        return acc;
      },
      { available: 0, assigned: 0, verified: 0, flagged: 0 }
    );

    const activeTransitFallback = deliveries.filter(
      (d) => d?.status === DELIVERY_STATUSES.IN_TRANSIT
    ).length;
    const assignedFallback = deliveries.filter(
      (d) => d?.status === DELIVERY_STATUSES.ASSIGNED
    ).length;
    const completedFallback = deliveries.filter(
      (d) => d?.status === DELIVERY_STATUSES.COMPLETED
    ).length;
    const flaggedFallback = deliveries.filter(
      (d) => d?.status === DELIVERY_STATUSES.FLAGGED
    ).length;
    const pendingAuditFallback = deliveries.filter(
      (d) =>
        d?.verification?.stage4Beneficiary?.verified &&
        !d?.verification?.stage5AdminAudit?.locked
    ).length;

    const totalDispatchedFallback = deliveries.reduce(
      (sum, d) => sum + (Number(d?.dispatchedQty) || 0),
      0
    );
    const totalVerifiedFallback = deliveries.reduce((sum, d) => {
      if (
        d?.status === DELIVERY_STATUSES.COMPLETED ||
        d?.verification?.stage3Handover?.verified
      ) {
        return sum + (Number(d.receivedQty ?? d.dispatchedQty) || 0);
      }
      return sum;
    }, 0);

    const availableTrucksFallback = trucks.filter(
      (t) => t?.status === 'Available'
    ).length;
    const inTransitTrucksFallback = trucks.filter(
      (t) => t?.status === 'In Transit'
    ).length;
    const availableDriversFallback = drivers.filter(
      (d) => d?.status === 'Available'
    ).length;

    const villagesServedFallback = new Set(
      deliveries
        .filter(
          (d) =>
            d?.status === DELIVERY_STATUSES.COMPLETED ||
            d?.status === DELIVERY_STATUSES.RECEIVED
        )
        .map((d) => d.villageId)
        .filter(Boolean)
    ).size;

    const totalKitsInventory =
      src.totalKitsInventory ?? src.totalKits ?? totalKitsInventoryFallback;
    const completedCount = src.completedCount ?? completedFallback;
    const verificationRate =
      src.verificationRate ??
      (deliveries.length > 0
        ? Math.round((completedCount / deliveries.length) * 100)
        : 0);

    return {
      totalKitsInventory,
      availableKits: src.availableKits ?? stockRollup.available,
      assignedKits: src.assignedKits ?? stockRollup.assigned,
      totalDispatchedKits:
        src.totalDispatchedKits ?? src.dispatchedKits ?? totalDispatchedFallback,
      receivedKits: src.receivedKits ?? totalVerifiedFallback,
      lockedKits: src.lockedKits ?? stockRollup.verified,
      activeTransitCount:
        src.activeTransitCount ?? src.inTransitCount ?? activeTransitFallback,
      assignedCount: src.assignedCount ?? assignedFallback,
      completedCount,
      flaggedCount: src.flaggedCount ?? flaggedFallback,
      pendingAuditCount: src.pendingAuditCount ?? pendingAuditFallback,
      totalBeneficiaries:
        src.totalBeneficiaries ?? beneficiaryDistributions.length,
      availableTrucksCount:
        src.availableTrucksCount ?? availableTrucksFallback,
      inTransitTrucksCount:
        src.inTransitTrucksCount ?? inTransitTrucksFallback,
      availableDriversCount:
        src.availableDriversCount ?? availableDriversFallback,
      villagesServed: src.villagesServed ?? villagesServedFallback,
      verificationRate,
    };
  }, [
    metrics,
    dashboardMetrics,
    kits,
    deliveries,
    trucks,
    drivers,
    beneficiaryDistributions,
    computeStockForKit,
  ]);

  const selfieVerifiedCount = useMemo(
    () =>
      beneficiaryDistributions.filter((b) => Boolean(b?.selfiePhotoUrl)).length,
    [beneficiaryDistributions]
  );

  // BarChart Data: dispatched and received kits of every village that has a delivery
  const villageChartData = useMemo(() => {
    const byVillage = new Map();

    deliveries.forEach((d) => {
      if (!d) return;
      const key = d.villageId || d.destinationName;
      if (!key) return;
      if (!byVillage.has(key)) {
        const shortName = String(d.destinationName || key)
          .replace('Village – ', '')
          .split(',')[0]
          .trim();
        byVillage.set(key, {
          village: shortName,
          Dispatched: 0,
          Received: 0,
        });
      }
      const row = byVillage.get(key);
      row.Dispatched += Number(d.dispatchedQty) || 0;
      if (
        d.status === DELIVERY_STATUSES.COMPLETED ||
        d.verification?.stage3Handover?.verified
      ) {
        row.Received += Number(d.receivedQty ?? d.dispatchedQty) || 0;
      }
    });

    // Villages with the most kits first
    return Array.from(byVillage.values()).sort((a, b) => b.Dispatched - a.Dispatched);
  }, [deliveries]);
  const chartRows = villageChartData.slice(0, MAX_CHART_VILLAGES);

  // PieChart Data: Delivery Status Breakdown
  const statusPieData = useMemo(() => {
    const orderedStatuses = [
      DELIVERY_STATUSES.CREATED,
      DELIVERY_STATUSES.ASSIGNED,
      DELIVERY_STATUSES.IN_TRANSIT,
      DELIVERY_STATUSES.ARRIVED,
      DELIVERY_STATUSES.RECEIVED,
      DELIVERY_STATUSES.COMPLETED,
      DELIVERY_STATUSES.FLAGGED,
    ];

    return orderedStatuses
      .map((st) => ({
        name: SHORT_STATUS_LABELS[st] || st,
        value: deliveries.filter((d) => d?.status === st).length,
        color: STATUS_COLORS[st] || '#64748B',
      }))
      .filter((item) => item.value > 0);
  }, [deliveries]);

  // Batch Inventory Utilization
  const batchUtilization = useMemo(() => {
    return kits.map((kit) => {
      const st = computeStockForKit(kit);
      const used = Math.max(0, st.total - st.available);
      const pct =
        st.total > 0 ? Math.min(100, Math.round((used / st.total) * 100)) : 0;
      return {
        ...kit,
        stock: st,
        used,
        pct,
      };
    });
  }, [kits, computeStockForKit]);

  const batchList = useList(batchUtilization, (kit) => `${kit.title} ${kit.batchCode}`, { size: 5 });
  // Newest first
  const recentList = useList(deliveries, deliveryText, { size: 6 });

  const navigate = (view) => {
    if (typeof setActiveView === 'function') setActiveView(view);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Executive Command Header */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-col justify-between gap-4 bg-gradient-to-r from-naam-green via-naam-green to-naam-green-dark p-5 text-white lg:flex-row lg:items-center lg:p-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>State Operations &amp; 5-Stage Verification Monitor</span>
            </div>
            <h2 className="text-lg font-extrabold tracking-tight sm:text-xl">
              Welcome back, {currentUser?.fullName || 'NAAM State Admin'}
            </h2>
            <p className="max-w-2xl text-xs text-emerald-100/90 sm:text-sm">
              Track relief kits from {godowns.length} central godowns across{' '}
              {villages.length} rural Maharashtra villages with GPS geofence
              locks and geotagged delivery photos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate('distribution')}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-naam-green shadow-sm transition-colors hover:bg-emerald-50"
            >
              <Send className="h-4 w-4" />
              <span>Assign Delivery</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('live-map')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
            >
              <MapPin className="h-4 w-4 text-amber-300" />
              <span>Live Map</span>
            </button>

          </div>
        </div>

        {/* Urgent Flagged Alert Strip */}
        {safeStats.flaggedCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-red-200 bg-red-50 px-5 py-3 text-xs text-red-900">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>
                <strong>{safeStats.flaggedCount}</strong> delivery lot
                {safeStats.flaggedCount > 1 ? 's have' : ' has'} an unresolved
                quantity mismatch requiring Admin reconciliation before villager
                distribution can continue.
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('distribution')}
              className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
            >
              <span>Review Flagged Lots</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      <UpcomingDeliveries />

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Total Stock
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-naam-green/10 text-naam-green">
              <Package className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {safeStats.totalKitsInventory.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Across {kits.length} active batch{kits.length === 1 ? '' : 'es'}
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Available
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <Warehouse className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-naam-green">
            {safeStats.availableKits.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Ready in {godowns.length} godown{godowns.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              In Transit
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-naam-amber">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-amber-700">
            {safeStats.activeTransitCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {safeStats.assignedCount} assigned • {safeStats.availableTrucksCount}{' '}
            free trucks
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Received Kits
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-naam-green">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {safeStats.receivedKits.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {safeStats.lockedKits.toLocaleString('en-IN')} verified &amp; locked
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Villagers Served
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {safeStats.totalBeneficiaries.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
            <Camera className="h-3 w-3 text-naam-green" />
            <span>{selfieVerifiedCount} geotagged photos</span>
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Flagged Lots
            </span>
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                safeStats.flaggedCount > 0
                  ? 'bg-red-100 text-red-600'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2.5 text-2xl font-extrabold ${
              safeStats.flaggedCount > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {safeStats.flaggedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {safeStats.pendingAuditCount} awaiting Stage 5 lock
          </p>
        </div>
      </section>

      {/* Charts & Inventory Utilization Row */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Village-wise Dispatched vs Verified Bar Chart */}
        <div className="card-surface flex flex-col p-5 xl:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Village-Wise Dispatched and Received Kits
              </h3>
              <p className="text-xs text-slate-500">
                {villageChartData.length > MAX_CHART_VILLAGES
                  ? `The ${MAX_CHART_VILLAGES} villages with the most kits, of ${villageChartData.length} villages with deliveries`
                  : `Every village with a delivery (${villageChartData.length})`}
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-naam-green-soft px-2.5 py-1 text-[11px] font-bold text-naam-green">
              <Activity className="h-3 w-3" />
              Live Sync
            </span>
          </div>

          <div className="h-[280px] w-full">
            {villageChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                The chart appears after the first trip is created.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartRows}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    dataKey="village"
                    interval={0}
                    angle={chartRows.length > 4 ? -30 : 0}
                    textAnchor={chartRows.length > 4 ? 'end' : 'middle'}
                    height={chartRows.length > 4 ? 56 : 30}
                    tickFormatter={(name) => (name.length > 13 ? `${name.slice(0, 12)}…` : name)}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="Dispatched"
                    fill="#D97706"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="Received"
                    fill="#0E552B"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Status Distribution Donut Chart */}
        <div className="card-surface flex flex-col p-5 xl:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Consignment Status Breakdown
              </h3>
              <p className="text-xs text-slate-500">
                Distribution across {deliveries.length} tracked order
                {deliveries.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="h-[230px] w-full">
            {statusPieData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                No delivery orders recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {statusPieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {statusPieData.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5"
              >
                <span className="flex min-w-0 items-center gap-1.5 truncate text-slate-700">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="font-bold text-slate-900">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Row: Recent Deliveries Ledger + Batch Utilization & Fleet Snapshot */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Assignments Ledger */}
        <div data-list className="card-surface scroll-mt-20 overflow-hidden xl:col-span-12 2xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-naam-border bg-slate-50/70 px-5 py-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Recent Consignments &amp; Verification Status
              </h3>
              <p className="text-xs text-slate-500">
                Newest first, across godown, fleet &amp; village coordinators
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SearchBox list={recentList} placeholder="Search order, village, driver..." label="Search recent consignments" />
              <button
                type="button"
                onClick={() => navigate('distribution')}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <span>View Full Ledger</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="stack-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Order &amp; Kit</th>
                  <th className="px-4 py-3">Destination</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Verification</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-naam-border">
                {recentList.found.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-10 text-center text-xs text-slate-500"
                    >
                      {deliveries.length ? 'Nothing matches your search.' : 'No deliveries created yet. Click “Assign Delivery” above to dispatch a kit lot.'}
                    </td>
                  </tr>
                ) : (
                  recentList.shown.map((dlv) => {
                    const isCompleted =
                      dlv.status === DELIVERY_STATUSES.COMPLETED;
                    const isFlagged = dlv.status === DELIVERY_STATUSES.FLAGGED;

                    return (
                      <tr
                        key={dlv.id}
                        className={`transition-colors hover:bg-slate-50/80 ${
                          isFlagged ? 'bg-red-50/35' : ''
                        }`}
                      >
                        <td data-label="Order" className="px-5 py-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-900">
                              {dlv.id}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-slate-700">
                            {dlv.kitSummary}
                          </p>
                          <p className="flex items-center gap-1 text-[10px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {dlv.createdAt ? formatDateTime(dlv.createdAt) : '—'}
                          </p>
                        </td>

                        <td data-label="Village" className="px-4 py-3">
                          <p className="text-xs font-bold text-naam-green">
                            {dlv.destinationName}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {dlv.coordinatorName}
                          </p>
                        </td>

                        <td data-label="Status" className="px-4 py-3">
                          <StatusBadge status={dlv.status} compact />
                        </td>

                        <td data-label="Progress" className="px-4 py-3">
                          <VerificationProgressBar delivery={dlv} />
                        </td>

                        <td className="px-5 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <IconButton icon={MapPin} label="Track on Live Map" onClick={() => openLiveMapForDelivery(dlv.id)} />
                            <IconButton icon={isFlagged ? AlertTriangle : Eye} tone={isFlagged ? 'alert' : 'plain'} label={isFlagged ? 'Resolve Mismatch' : 'View Audit'} onClick={() => setAuditDeliveryId(dlv.id)} />
                            {isCompleted && <IconButton icon={Printer} tone="green" label="Certificate" onClick={() => setCertificateDeliveryId(dlv.id)} />}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pager list={recentList} />
        </div>

        {/* Batch Utilization & Fleet Snapshot */}
        <div className="grid grid-cols-1 content-start gap-6 lg:grid-cols-2 xl:col-span-12 2xl:col-span-4 2xl:grid-cols-1">
          <div className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Kit Batch Stock Utilization
              </h3>
              <button
                type="button"
                onClick={() => navigate('inventory')}
                className="text-xs font-bold text-naam-green hover:underline"
              >
                Manage
              </button>
            </div>

            {batchUtilization.length > 0 && <SearchBox list={batchList} placeholder="Search kit or batch..." label="Search kit batches" className="mb-3 w-full" />}
            {batchList.found.length === 0 ? (
              <p className="text-xs text-slate-400">
                {batchUtilization.length ? 'Nothing matches your search.' : 'No kit batches registered.'}
              </p>
            ) : (
              <div className="space-y-3.5">
                {batchList.shown.map((item) => (
                  <div key={item.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-slate-800">
                        {item.title}{' '}
                        <span className="font-mono text-[10px] text-slate-400">
                          ({item.batchCode})
                        </span>
                      </span>
                      <span className="shrink-0 font-bold text-naam-green">
                        {item.stock.available} left
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${item.pct}%` }}
                        className="h-full rounded-full bg-naam-green transition-all"
                      />
                    </div>
                    <p className="text-[10px] text-slate-500">
                      {item.used} allocated/verified of {item.stock.total} total
                      ({item.pct}%)
                    </p>
                  </div>
                ))}
              </div>
            )}
            <Pager list={batchList} compact />
          </div>

          <div className="card-surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Fleet &amp; Field Readiness
              </h3>
              <button
                type="button"
                onClick={() => navigate('fleet')}
                className="text-xs font-bold text-naam-green hover:underline"
              >
                View Vehicles
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-naam-border bg-slate-50 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Available Trucks
                </p>
                <p className="mt-1 text-lg font-extrabold text-naam-green">
                  {safeStats.availableTrucksCount}
                </p>
                <p className="text-[10px] text-slate-500">
                  of {trucks.length} total vehicles
                </p>
              </div>
              <div className="rounded-xl border border-naam-border bg-slate-50 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Free Drivers
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {safeStats.availableDriversCount}
                </p>
                <p className="text-[10px] text-slate-500">
                  of {drivers.length} verified drivers
                </p>
              </div>
              <div className="rounded-xl border border-naam-border bg-slate-50 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Godowns
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {godowns.length}
                </p>
                <p className="text-[10px] text-slate-500">
                  Active dispatch hubs
                </p>
              </div>
              <div className="rounded-xl border border-naam-border bg-slate-50 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Geotagged Photos
                </p>
                <p className="mt-1 text-lg font-extrabold text-purple-700">
                  {beneficiaryDistributions.length > 0
                    ? `${Math.round(
                        (selfieVerifiedCount / beneficiaryDistributions.length) *
                          100
                      )}%`
                    : '—'}
                </p>
                <p className="text-[10px] text-slate-500">
                  {selfieVerifiedCount} of {beneficiaryDistributions.length} logs
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}