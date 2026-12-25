import React, { useState, useMemo } from 'react';
import {
  FileBarChart2,
  Download,
  Printer,
  Eye,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Filter,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, deliveryText, useList } from '../common/ListTools';
import Select from '../common/Select';
import { IconButton } from '../common/RowActions';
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
  DELIVERY_STATUSES.ASSIGNED,
  DELIVERY_STATUSES.IN_TRANSIT,
  DELIVERY_STATUSES.ARRIVED,
  DELIVERY_STATUSES.RECEIVED,
  DELIVERY_STATUSES.COMPLETED,
  DELIVERY_STATUSES.FLAGGED,
  DELIVERY_STATUSES.CANCELLED,
];

export default function ReportsView() {
  const {
    deliveries,
    cancelledDeliveries,
    villages,
    trucks,
    inactive,
    setCertificateDeliveryId,
    setAuditDeliveryId,
  } = useApp();

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [villageFilter, setVillageFilter] = useState('All');
  const [truckFilter, setTruckFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const matchingFilters = useMemo(() => {
    const isCancelled = statusFilter === DELIVERY_STATUSES.CANCELLED;
    return (isCancelled ? cancelledDeliveries : deliveries).filter((dlv) => {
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

      return true;
    });
  }, [
    deliveries,
    cancelledDeliveries,
    villageFilter,
    truckFilter,
    statusFilter,
    fromDate,
    toDate,
  ]);
  const list = useList(matchingFilters, deliveryText, { filterKey: [villageFilter, truckFilter, statusFilter, fromDate, toDate].join(' ') });
  const filteredDeliveries = list.found; // the totals and the CSV file use every page, not only the one on the screen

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
    list.setQuery('');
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
      'Given Qty',
      'Truck Reg No',
      'Driver Name',
      'NM Village Coordinator',
      'Seal Number',
      'Handover OTP',
      'Status',
      'Verified Stages',
      'Certificate ID',
    ];

    // One row for every kit type, so totals per kit are easy in Excel
    const rows = filteredDeliveries.flatMap((dlv) => {
      const ver = getVerificationSummary(dlv);
      return dlv.kits.map((k) => [
        dlv.id,
        dlv.dispatchDate,
        dlv.sourceName,
        dlv.destinationName,
        k.title,
        k.batchCode,
        k.quantity,
        k.received ?? 'Pending',
        k.given,
        dlv.truckReg,
        dlv.driverName,
        dlv.coordinatorName,
        dlv.sealNumber,
        dlv.handoverOtp || 'Pending',
        dlv.cancelReason && dlv.status === DELIVERY_STATUSES.CANCELLED ? `${dlv.status}: ${dlv.cancelReason}` : dlv.status,
        `${ver.completedCount}/${ver.totalStages}`,
        dlv.verification?.stage5AdminAudit?.certificateId || (dlv.status === DELIVERY_STATUSES.CANCELLED ? '' : 'Pending Lock'),
      ]);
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
            <Select
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
              className="input-field py-2 text-xs"
            >
              <option value="All">All Villages</option>
              {[...villages, ...inactive.villages].map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Truck Vehicle
            </label>
            <Select
              value={truckFilter}
              onChange={(e) => setTruckFilter(e.target.value)}
              className="input-field py-2 text-xs"
            >
              <option value="All">All Trucks</option>
              {[...trucks, ...inactive.trucks].map((t) => (
                <option key={t.id} value={t.id}>
                  {t.regNumber} ({t.truckType})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Verification Status
            </label>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field py-2 text-xs"
            >
              {REPORT_STATUS_FILTERS.map((st) => (
                <option key={st} value={st}>
                  {st === 'All' ? 'All Statuses' : st}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Keyword Search
            </label>
            <SearchBox list={list} placeholder="Order, seal, cert ID..." label="Search the report" className="w-full" />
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
      <section data-list className="card-surface scroll-mt-20 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="stack-table w-full border-collapse text-left text-sm">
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
                list.shown.map((dlv) => {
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
                      <td data-label="Order" className="px-5 py-3.5">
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

                      <td data-label="Village" className="px-4 py-3.5">
                        <p className="text-xs font-bold text-naam-green">
                          {dlv.destinationName}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          From: {dlv.sourceName}
                        </p>
                        {dlv.kits.map((k) => (
                          <p key={k.kitId} className="mt-0.5 text-xs font-semibold text-slate-800">
                            {k.quantity} × {k.title}{' '}
                            <span className="font-mono text-[11px] font-normal text-slate-500">({k.batchCode})</span>
                          </p>
                        ))}
                      </td>

                      <td data-label="Vehicle" className="px-4 py-3.5">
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

                      <td data-label="Kits" className="px-4 py-3.5">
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

                      <td data-label="Status" className="px-4 py-3.5">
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
                          {isLocked ? (
                            <IconButton icon={Printer} tone="green" label="Certificate" onClick={() => setCertificateDeliveryId(dlv.id)} />
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              {dlv.status === DELIVERY_STATUSES.CANCELLED ? 'No certificate' : 'Certificate after lock'}
                            </span>
                          )}

                          <IconButton icon={Eye} label="View Audit" onClick={() => setAuditDeliveryId(dlv.id)} />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager list={list} />
      </section>
    </div>
  );
}