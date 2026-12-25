import React, { useMemo } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  Printer,
  MapPin,
  KeyRound,
  Lock,
  Truck,
  Users,
  Calendar,
  FileCheck2,
} from 'lucide-react';
import KitLines from '../common/KitLines';
import { useApp } from '../../context/AppContext';
import { Modal } from '../common/Modal';
import NaamLogo from '../common/NaamLogo';
import {
  formatDateTime,
  formatCoordinates,
  formatDateDDMMYYYY,
} from '../../utils/geoAndFormat';

export default function VerificationCertificateModal() {
  const {
    deliveries,
    beneficiaryDistributions,
    certificateDeliveryId,
    setCertificateDeliveryId,
  } = useApp();

  const delivery = useMemo(
    () => deliveries.find((d) => d.id === certificateDeliveryId) || null,
    [deliveries, certificateDeliveryId]
  );

  const villageBeneficiaries = useMemo(() => {
    if (!delivery) return [];
    return beneficiaryDistributions.filter((b) => b.deliveryId === delivery.id);
  }, [beneficiaryDistributions, delivery]);

  // Only a locked delivery has a certificate
  if (!delivery?.verification?.stage5AdminAudit?.locked) return null;

  const v = delivery.verification || {};
  const certId =
    v.stage5AdminAudit.certificateId;
  const lastGivenAt = villageBeneficiaries.map((b) => b.distributedAt).sort((a, b) => new Date(b) - new Date(a))[0];

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      isOpen={Boolean(delivery)}
      onClose={() => setCertificateDeliveryId(null)}
      title="Verified Distribution Certificate"
      subtitle={`Official NAAM Foundation Audit Record • ${certId}`}
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => setCertificateDeliveryId(null)}
            className="btn-secondary text-xs"
          >
            Close Preview
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="btn-primary text-xs"
          >
            <Printer className="h-4 w-4" />
            <span>Print / Save PDF Certificate</span>
          </button>
        </div>
      }
    >
      {/* Printable Certificate Sheet */}
      <div
        id="printable-certificate"
        className="rounded-2xl border-2 border-naam-green/35 bg-white p-6 text-slate-900 sm:p-8"
      >
        {/* Top Certificate Banner */}
        <div className="flex flex-col justify-between gap-4 border-b-2 border-naam-green pb-5 sm:flex-row sm:items-center">
          <NaamLogo size="md" variant="print" showTagline />

          <div className="sm:text-right">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-naam-green-soft px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-naam-green">
              <ShieldCheck className="h-3.5 w-3.5" />
              Audit Verified &amp; Locked
            </span>
            <p className="mt-1.5 font-mono text-xs font-bold text-slate-800">
              Certificate No: {certId}
            </p>
            <p className="text-[11px] text-slate-500">
              Issued Date: {formatDateDDMMYYYY(v.stage5AdminAudit.approvedAt)}
            </p>
          </div>
        </div>

        {/* Certificate Title */}
        <div className="my-5 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-naam-amber">
            Maharashtra Rural Relief &amp; Last-Mile Accountability
          </p>
          <h3 className="mt-1 text-xl font-extrabold tracking-tight text-naam-green sm:text-2xl">
            CERTIFICATE OF VERIFIED KIT DISTRIBUTION
          </h3>
          <p className="mx-auto mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-600">
            This certifies that the relief consignment below successfully cleared
            mandatory sequential verification gates across Godown Dispatch, {delivery.geofenceMeters}m
            GPS Geofence Arrival, Dual-Party OTP &amp; Seal Handover, Villager
            Distribution, and State Admin Audit Lock.
          </p>
        </div>

        {/* Consignment & Custody Grid */}
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Delivery Order
            </p>
            <p className="mt-1 font-bold text-slate-900">{delivery.id}</p>
            <p className="font-mono text-[11px] text-slate-600">
              Date: {delivery.dispatchDate}
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Verified Quantity
            </p>
            <p className="mt-1 font-bold text-slate-900">{delivery.kitTitle}</p>
            <p className="text-[11px] font-semibold text-naam-green">
              {delivery.receivedQty ?? delivery.dispatchedQty} Received /{' '}
              {delivery.dispatchedQty} Dispatched
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Seal &amp; Handover OTP
            </p>
            <p className="mt-1 font-mono font-bold text-slate-900">
              Seal: {delivery.sealNumber}
            </p>
            <p className="font-mono text-[11px] font-bold text-purple-700">
              Handover OTP: {delivery.handoverOtp || 'Verified'}
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Source Godown
            </p>
            <p className="mt-1 font-bold text-slate-900">
              {delivery.sourceName}
            </p>
            <p className="font-mono text-[10px] text-slate-500">
              {formatCoordinates(delivery.sourceCoords)}
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Destination Village
            </p>
            <p className="mt-1 font-bold text-naam-green">
              {delivery.destinationName}
            </p>
            <p className="font-mono text-[10px] text-slate-500">
              {formatCoordinates(delivery.destinationCoords)}
            </p>
          </div>

          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Transport &amp; Village Coordinator
            </p>
            <p className="mt-1 font-bold text-slate-900">
              {delivery.truckReg} ({delivery.driverName})
            </p>
            <p className="text-[11px] text-slate-600">
              NM Coord: {delivery.coordinatorName}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">Kits in This Delivery</h4>
          <KitLines kits={delivery.kits} />
        </div>

        {/* 5-Stage Verification Summary Table */}
        <div className="mt-5">
          <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
            5-Stage Sequential Verification Log
          </h4>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100/80 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  <th className="px-3.5 py-2">Stage</th>
                  <th className="px-3.5 py-2">Verification Gate</th>
                  <th className="px-3.5 py-2">Verified By / Proof</th>
                  <th className="px-3.5 py-2">Timestamp</th>
                  <th className="px-3.5 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="px-3.5 py-2 font-bold">Stage 1</td>
                  <td className="px-3.5 py-2 font-semibold">
                    Godown Dispatch, Seal &amp; Loading Photo
                  </td>
                  <td className="px-3.5 py-2 text-slate-600">
                    {v.stage1Dispatch?.verifiedBy || delivery.driverName} •{' '}
                    <span className="font-mono">{delivery.sealNumber}</span>
                  </td>
                  <td className="px-3.5 py-2 text-[11px] text-slate-500">
                    {formatDateTime(v.stage1Dispatch?.timestamp)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-bold text-naam-green">
                    {v.stage1Dispatch?.verified ? 'PASSED' : 'PENDING'}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2 font-bold">Stage 2</td>
                  <td className="px-3.5 py-2 font-semibold">
                    In-Transit GPS &amp; {delivery.geofenceMeters}m Geofence Lock
                  </td>
                  <td className="px-3.5 py-2 text-slate-600">
                    {v.stage2GpsArrival?.distanceAtArrivalMeters ?? '—'}m from
                    target • OTP {delivery.handoverOtp || '—'}
                  </td>
                  <td className="px-3.5 py-2 text-[11px] text-slate-500">
                    {formatDateTime(v.stage2GpsArrival?.timestamp)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-bold text-naam-green">
                    {v.stage2GpsArrival?.verified ? 'PASSED' : 'PENDING'}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2 font-bold">Stage 3</td>
                  <td className="px-3.5 py-2 font-semibold">
                    Dual-Party OTP, Seal, Qty &amp; POD Handover
                  </td>
                  <td className="px-3.5 py-2 text-slate-600">
                    {v.stage3Handover?.verifiedBy || delivery.coordinatorName}
                  </td>
                  <td className="px-3.5 py-2 text-[11px] text-slate-500">
                    {formatDateTime(v.stage3Handover?.timestamp)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-bold text-naam-green">
                    {v.stage3Handover?.verified ? 'PASSED' : 'PENDING'}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2 font-bold">Stage 4</td>
                  <td className="px-3.5 py-2 font-semibold">
                    Villager / Beneficiary Handover Registry
                  </td>
                  <td className="px-3.5 py-2 text-slate-600">
                    {v.stage4Beneficiary?.distributedCount || 0} serialized
                    handovers logged
                  </td>
                  <td className="px-3.5 py-2 text-[11px] text-slate-500">
                    {lastGivenAt ? formatDateTime(lastGivenAt) : '—'}
                  </td>
                  <td className="px-3.5 py-2 text-right font-bold text-naam-green">
                    {v.stage4Beneficiary?.verified ? 'PASSED' : 'PENDING'}
                  </td>
                </tr>
                <tr>
                  <td className="px-3.5 py-2 font-bold">Stage 5</td>
                  <td className="px-3.5 py-2 font-semibold">
                    Admin Audit Lock &amp; Certificate Issuance
                  </td>
                  <td className="px-3.5 py-2 text-slate-600">
                    {v.stage5AdminAudit?.approvedBy || 'NAAM State Admin'}
                  </td>
                  <td className="px-3.5 py-2 text-[11px] text-slate-500">
                    {formatDateTime(v.stage5AdminAudit?.approvedAt)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-bold text-naam-green">
                    {v.stage5AdminAudit?.locked ? 'LOCKED' : 'OPEN'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Sample Serialized Beneficiary Handovers */}
        {villageBeneficiaries.length > 0 && (
          <div className="mt-5">
            <h4 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Verified Beneficiary Handover Samples ({villageBeneficiaries.length})
            </h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {villageBeneficiaries.slice(0, 4).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {b.beneficiaryName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {b.beneficiaryMobile} • OTP confirmed
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-naam-green">
                    {b.serializedKitId}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Certificate Sign-off Footer */}
        <div className="mt-6 flex flex-col justify-between gap-4 border-t border-slate-200 pt-4 text-xs sm:flex-row sm:items-end">
          <div className="flex items-center gap-2 text-slate-600">
            <Lock className="h-4 w-4 text-naam-green" />
            <span>
              Digitally audited in NAAM Foundation Kit Distribution Management
              System.
            </span>
          </div>
          <div className="border-t border-slate-400 pt-1 text-center sm:w-56">
            <p className="font-bold text-slate-900">
              {v.stage5AdminAudit?.approvedBy || 'Authorized NAAM Signatory'}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-slate-500">
              State Operations Audit Lock
            </p>
          </div>
        </div>
      </div>
    </Modal>
  );
}