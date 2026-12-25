/**
 * Geospatial, Verification Scoring, Date/OTP Formatting & CSV Export Utilities
 * NAAM Foundation – Kit Distribution Management System
 */

export const GEOFENCE_RADIUS_METERS = 100;

export const DELIVERY_STATUSES = {
  CREATED: 'Created',
  ASSIGNED: 'Assigned',
  IN_TRANSIT: 'In Transit',
  ARRIVED: 'Arrived at Village',
  RECEIVED: 'Received by NM Village Coordinator',
  COMPLETED: 'Verified & Completed',
  FLAGGED: 'Flagged / Mismatch',
  CANCELLED: 'Cancelled',
};

export const STATUS_META = {
  [DELIVERY_STATUSES.CREATED]: {
    shortLabel: 'Created',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
    hex: '#2563EB',
    order: 1,
  },
  [DELIVERY_STATUSES.ASSIGNED]: {
    shortLabel: 'Assigned',
    badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    dotClass: 'bg-cyan-500',
    hex: '#0891B2',
    order: 2,
  },
  [DELIVERY_STATUSES.IN_TRANSIT]: {
    shortLabel: 'In Transit',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
    hex: '#D97706',
    order: 3,
  },
  [DELIVERY_STATUSES.ARRIVED]: {
    shortLabel: 'Arrived',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
    hex: '#4F46E5',
    order: 3.5,
  },
  [DELIVERY_STATUSES.RECEIVED]: {
    shortLabel: 'Received (NM Coord.)',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    dotClass: 'bg-purple-600',
    hex: '#7C3AED',
    order: 4,
  },
  [DELIVERY_STATUSES.COMPLETED]: {
    shortLabel: 'Verified & Completed',
    badgeClass: 'bg-emerald-50 text-naam-green border-emerald-300',
    dotClass: 'bg-naam-green',
    hex: '#0E552B',
    order: 5,
  },
  [DELIVERY_STATUSES.FLAGGED]: {
    shortLabel: 'Flagged / Mismatch',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-600',
    hex: '#DC2626',
    order: 6,
  },
  [DELIVERY_STATUSES.CANCELLED]: {
    shortLabel: 'Cancelled',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
    dotClass: 'bg-slate-400',
    hex: '#94A3B8',
    order: 7,
  },
};

const EARTH_RADIUS_METERS = 6371000;

const toRadians = (deg) => (deg * Math.PI) / 180;

/**
 * Haversine distance between two [lat, lng] coordinates in meters.
 */
