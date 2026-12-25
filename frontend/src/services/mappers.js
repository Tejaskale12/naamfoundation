// Changes backend rows into the shape used by the screens.
import { DELIVERY_STATUSES, calculateDistanceMeters, ddmmyyyyToIsoDate, formatDateDDMMYYYY } from '../utils/geoAndFormat';

export const ROLE_LABELS = {
  SUPERADMIN: 'Super Admin',
  SUBADMIN: 'Sub Admin',
  DRIVER: 'Driver',
  FIELD_EXECUTIVE: 'NM Coordinator',
  VENDOR: 'Vendor',
};
const roleCode = (label) => Object.keys(ROLE_LABELS).find((key) => ROLE_LABELS[key] === label);

// A photo taken farther away than this is allowed, but the admin sees a warning
const FAR_FROM_GODOWN = 1000;
const FAR_FROM_VILLAGE = 2000;
const farOnly = (meters, limit) => (meters > limit ? Math.round(meters) : null);

const str = (id) => (id === null || id === undefined ? '' : String(id));
const showDate = (date) => (date ? formatDateDDMMYYYY(date) : '');
// An empty optional box clears the saved value. Other empty boxes (such as password) are not sent.
const CAN_BE_EMPTY = ['email', 'dl_expiry', 'vendor_id', 'address', 'taluka', 'district', 'pincode', 'description'];
const clean = (row) => Object.fromEntries(Object.entries(row)
  .map(([key, v]) => [key, v === '' && CAN_BE_EMPTY.includes(key) ? null : v])
  .filter(([, v]) => v !== '' && v !== undefined));

// ---------- Backend -> screens ----------
export const toCurrentUser = (u) => ({
  id: str(u.user_id),
  fullName: u.full_name,
  email: u.email,
  // Both admin types use the admin screens. isSuperAdmin unlocks the extra actions.
  role: ['SUPERADMIN', 'SUBADMIN'].includes(u.role) ? 'Admin' : ROLE_LABELS[u.role],
  roleLabel: ROLE_LABELS[u.role],
  isSuperAdmin: u.role === 'SUPERADMIN',
});

export const toUser = (u) => ({
  id: str(u.user_id),
  fullName: u.full_name,
  email: u.email || '',
  mobile: u.mobile,
  role: ROLE_LABELS[u.role],
  dlNumber: u.dl_number || '',
  dlExpiry: showDate(u.dl_expiry),
  active: u.is_active,
});

// Someone who tapped "Forgot password"
export const toResetRequest = (r) => ({
  id: str(r.user_id), fullName: r.full_name, role: ROLE_LABELS[r.role], mobile: r.mobile, requestedAt: r.requested_at, codeUntil: r.code_until,
});

export const toTruck = (v) => ({
  id: str(v.vehicle_id),
  regNumber: v.vehicle_number,
  truckType: v.vehicle_model,
  maxKits: v.capacity,
  fuelType: v.fuel_type || '',
  vendorId: str(v.vendor_id),
  vendorName: v.vendor_name || '',
});

export const toGodown = (g) => ({
  id: str(g.godown_id),
  name: g.godown_name,
  address: g.address || '',
  taluka: g.taluka || '',
  district: g.district || '',
  pincode: g.pincode || '',
  coords: [g.latitude, g.longitude],
});

export const toVillage = (v) => ({
  id: str(v.village_id),
  name: v.village_name,
  taluka: v.taluka || '',
  district: v.district || '',
  pincode: v.pincode || '',
  coords: [v.latitude, v.longitude],
  geofenceMeters: v.geofence_meters,
});

export const toKit = (k) => ({
  id: str(k.kit_id),
  title: k.kit_title,
  batchCode: k.batch_code,
  description: k.description || '',
  totalQuantity: k.total_quantity,
  availableQuantity: k.available_quantity,
  godownId: str(k.godown_id),
  date: showDate(k.created_at),
});

export const toBeneficiary = (b) => ({
  id: str(b.beneficiary_id),
  fullName: b.full_name,
  mobile: b.mobile,
  aadhaarMasked: b.aadhaar || '', // empty = not given
  villageId: str(b.village_id),
  villageName: b.village_name || '', // without villageId: only a name from an Excel file, not in the system
  taluka: b.taluka || '',
  district: b.district || '',
  pincode: b.pincode || '',
  coordinatorId: str(b.nm_id),
  coordinatorName: b.nm_name || '', // the same without coordinatorId
});

