import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Truck,
  Clock,
  Ban,
  ShieldCheck,
  PackageCheck,
} from 'lucide-react';
import {
  STATUS_META,
  DELIVERY_STATUSES,
  getVerificationSummary,
} from '../../utils/geoAndFormat';

const GENERAL_STATUS_STYLES = {
  // Fleet & Driver statuses
  Available: 'bg-emerald-50 text-naam-green border-emerald-200',
  'On Trip': 'bg-amber-50 text-amber-700 border-amber-200',
  'Off Duty': 'bg-slate-100 text-slate-600 border-slate-200',
  Maintenance: 'bg-red-50 text-red-700 border-red-200',
  // Compliance / PUC
  Valid: 'bg-emerald-50 text-naam-green border-emerald-200',
  'Expiring Soon': 'bg-amber-50 text-amber-700 border-amber-200',
  // User Account states
  Active: 'bg-emerald-50 text-naam-green border-emerald-200',
  Inactive: 'bg-slate-100 text-slate-500 border-slate-200',
  // Roles
  Admin: 'bg-emerald-50 text-naam-green border-emerald-200',
  Driver: 'bg-amber-50 text-amber-800 border-amber-200',
  'NM Coordinator': 'bg-purple-50 text-purple-700 border-purple-200',
  'Super Admin': 'bg-emerald-50 text-naam-green border-emerald-200',
  'Sub Admin': 'bg-teal-50 text-teal-700 border-teal-200',
  Vendor: 'bg-blue-50 text-blue-700 border-blue-200',
  Assigned: 'bg-cyan-50 text-cyan-700 border-cyan-200',
};

function getDeliveryStatusIcon(status) {
  switch (status) {
    case DELIVERY_STATUSES.COMPLETED:
      return ShieldCheck;
    case DELIVERY_STATUSES.FLAGGED:
      return AlertTriangle;
    case DELIVERY_STATUSES.CANCELLED:
      return Ban;
    case DELIVERY_STATUSES.IN_TRANSIT:
      return Truck;
    case DELIVERY_STATUSES.ARRIVED:
      return Truck;
    case DELIVERY_STATUSES.RECEIVED:
      return PackageCheck;
    case DELIVERY_STATUSES.ASSIGNED:
      return CheckCircle2;
    case DELIVERY_STATUSES.CREATED:
    default:
      return Clock;
  }
}

export function StatusBadge({
  status,
  compact = false,
  showIcon = false,
  className = '',
}) {
  const deliveryMeta = STATUS_META[status];

  if (deliveryMeta) {
    const Icon = getDeliveryStatusIcon(status);
    const label = compact ? deliveryMeta.shortLabel : status;
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${deliveryMeta.badgeClass} ${className}`}
      >
        {showIcon ? (
          <Icon className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${deliveryMeta.dotClass}`}
          />
        )}
        <span>{label}</span>
      </span>
    );
  }

  const fallbackClass =
    GENERAL_STATUS_STYLES[status] ||
    'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${fallbackClass} ${className}`}
    >
      <span>{status}</span>
    </span>
  );
}

export function VerificationProgressBar({
  delivery,
  showLabel = true,
  className = '',
}) {
  const summary = getVerificationSummary(delivery);
  const isFlagged = delivery?.status === DELIVERY_STATUSES.FLAGGED;

  return (
    <div className={`min-w-[132px] ${className}`}>
      {showLabel && (
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold">
          <span
            className={
              isFlagged
                ? 'text-red-600'
                : summary.completedCount === 5
                ? 'text-naam-green'
                : 'text-slate-600'
            }
          >
            {summary.completedCount}/{summary.totalStages} Verified
          </span>
          {isFlagged && (
            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-red-600">
              <AlertTriangle className="h-3 w-3" />
              Mismatch
            </span>
          )}
        </div>
      )}

      <div
        className="grid grid-cols-5 gap-1"
        title={`${summary.completedCount} of 5 sequential verification gates verified`}
      >
        {summary.stages.map((stage) => {
          let barColor = 'bg-slate-200';
          if (stage.flagged) {
            barColor = 'bg-red-500';
          } else if (stage.passed) {
            barColor = 'bg-naam-green';
          }

          return (
            <div
              key={stage.key}
              title={`Stage ${stage.stage}: ${stage.label} (${
                stage.flagged
                  ? 'Flagged / Mismatch'
                  : stage.passed
                  ? 'Verified'
                  : 'Pending'
              })`}
              className={`h-2 rounded-full transition-colors ${barColor}`}
            />
          );
        })}
      </div>
    </div>
  );
}

export default StatusBadge;