export function calculateDistanceMeters(coordA, coordB) {
  if (
    !Array.isArray(coordA) ||
    !Array.isArray(coordB) ||
    coordA.length < 2 ||
    coordB.length < 2
  ) {
    return Infinity;
  }

  const [lat1, lng1] = coordA;
  const [lat2, lng2] = coordB;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Checks whether a truck's current coordinates are within the village geofence.
 */
export function isWithinGeofence(
  currentCoords,
  targetCoords,
  radiusMeters = GEOFENCE_RADIUS_METERS
) {
  const distanceMeters = calculateDistanceMeters(currentCoords, targetCoords);
  return {
    within: distanceMeters <= radiusMeters,
    distanceMeters: Math.round(distanceMeters),
  };
}

/**
 * Formats distance in meters into readable meters or kilometers.
 */
export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return 'N/A';
  if (meters < 1000) {
    return `${Math.max(0, Math.round(meters))} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Estimates road ETA string from distance in meters and speed in km/h.
 */
export function timeAgo(date) {
  if (!date) return 'No GPS yet';
  const seconds = Math.max(0, Math.round((Date.now() - new Date(date)) / 1000));
  if (seconds < 60) return `${seconds} sec ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return seconds < 86400 ? `${Math.floor(seconds / 3600)} hr ago` : `${Math.floor(seconds / 86400)} days ago`;
}

export function estimateEta(distanceMeters, speedKmph = 42) {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= GEOFENCE_RADIUS_METERS) {
    return 'Arrived (Inside Geofence)';
  }
  const safeSpeed = speedKmph > 5 ? speedKmph : 35;
  const totalMinutes = Math.max(1, Math.round((distanceMeters / 1000 / safeSpeed) * 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} min${totalMinutes === 1 ? '' : 's'}`;
  }
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

/**
 * Generates curved highway-like intermediate waypoints between two coordinates.
 */
export function buildRouteWaypoints(sourceCoords, destCoords) {
  const [lat1, lng1] = sourceCoords;
  const [lat2, lng2] = destCoords;

  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;

  // Deterministic subtle perpendicular offset to resemble highway curves
  const offsetLat = -dLng * 0.08;
  const offsetLng = dLat * 0.08;

  return [
    [lat1, lng1],
    [
      Number((lat1 + dLat * 0.25 + offsetLat * 0.65).toFixed(5)),
      Number((lng1 + dLng * 0.25 + offsetLng * 0.65).toFixed(5)),
    ],
    [
      Number((lat1 + dLat * 0.52 + offsetLat * 0.9).toFixed(5)),
      Number((lng1 + dLng * 0.52 + offsetLng * 0.9).toFixed(5)),
    ],
    [
      Number((lat1 + dLat * 0.78 + offsetLat * 0.4).toFixed(5)),
      Number((lng1 + dLng * 0.78 + offsetLng * 0.4).toFixed(5)),
    ],
    [lat2, lng2],
  ];
}

/**
 * Interpolates a [lat, lng] coordinate along a polyline for progress in [0, 1].
 */
export function interpolateRoutePosition(waypoints, progress) {
  if (!Array.isArray(waypoints) || waypoints.length === 0) return [18.5204, 73.8567];
  if (waypoints.length === 1) return waypoints[0];

  const clamped = Math.max(0, Math.min(1, progress));
  if (clamped === 0) return waypoints[0];
  if (clamped === 1) return waypoints[waypoints.length - 1];

  const segmentLengths = [];
  let totalLength = 0;

  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const segLen = calculateDistanceMeters(waypoints[i], waypoints[i + 1]);
    segmentLengths.push(segLen);
    totalLength += segLen;
  }

  if (totalLength === 0) return waypoints[waypoints.length - 1];

  const targetDist = totalLength * clamped;
  let traversed = 0;

  for (let i = 0; i < segmentLengths.length; i += 1) {
    const segLen = segmentLengths[i];
    if (traversed + segLen >= targetDist) {
      const localRatio = segLen === 0 ? 0 : (targetDist - traversed) / segLen;
      const [startLat, startLng] = waypoints[i];
      const [endLat, endLng] = waypoints[i + 1];
      return [
        Number((startLat + (endLat - startLat) * localRatio).toFixed(5)),
        Number((startLng + (endLng - startLng) * localRatio).toFixed(5)),
      ];
    }
    traversed += segLen;
  }

  return waypoints[waypoints.length - 1];
}

/**
 * Formats coordinates into human-readable N/E degrees.
 */
export function formatCoordinates(coords) {
  if (!Array.isArray(coords) || coords.length < 2) return '—';
  const [lat, lng] = coords;
  return `${Number(lat).toFixed(4)}° N, ${Number(lng).toFixed(4)}° E`;
}

/**
 * Formats a Date object or ISO string into strict dd-mm-yyyy format.
 */
export function formatDateDDMMYYYY(input = new Date()) {
  if (typeof input === 'string' && /^\d{2}-\d{2}-\d{4}$/.test(input)) {
    return input;
  }
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/**
 * Converts dd-mm-yyyy string to YYYY-MM-DD for HTML date input comparison.
 */
export function ddmmyyyyToIsoDate(ddmmyyyy) {
  if (!ddmmyyyy || typeof ddmmyyyy !== 'string') return '';
  const parts = ddmmyyyy.split('-');
  if (parts.length !== 3) return '';
  if (parts[0].length === 4) return ddmmyyyy;
  const [dd, mm, yyyy] = parts;
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Formats an ISO timestamp into dd-mm-yyyy, hh:mm AM/PM.
 */
export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const datePart = formatDateDDMMYYYY(date);
  const timePart = date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

/**
 * Generates a random 4-digit Handover OTP string.
 */
export function generateOtp4Digit() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

/**
 * Generates a tamper-evident truck seal ID.
 */
export function generateSealNumber() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `SEAL-MH-${num}`;
}

/**
 * Generates a compact readable entity ID.
 */
export function generateEntityId(prefix = 'ID') {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${rand}`;
}

/**
 * Calculates the 5-stage sequential verification score for any delivery.
 */
export function getVerificationSummary(delivery) {
  const v = delivery?.verification || {};

  const stage1 = Boolean(v.stage1Dispatch?.verified);
  const stage2 = Boolean(v.stage2GpsArrival?.verified);
  const stage3 = Boolean(v.stage3Handover?.verified && !v.stage3Handover?.hasMismatch);
  const stage4 = Boolean(v.stage4Beneficiary?.verified);
  const stage5 = Boolean(v.stage5AdminAudit?.locked);

  const stages = [
    {
      stage: 1,
      key: 'stage1Dispatch',
      label: 'Dispatch Verification (Godown)',
      passed: stage1,
      flagged: false,
    },
    {
      stage: 2,
      key: 'stage2GpsArrival',
      label: 'In-Transit GPS & Geofence',
      passed: stage2,
      flagged: false,
    },
    {
      stage: 3,
      key: 'stage3Handover',
      label: 'Dual-Party Handover (OTP + Seal + Qty)',
      passed: stage3,
      flagged: Boolean(v.stage3Handover?.hasMismatch),
    },
    {
      stage: 4,
      key: 'stage4Beneficiary',
      label: 'Villager Distribution Logged',
      passed: stage4,
      flagged: false,
    },
    {
      stage: 5,
      key: 'stage5AdminAudit',
      label: 'Admin Audit Lock & Certificate',
      passed: stage5,
      flagged: false,
    },
  ];

  const completedCount = stages.filter((s) => s.passed).length;

  return {
    completedCount,
    totalStages: 5,
    percentage: Math.round((completedCount / 5) * 100),
    stages,
  };
}

/**
 * Converts an uploaded image file to a compressed Data URL safe for localStorage.
 */
export function fileToCompressedDataUrl(file, maxWidth = 640) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No file provided'));
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => resolve(event.target.result);
      img.src = event.target.result;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Creates a clean SVG proof-photo placeholder Data URL for seeded demo records.
 */
export function createDemoPhotoStamp({
  title = 'VERIFIED PHOTO PROOF',
  subtitle = 'NAAM Foundation Field Capture',
  meta = 'GPS Stamped',
  accent = '#0E552B',
}) {
  const safeTitle = String(title).replace(/[&<>"]/g, '');
  const safeSub = String(subtitle).replace(/[&<>"]/g, '');
  const safeMeta = String(meta).replace(/[&<>"]/g, '');

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="480" height="280" viewBox="0 0 480 280">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#F8FAFC"/>
          <stop offset="100%" stop-color="#E2E8F0"/>
        </linearGradient>
      </defs>
      <rect width="480" height="280" rx="12" fill="url(#bg)"/>
      <rect x="16" y="16" width="448" height="248" rx="8" fill="#FFFFFF" stroke="${accent}" stroke-width="2" stroke-dasharray="6 4"/>
      <rect x="32" y="32" width="160" height="26" rx="13" fill="${accent}"/>
      <text x="112" y="49" fill="#FFFFFF" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="700" text-anchor="middle">NAAM VERIFIED PROOF</text>
      <g transform="translate(208, 86)">
        <rect x="0" y="12" width="64" height="46" rx="8" fill="${accent}" opacity="0.12"/>
        <circle cx="32" cy="35" r="14" fill="none" stroke="${accent}" stroke-width="3"/>
        <circle cx="32" cy="35" r="5" fill="${accent}"/>
        <rect x="20" y="6" width="24" height="8" rx="3" fill="${accent}"/>
      </g>
      <text x="240" y="180" fill="#0F172A" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700" text-anchor="middle">${safeTitle}</text>
      <text x="240" y="204" fill="#475569" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="500" text-anchor="middle">${safeSub}</text>
      <rect x="32" y="224" width="416" height="26" rx="6" fill="#F1F5F9"/>
      <text x="240" y="241" fill="#334155" font-family="monospace" font-size="11" font-weight="600" text-anchor="middle">${safeMeta}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * Exports tabular data to a downloadable UTF-8 CSV file.
 */
export function exportToCsv(filename, headers, rows) {
  const escapeCell = (val) => {
    let str = val === null || val === undefined ? '' : String(val);
    if (/^[=+\-@\t]/.test(str)) str = `'${str}`; // Excel must show it as text, not run it as a formula
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}