export const toDistribution = (x) => ({
  id: str(x.distribution_id),
  deliveryId: deliveryId(x.assign_id),
  beneficiaryId: str(x.beneficiary_id),
  beneficiaryName: x.beneficiary_name,
  beneficiaryMobile: x.beneficiary_mobile,
  aadhaarMasked: x.aadhaar || '',
  villageId: str(x.village_id),
  villageName: x.village_name,
  kitId: str(x.kit_id),
  kitTitle: x.kit_title,
  batchCode: x.batch_code,
  coordinatorName: x.nm_name,
  serializedKitId: x.kit_serial,
  selfiePhotoUrl: x.photo,
  coords: [x.latitude, x.longitude],
  farFromVillageMeters: farOnly(calculateDistanceMeters([x.latitude, x.longitude], [x.village_latitude, x.village_longitude]), FAR_FROM_VILLAGE),
  otpCode: 'Verified',
  distributedAt: x.distributed_at,
});

export const toAuditEntry = (l) => ({
  id: l.log_id,
  timestamp: l.created_at,
  actor: l.full_name || 'System',
  role: ROLE_LABELS[l.role] || '',
  action: l.action.replaceAll('_', ' '),
  details: l.details || '',
});

const deliveryId = (assignId) => `DLV-${String(assignId).padStart(4, '0')}`;

function deliveryStatus(a) {
  if (a.trip_status === 'CANCELLED') return DELIVERY_STATUSES.CANCELLED;
  if (a.assign_status === 'COMPLETED') return DELIVERY_STATUSES.COMPLETED;
  if (a.assign_status === 'FLAGGED') return DELIVERY_STATUSES.FLAGGED;
  if (a.assign_status === 'RECEIVED') return DELIVERY_STATUSES.RECEIVED;
  if (a.assign_status === 'ARRIVED') return DELIVERY_STATUSES.ARRIVED;
  return a.dispatched_at ? DELIVERY_STATUSES.IN_TRANSIT : DELIVERY_STATUSES.ASSIGNED;
}

const toKitLine = (k) => ({
  kitId: str(k.kit_id),
  title: k.kit_title,
  batchCode: k.batch_code,
  description: k.description || '',
  quantity: k.quantity,
  received: k.received_quantity,
  given: k.distributed_quantity,
});

// Adds up the kits of all stops: the loading list of the vehicle
function loadingList(lots) {
  const total = {};
  lots.flatMap((lot) => lot.kits).forEach((k) => {
    total[k.kit_id] ??= { ...toKitLine(k), quantity: 0 };
    total[k.kit_id].quantity += k.quantity;
  });
  return Object.values(total);
}

// One "delivery" on screen = one assignment (one stop of a trip)
export const toDeliveries = (assignments) => convertStops(assignments.filter((a) => a.trip_status !== 'CANCELLED'));
// Cancelled stops are kept apart, so they never change any total
export const toCancelledDeliveries = (assignments) => convertStops(assignments.filter((a) => a.trip_status === 'CANCELLED'));

