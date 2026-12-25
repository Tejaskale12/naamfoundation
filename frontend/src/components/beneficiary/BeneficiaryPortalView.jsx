import React, { useState, useMemo } from 'react';
import {
  AlertTriangle,
  UserCheck,
  Package,
  MapPin,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  Clock,
  Phone,
  Printer,
  IdCard,
  Camera,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, useList } from '../common/ListTools';
import Select from '../common/Select';
import AuthImage from '../common/AuthImage';
import { IconButton } from '../common/RowActions';
import { formatCoordinates } from '../../utils/geoAndFormat';
import { StatusBadge } from '../common/StatusBadge';
import { Modal } from '../common/Modal';
import { formatDateTime, formatDistance } from '../../utils/geoAndFormat';

export default function BeneficiaryPortalView() {
  const {
    beneficiaryDistributions,
    deliveries,
    villages,
    setCertificateDeliveryId,
    currentUser,
  } = useApp();

  const [villageFilter, setVillageFilter] = useState('All');
  const [previewSelfie, setPreviewSelfie] = useState(null);

  const deliveryById = useMemo(() => {
    const map = new Map();
    deliveries.forEach((d) => map.set(d.id, d));
    return map;
  }, [deliveries]);

  const filteredRecords = useMemo(
    () => beneficiaryDistributions.filter((rec) => villageFilter === 'All' || rec.villageId === villageFilter),
    [beneficiaryDistributions, villageFilter]
  );
  const list = useList(filteredRecords, (rec) => [rec.beneficiaryName, rec.beneficiaryMobile, rec.aadhaarMasked, rec.serializedKitId, rec.kitTitle,
    rec.batchCode, rec.villageName, rec.coordinatorName, rec.deliveryId, formatDateTime(rec.distributedAt)].join(' '), { size: 9, filterKey: villageFilter });

  const selfieVerifiedCount = useMemo(
    () => beneficiaryDistributions.filter((r) => Boolean(r.selfiePhotoUrl)).length,
    [beneficiaryDistributions]
  );

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Beneficiary Portal Banner */}
      <section className="card-surface flex flex-col justify-between gap-4 border-l-4 border-l-naam-green p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-naam-green/10 text-naam-green">
            <UserCheck className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
              Villager / Beneficiary Kit Issuance Registry
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 sm:text-sm">
              Every issued kit is backed by masked Aadhaar deduplication, 4-digit
              OTP confirmation, a geotagged photo, and a unique Kit ID.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <div className="rounded-xl border border-emerald-200 bg-naam-green-soft px-4 py-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-naam-green">
              Verified Handovers
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-slate-900">
              {beneficiaryDistributions.length} Kits Issued
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
            <p className="font-bold uppercase tracking-wider text-slate-500">
              Geotagged Photos
            </p>
            <p className="mt-0.5 text-lg font-extrabold text-naam-green">
              {selfieVerifiedCount} Captured
            </p>
          </div>
        </div>
      </section>

      {/* Search & Village Filter Bar */}
      <section data-list className="card-surface scroll-mt-20 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Issued Beneficiary Records ({list.found.length})
            </h3>
            <p className="text-xs text-slate-500">
              Search by villager name, masked Aadhaar, mobile number, serialized
              kit ID, or batch code
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SearchBox list={list} placeholder="Search name, Aadhaar, mobile, kit ID..." label="Search kits given" />

            <Select
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by village"
            >
              <option value="All">All Villages</option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Beneficiary Cards Grid */}
        <div className="grid grid-cols-1 gap-4 p-4 sm:p-5 md:grid-cols-2 xl:grid-cols-3">
          {list.found.length === 0 ? (
            <div className="col-span-full rounded-xl border border-dashed border-slate-300 py-12 text-center">
              <Package className="mx-auto h-9 w-9 text-slate-300" />
              <p className="mt-2 text-sm font-semibold text-slate-600">
                No beneficiary kit records match your current search.
              </p>
            </div>
          ) : (
            list.shown.map((rec) => {
              const parentDelivery = deliveryById.get(rec.deliveryId);
              const isAuditLocked = Boolean(
                parentDelivery?.verification?.stage5AdminAudit?.locked
              );

              return (
                <article
                  key={rec.id}
                  className="flex flex-col justify-between rounded-xl border border-naam-border bg-white p-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div>
                    {/* Top Header with Live Selfie Thumbnail + Masked Aadhaar */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {rec.selfiePhotoUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewSelfie(rec)}
                            title="Open photo"
                            className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border-2 border-emerald-200 bg-slate-100 shadow-sm focus:outline-none focus:ring-2 focus:ring-naam-green/40"
                          >
                            <AuthImage
                              src={rec.selfiePhotoUrl}
                              alt={`${rec.beneficiaryName} photo`}
                              className="h-full w-full object-cover transition-transform group-hover:scale-105"
                            />
                            <span className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-tl-md bg-naam-green text-white">
                              <Camera className="h-2.5 w-2.5" />
                            </span>
                          </button>
                        ) : (
                          <div
                            title="No live selfie photo attached on legacy seed record"
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-400"
                          >
                            <Camera className="h-5 w-5" />
                          </div>
                        )}

                        <div className="min-w-0">
                          <p className="truncate text-sm font-extrabold text-slate-900">
                            {rec.beneficiaryName}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <Phone className="h-3 w-3 shrink-0 text-slate-400" />
                            <span className="truncate">
                              {rec.beneficiaryMobile}
                            </span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-700">
                            <IdCard className="h-3 w-3 shrink-0 text-naam-green" />
                            <span>
                              {rec.aadhaarMasked || 'Aadhaar not given'}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-naam-green-soft px-2.5 py-0.5 text-[11px] font-bold text-naam-green">
                          <CheckCircle2 className="h-3 w-3" />
                          Issued
                        </span>
                        {rec.selfiePhotoUrl && (currentUser.role === 'Admin' ? (
                          <IconButton icon={Eye} label="View" onClick={() => setPreviewSelfie(rec)} />
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPreviewSelfie(rec)}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-bold text-naam-green hover:bg-emerald-50"
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Photo
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Serialized Kit ID Box */}
                    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Serialized Kit ID
                        </span>
                        <span className="font-mono text-xs font-extrabold text-naam-green">
                          {rec.serializedKitId}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-bold text-slate-800">
                        {rec.kitTitle}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Batch: <span className="font-mono">{rec.batchCode}</span>
                      </p>
                    </div>

                    {/* Village & OTP Metadata */}
                    <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-naam-green" />
                        <span className="font-semibold text-slate-800">
                          {rec.villageName}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5 shrink-0 text-purple-600" />
                        <span>
                          OTP confirmed ({rec.coordinatorName})
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>{formatDateTime(rec.distributedAt)}</span>
                      </p>
                      {currentUser?.role === 'Admin' && rec.farFromVillageMeters && (
                        <p className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-[11px] font-semibold text-amber-900">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-naam-amber" />
                          <span>Photo taken {formatDistance(rec.farFromVillageMeters)} from the village. Please check it.</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Footer Status & Certificate Trigger */}
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    {parentDelivery ? (
                      <StatusBadge status={parentDelivery.status} compact />
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        Lot {rec.deliveryId}
                      </span>
                    )}

                    {isAuditLocked && (currentUser.role === 'Admin' ? (
                      <IconButton icon={Printer} tone="green" label="Certificate" onClick={() => setCertificateDeliveryId(rec.deliveryId)} />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCertificateDeliveryId(rec.deliveryId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-naam-green transition-colors hover:bg-naam-green hover:text-white"
                      >
                        <Printer className="h-3 w-3" />
                        <span>Certificate</span>
                      </button>
                    ))}
                  </div>
                </article>
              );
            })
          )}
        </div>
        <Pager list={list} />
      </section>

      {/* Live Selfie Verification Inspection Modal */}
      <Modal
        isOpen={Boolean(previewSelfie)}
        onClose={() => setPreviewSelfie(null)}
        title={`Kit Delivery Photo — ${previewSelfie?.beneficiaryName || ''}`}
        subtitle={`${previewSelfie?.serializedKitId || ''} • ${previewSelfie?.villageName || ''}`}
        size="md"
        footer={
          <button
            type="button"
            onClick={() => setPreviewSelfie(null)}
            className="btn-secondary text-xs"
          >
            Close
          </button>
        }
      >
        {previewSelfie && (
          <div className="space-y-4">
            <div className="overflow-hidden rounded-xl border border-emerald-200 bg-slate-900">
              <AuthImage
                src={previewSelfie.selfiePhotoUrl}
                alt={`${previewSelfie.beneficiaryName} Kit delivery`}
                className="max-h-80 w-full object-contain"
              />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-naam-border bg-slate-50 p-3.5 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Aadhaar (Masked)
                </p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">
                  {previewSelfie.aadhaarMasked || 'Aadhaar not given'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Kit ID
                </p>
                <p className="mt-0.5 font-mono font-bold text-naam-green">
                  {previewSelfie.serializedKitId}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  GPS Location
                </p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {formatCoordinates(previewSelfie.coords)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Captured Timestamp
                </p>
                <p className="mt-0.5 font-semibold text-slate-800">
                  {formatDateTime(previewSelfie.distributedAt)}
                </p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}