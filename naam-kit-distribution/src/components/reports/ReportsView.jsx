import React, { useState, useMemo } from 'react';
import {
  FileBarChart2,
  Download,
  Printer,
  Search,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StatusBadge, VerificationProgressBar } from '../common/StatusBadge';
import {
  DELIVERY_STATUSES,
  ddmmyyyyToIsoDate,
  exportToCsv,
  formatDateDDMMYYYY,
  getVerificationSummary,
} from '../../utils/geoAndFormat';

const REPORT_STATUS_FILTERS = [
  'All',
  DELIVERY_STATUSES.CREATED,
  DELIVERY_STATUSES.ASSIGNED,
  DELIVERY_STATUSES.IN_TRANSIT,
  DELIVERY_STATUSES.RECEIVED,
  DELIVERY_STATUSES.COMPLETED,
  DELIVERY_STATUSES.FLAGGED,
];

export default function ReportsView() {
  const {
    deliveries,
    villages,
    trucks,
    setCertificateDeliveryId,
    setAuditDeliveryId,
  } = useApp();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [villageFilter, setVillageFilter] = useState('All');
  const [truckFilter, setTruckFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return deliveries.filter((dlv) => {
      if (villageFilter !== 'All' && dlv.villageId !== villageFilter) {
        return false;
      }

      if (truckFilter !== 'All' && dlv.truckId !== truckFilter) {
        return false;
      }

      if (statusFilter !== 'All' && dlv.status !== statusFilter) {
        return false;
      }

      if (fromDate || toDate) {
        const isoDispatch = ddmmyyyyToIsoDate(dlv.dispatchDate);
        if (fromDate && isoDispatch && isoDispatch < fromDate) {
          return false;
        }
        if (toDate && isoDispatch && isoDispatch > toDate) {
          return false;
        }
      }

      if (!q) return true;

      return (
        dlv.id.toLowerCase().includes(q) ||
        dlv.kitTitle.toLowerCase().includes(q) ||
        dlv.batchCode.toLowerCase().includes(q) ||
        dlv.sourceName.toLowerCase().includes(q) ||
        dlv.destinationName.toLowerCase().includes(q) ||
        dlv.truckReg.toLowerCase().includes(q) ||
        dlv.driverName.toLowerCase().includes(q) ||
        dlv.coordinatorName.toLowerCase().includes(q) ||
        dlv.sealNumber.toLowerCase().includes(q) ||
        (dlv.verification?.stage5AdminAudit?.certificateId || '')
          .toLowerCase()
          .includes(q)
      );
    });
  }, [
    deliveries,
    villageFilter,
    truckFilter,
    statusFilter,
    fromDate,
    toDate,
    searchQuery,
  ]);

  const reportSummary = useMemo(() => {
    const totalDispatched = filteredDeliveries.reduce(
      (sum, d) => sum + (Number(d.dispatchedQty) || 0),
      0
    );
    const totalReceived = filteredDeliveries.reduce(
      (sum, d) =>
        sum +
        (d.receivedQty !== null && d.receivedQty !== undefined
          ? Number(d.receivedQty)
          : 0),
      0
    );
    const completedCount = filteredDeliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.COMPLETED
    ).length;
    const flaggedCount = filteredDeliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.FLAGGED
    ).length;

    return {
      count: filteredDeliveries.length,
      totalDispatched,
      totalReceived,
      completedCount,
      flaggedCount,
    };
  }, [filteredDeliveries]);

  const handleResetFilters = () => {
    setFromDate('');
    setToDate('');
    setVillageFilter('All');
    setTruckFilter('All');
    setStatusFilter('All');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    const headers = [
      'Order ID',
      'Dispatch Date',
      'Source Godown',
      'Destination Village',
      'Kit Title',
      'Batch Code',
      'Dispatched Qty',
      'Received Qty',
      'Truck Reg No',
      'Driver Name',
      'NM Village Coordinator',
      'Seal Number',
      'Handover OTP',
      'Status',
      'Verified Stages',
      'Certificate ID',
    ];

    const rows = filteredDeliveries.map((dlv) => {
      const ver = getVerificationSummary(dlv);
      return [
        dlv.id,
        dlv.dispatchDate,
        dlv.sourceName,
        dlv.destinationName,
        dlv.kitTitle,
        dlv.batchCode,
        dlv.dispatchedQty,
        dlv.receivedQty !== null && dlv.receivedQty !== undefined
          ? dlv.receivedQty
          : 'Pending',
        dlv.truckReg,
        dlv.driverName,
        dlv.coordinatorName,
        dlv.sealNumber,
        dlv.handoverOtp || 'Pending',
        dlv.status,
        `${ver.completedCount}/${ver.totalStages}`,
        dlv.verification?.stage5AdminAudit?.certificateId || 'Pending Lock',
      ];
    });

    exportToCsv(
      `NAAM-Distribution-Report-${formatDateDDMMYYYY(new Date())}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Top Filter & Export Card */}
      <section className="card-surface p-5">
        <div className="flex flex-col justify-between gap-4 border-b border-naam-border pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-naam-green text-white shadow-sm">
              <FileBarChart2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Distribution Audit Reports &amp; Certificates
              </h2>
              <p className="text-xs text-slate-500">
                Filter consignments by date, village, truck, and verification status—export CSV or print audit certificates
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="btn-secondary px-3 py-2 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Filters</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-primary px-4 py-2 text-xs sm:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>Export to CSV</span>
            </button>
          </div>
        </div>

        {/* Multi-Facet Filter Grid */}
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="input-field py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="input-field py-2 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Destination Village
            </label>
            <select
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
              className="input-field py-2 text-xs"
            >
              <option value="All">All Villages</option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Truck Vehicle
            </label>
            <select
              value={truckFilter}
              onChange={(e) => setTruckFilter(e.target.value)}
              className="input-field py-2 text-xs"
            >
              <option value="All">All Trucks</option>
              {trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.regNumber} ({t.truckType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Verification Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field py-2 text-xs"
            >
              {REPORT_STATUS_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Keyword Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Order, seal, cert ID..."
                className="input-field py-2 pl-8 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Filtered Summary Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 text-xs sm:grid-cols-4">
          <div>
            <span className="text-[11px] text-slate-500">Matching Orders</span>
            <p className="mt-0.5 text-base font-extrabold text-slate-900">
              {reportSummary.count}
            </p>
          </div>
          <div>
            <span className="text-[11px] text-slate-500">Dispatched Kits</span>
            <p className="mt-0.5 text-base font-extrabold text-slate-900">
              {reportSummary.totalDispatched.toLocaleString('en-IN')}
            </p>
          </div>
          <div>
            <span className="text-[11px] text-slate-500">
              Verified Completed Lots
            </span>
            <p className="mt-0.5 text-base font-extrabold text-naam-green">
              {reportSummary.completedCount}
            </p>
          </div>
          <div>
            <span className="text-[11px] text-slate-500">Flagged Mismatches</span>
            <p className="mt-0.5 text-base font-extrabold text-red-600">
              {reportSummary.flaggedCount}
            </p>
          </div>
        </div>
      </section>

      {/* Report Data Table */}
      <section className="card-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Order &amp; Date</th>
                <th className="px-4 py-3">Route &amp; Kit</th>
                <th className="px-4 py-3">Truck, Seal &amp; OTP</th>
                <th className="px-4 py-3">Qty (Disp / Rec)</th>
                <th className="px-4 py-3">Status &amp; Gates</th>
                <th className="px-5 py-3 text-right">Certificate / Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-naam-border">
              {filteredDeliveries.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-sm text-slate-500"
                  >
                    No delivery records match your selected report filters.
                  </td>
                </tr>
              ) : (
                filteredDeliveries.map((dlv) => {
                  const isLocked = Boolean(
                    dlv.verification?.stage5AdminAudit?.locked
                  );
                  const certId = dlv.verification?.stage5AdminAudit?.certificateId;
                  const mismatch =
                    dlv.receivedQty !== null &&
                    dlv.receivedQty !== undefined &&
                    Number(dlv.receivedQty) !== Number(dlv.dispatchedQty);

                  return (
                    <tr
                      key={dlv.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-slate-900">{dlv.id}</p>
                        <p className="text-xs text-slate-500">
                          Date: {dlv.dispatchDate}
                        </p>
                        {certId && (
                          <p className="mt-0.5 font-mono text-[10px] font-bold text-naam-green">
                            {certId}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-bold text-naam-green">
                          {dlv.destinationName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          From: {dlv.sourceName}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-slate-800">
                          {dlv.kitTitle}{' '}
                          <span className="font-mono text-[11px] font-normal text-slate-500">
                            ({dlv.batchCode})
                          </span>
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-bold text-slate-900">
                          {dlv.truckReg}
                        </p>
                        <p className="font-mono text-[11px] text-slate-600">
                          {dlv.sealNumber}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] font-semibold text-purple-700">
                          OTP: {dlv.handoverOtp || 'Pending'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-bold text-slate-900">
                          {dlv.dispatchedQty} Disp.
                        </p>
                        <p
                          className={`text-xs font-bold ${
                            mismatch
                              ? 'text-red-600'
                              : dlv.receivedQty !== null
                              ? 'text-naam-green'
                              : 'text-slate-400'
                          }`}
                        >
                          {dlv.receivedQty !== null &&
                          dlv.receivedQty !== undefined
                            ? `${dlv.receivedQty} Rec.`
                            : 'Pending Rec.'}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={dlv.status} compact />
                        <div className="mt-1.5">
                          <VerificationProgressBar
                            delivery={dlv}
                            showLabel={false}
                          />
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCertificateDeliveryId(dlv.id)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                              isLocked
                                ? 'bg-naam-green text-white hover:bg-naam-green-dark shadow-sm'
                                : 'border border-naam-border bg-white text-slate-700 hover:bg-slate-50 hover:text-naam-green'
                            }`}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>
                              {isLocked ? 'Certificate' : 'Preview Cert'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setAuditDeliveryId(dlv.id)}
                            className="rounded-lg border border-naam-border bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          >
                            Audit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}