function convertStops(active) {
  return active.map((a) => {
    const source = [a.godown_latitude, a.godown_longitude];
    const target = [a.village_latitude, a.village_longitude];
    const tripLots = active.filter((other) => other.trip_id === a.trip_id).sort((x, y) => x.assign_id - y.assign_id);
    // On the way = at least one village is not reached yet. After the last village the truck is shown there.
    const onTheWay = a.trip_status === 'IN_TRANSIT' && tripLots.some((lot) => !lot.arrived_at);
    const lastReached = onTheWay ? null : tripLots.filter((lot) => lot.arrived_at).sort((x, y) => new Date(y.arrived_at) - new Date(x.arrived_at))[0];
    const truck = lastReached ? [lastReached.village_latitude, lastReached.village_longitude]
      : a.current_latitude === null ? source : [a.current_latitude, a.current_longitude];
    const total = calculateDistanceMeters(source, target) || 1;
    const progress = a.arrived_at ? 1 : a.dispatched_at ? 1 - calculateDistanceMeters(truck, target) / total : 0;
    const kits = a.kits.map(toKitLine);

    return {
      id: deliveryId(a.assign_id),
      assignId: a.assign_id,
      tripId: a.trip_id,
      tripStatus: a.trip_status,
      onTheWay,
      stopNumber: a.stop_number,
      tripLotCount: a.stop_count,
      tripKits: loadingList(tripLots),
      tripTotalQty: tripLots.reduce((sum, lot) => sum + lot.quantity, 0),
      createdAt: a.created_at,
      dispatchDate: showDate(a.trip_date),
      godownId: str(a.godown_id),
      sourceName: a.godown_name,
      sourceCoords: source,
      villageId: str(a.village_id),
      destinationName: a.village_name,
      destinationCoords: target,
      geofenceMeters: a.geofence_meters,
      currentCoords: truck, // where the vehicle is now
      locationAt: a.location_at,
      routeWaypoints: [source, target],
      routeProgress: Math.max(0, Math.min(1, progress)),
      kits,
      kitTitle: kits.map((k) => k.title).join(', '),
      batchCode: kits.map((k) => k.batchCode).join(', '),
      kitSummary: kits.map((k) => `${k.quantity} ${k.title}`).join(' + '),
      dispatchedQty: a.quantity,
      receivedQty: a.received_quantity,
      sealNumber: a.seal_number,
      handoverOtp: a.nm_otp || (a.received_at ? 'Verified' : null),
      truckId: str(a.vehicle_id),
      truckReg: a.vehicle_number,
      truckType: a.vehicle_model,
      driverId: str(a.driver_id),
      driverName: a.driver_name,
      driverDl: a.driver_dl || '',
      coordinatorId: str(a.nm_id),
      coordinatorName: a.nm_name,
      status: deliveryStatus(a),
      cancelReason: a.cancel_note || '',
      verification: {
        stage1Dispatch: {
          verified: Boolean(a.dispatched_at),
          sealNumberConfirmed: a.seal_number,
          loadingPhotoUrl: a.loading_photo,
          farFromGodownMeters: a.loading_note ? farOnly(parseInt(a.loading_note, 10), FAR_FROM_GODOWN) : null,
          verifiedBy: a.driver_name,
          timestamp: a.dispatched_at,
        },
        stage2GpsArrival: {
          verified: Boolean(a.arrived_at),
          distanceAtArrivalMeters: a.arrival_note ? parseInt(a.arrival_note, 10) : null,
          timestamp: a.arrived_at,
        },
        stage3Handover: {
          verified: Boolean(a.received_at),
          receivedQty: a.received_quantity,
          hasMismatch: a.assign_status === 'FLAGGED',
          remarks: a.remarks || '',
          resolutionNotes: a.resolution_notes || '',
          podPhotoUrl: a.received_photo,
          verifiedBy: a.nm_name,
          timestamp: a.received_at,
        },
        stage4Beneficiary: {
          verified: a.distributed_quantity > 0,
          distributedCount: a.distributed_quantity,
        },
        stage5AdminAudit: {
          locked: Boolean(a.locked_at),
          certificateId: a.certificate_no,
          approvedBy: a.locked_by_name,
          approvedAt: a.locked_at,
        },
      },
      auditTrail: [],
    };
  });
}

// ---------- Screens -> backend ----------
export const fromUser = (f) => clean({
  full_name: f.fullName, email: f.email, mobile: f.mobile, role: roleCode(f.role), password: f.password,
  dl_number: f.role === 'Driver' ? f.dlNumber : '', dl_expiry: f.role === 'Driver' ? ddmmyyyyToIsoDate(f.dlExpiry) : '',
});
export const fromTruck = (f) => clean({
  vehicle_number: f.regNumber, vehicle_model: f.truckType, capacity: f.maxKits, fuel_type: f.fuelType,
  vendor_id: f.vendorId,
});
export const fromGodown = (f) => clean({
  godown_name: f.name, address: f.address, taluka: f.taluka, district: f.district, pincode: f.pincode, latitude: f.latitude, longitude: f.longitude,
});
export const fromVillage = (f) => clean({
  village_name: f.name, taluka: f.taluka, district: f.district, pincode: f.pincode, latitude: f.latitude, longitude: f.longitude,
});
export const fromKit = (f) => clean({
  kit_title: f.title, batch_code: f.batchCode, description: f.description, total_quantity: f.totalQuantity, godown_id: f.godownId,
});
export const fromBeneficiary = (f) => clean({
  full_name: f.fullName, mobile: f.mobile, aadhaar: f.aadhaar, village_id: f.villageId, nm_id: f.coordinatorId,
  taluka: f.taluka, district: f.district, pincode: f.pincode,
});
