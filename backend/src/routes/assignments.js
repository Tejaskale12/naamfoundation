// An assignment = one stop of a trip: the kits (of one or many types) for one NM coordinator.
import { Router } from 'express';
import { z } from 'zod';
import { pool, tx } from '../db.js';
import { ADMINS, allow } from '../middleware/auth.js';
import { createOtp, sendOtp } from '../services/otp.js';
import { geoTagPhoto, savePhoto, uploadPhoto } from '../services/photo.js';
import { ApiError, addLog, distanceMeters, id, latitude, longitude, otp, paramId, quantity, text } from '../utils.js';

const router = Router();
const MAX_OTP_TRIES = 5;
const STATUS_WORDS = {
  PENDING: 'has not reached the village yet', ARRIVED: 'is waiting for the OTP', RECEIVED: 'is already received',
  FLAGGED: 'is on hold until an admin checks the quantity', COMPLETED: 'is locked by the admin',
};

const ASSIGN_SQL = `SELECT a.*, t.driver_id, t.trip_status, t.trip_date, t.seal_number, t.loading_photo, t.dispatched_at,
    t.current_latitude, t.current_longitude, t.location_at, v.village_name,
    v.latitude AS village_latitude, v.longitude AS village_longitude, v.geofence_meters,
    t.vehicle_id, t.created_at, vh.vehicle_model, d.dl_number AS driver_dl,
    g.godown_id, g.godown_name, g.latitude AS godown_latitude, g.longitude AS godown_longitude, lk.full_name AS locked_by_name,
    (SELECT l.details FROM audit_log l WHERE l.assign_id = a.assign_id AND l.action = 'ARRIVED' ORDER BY l.log_id DESC LIMIT 1) AS arrival_note,
    (SELECT l.details FROM audit_log l WHERE l.trip_id = a.trip_id AND l.action = 'DISPATCHED' ORDER BY l.log_id DESC LIMIT 1) AS loading_note,
    (SELECT l.details FROM audit_log l WHERE l.trip_id = a.trip_id AND l.action = 'TRIP_CANCELLED' ORDER BY l.log_id DESC LIMIT 1) AS cancel_note,
    n.full_name AS nm_name, n.mobile AS nm_mobile, d.full_name AS driver_name, d.mobile AS driver_mobile, vh.vehicle_number,
    (SELECT count(*)::int FROM assign_master o WHERE o.trip_id = a.trip_id AND o.assign_id <= a.assign_id) AS stop_number,
    (SELECT count(*)::int FROM assign_master o WHERE o.trip_id = a.trip_id) AS stop_count,
    (SELECT count(*)::int FROM distribution_master x WHERE x.assign_id = a.assign_id) AS distributed_quantity,
    (SELECT json_agg(json_build_object('kit_id', k.kit_id, 'kit_title', k.kit_title, 'batch_code', k.batch_code, 'description', k.description,
        'quantity', ak.quantity, 'received_quantity', ak.received_quantity,
        'distributed_quantity', (SELECT count(*) FROM distribution_master x WHERE x.assign_id = a.assign_id AND x.kit_id = k.kit_id)) ORDER BY ak.assign_kit_id)
      FROM assign_kit_master ak JOIN kit_master k USING (kit_id) WHERE ak.assign_id = a.assign_id) AS kits
  FROM assign_master a JOIN trip_master t USING (trip_id) JOIN village_master v USING (village_id)
  JOIN vehicle_master vh USING (vehicle_id) JOIN user_master n ON n.user_id = a.nm_id JOIN user_master d ON d.user_id = t.driver_id
  JOIN godown_master g ON g.godown_id = t.godown_id LEFT JOIN user_master lk ON lk.user_id = a.locked_by`;

// Photo forms can only carry text, so lists are sent as JSON text
const jsonList = (item) => z.string().transform((value, ctx) => {
  try { return JSON.parse(value); } catch { ctx.addIssue({ code: 'custom', message: 'Wrong format' }); return z.NEVER; }
}).pipe(z.array(item).min(1).max(20));

// The coordinator must get the OTP from the driver, so it is never sent to them
function hideOtp(row, user) {
  if (user.role !== 'FIELD_EXECUTIVE') return row;
  const { nm_otp, ...rest } = row;
  return rest;
}

export async function listAssignments(user, { tripId = null, assignId = null } = {}) {
  const { rows } = await pool.query(
    `${ASSIGN_SQL} WHERE ($1::int IS NULL OR a.trip_id = $1) AND ($2::int IS NULL OR a.assign_id = $2)
       AND ($3::int IS NULL OR t.driver_id = $3) AND ($4::int IS NULL OR (a.nm_id = $4 AND t.trip_status <> 'CANCELLED'))
     ORDER BY a.assign_id DESC`,
    [tripId, assignId, user.role === 'DRIVER' ? user.user_id : null, user.role === 'FIELD_EXECUTIVE' ? user.user_id : null]);
  return rows.map((row) => hideOtp(row, user));
}

async function getAssignment(req) {
  const [row] = await listAssignments(req.user, { assignId: paramId(req) });
  if (!row) throw new ApiError(404, 'Assignment not found');
  return row;
}

// Locks the assignment until the change is saved, and checks its owner and status
async function lockAssignment(db, req, ...statuses) {
  const row = (await db.query(`${ASSIGN_SQL} WHERE a.assign_id = $1 FOR UPDATE OF a`, [paramId(req)])).rows[0];
  const { role, user_id } = req.user;
  const mine = row && (ADMINS.includes(role) || (role === 'DRIVER' ? row.driver_id : row.nm_id) === user_id);
  if (!mine) throw new ApiError(404, 'Assignment not found');
  if (row.trip_status === 'CANCELLED') throw new ApiError(409, 'This trip is cancelled');
  if (!statuses.includes(row.assign_status)) throw new ApiError(409, `Not possible now. This delivery ${STATUS_WORDS[row.assign_status]}`);
  return row;
}

// The vehicle is inside the village area: save the arrival and a new OTP for the driver
async function saveArrival(db, user, a, code, away) {
  await db.query(
    `UPDATE assign_master SET assign_status = 'ARRIVED', nm_otp = $2, otp_attempts = 0, arrived_at = COALESCE(arrived_at, now())
     WHERE assign_id = $1`, [a.assign_id, code]);
  await addLog(db, user.user_id, 'ARRIVED', { tripId: a.trip_id, assignId: a.assign_id, details: `${away} m from village` });
}

// Called for every known position of the vehicle: GPS, the arrive button and the start of the trip. Every waiting stop that is now inside its
// village area is marked as arrived, so the driver does not have to open the right stop first.
export async function autoArrive(db, user, tripId, position) {
  const { rows } = await db.query(
    `SELECT a.assign_id, a.trip_id, v.village_name, v.latitude, v.longitude, v.geofence_meters
     FROM assign_master a JOIN trip_master t USING (trip_id) JOIN village_master v USING (village_id)
     WHERE a.trip_id = $1 AND t.driver_id = $2 AND t.trip_status = 'IN_TRANSIT' AND a.assign_status = 'PENDING'
     ORDER BY a.assign_id FOR UPDATE OF a`, [tripId, user.user_id]);
  const arrived = [];
  for (const a of rows) {
    const away = distanceMeters(position.latitude, position.longitude, a.latitude, a.longitude);
    if (away > a.geofence_meters) continue;
    const code = createOtp();
    await saveArrival(db, user, a, code, away);
    arrived.push({ assign_id: a.assign_id, village_name: a.village_name, code });
  }
  return arrived;
}

router.get('/', async (req, res) => res.json(await listAssignments(req.user)));

router.get('/:id', async (req, res) => {
  const assignment = await getAssignment(req);
  const [given, logs] = await Promise.all([
    pool.query(
      `SELECT x.*, b.full_name AS beneficiary_name, 'XXXX-XXXX-' || b.aadhaar_last4 AS aadhaar
       FROM distribution_master x JOIN beneficiary_master b USING (beneficiary_id) WHERE x.assign_id = $1 ORDER BY 1 DESC`,
      [assignment.assign_id]),
    pool.query(
      `SELECT l.log_id, l.action, l.details, l.created_at, u.full_name, u.role FROM audit_log l LEFT JOIN user_master u USING (user_id)
       WHERE l.assign_id = $1 OR (l.trip_id = $2 AND l.assign_id IS NULL) ORDER BY l.log_id`,
      [assignment.assign_id, assignment.trip_id]),
  ]);
  // Drivers do not need beneficiary details
  if (req.user.role === 'DRIVER') return res.json(assignment);
  res.json({ ...assignment, distributions: given.rows, audit_log: logs.rows });
});

// Stage 2 by hand: normally GPS does this (autoArrive). Call again for a new OTP.
router.post('/:id/arrive', allow('DRIVER'), async (req, res) => {
  const body = z.object({ latitude, longitude }).parse(req.body);
  const code = createOtp();
  const others = await tx(async (db) => {
    // All stops of the trip are locked in the same order as for GPS, so the two never block each other
    await db.query(`SELECT 1 FROM assign_master WHERE trip_id = (SELECT trip_id FROM assign_master WHERE assign_id = $1)
      ORDER BY assign_id FOR UPDATE`, [paramId(req)]);
    const a = await lockAssignment(db, req, 'PENDING', 'ARRIVED');
    if (a.trip_status !== 'IN_TRANSIT') throw new ApiError(409, 'Dispatch the trip first');
    const away = distanceMeters(body.latitude, body.longitude, a.village_latitude, a.village_longitude);
    if (away > a.geofence_meters) throw new ApiError(400, `You are ${away} m away. Come within ${a.geofence_meters} m of the village`);
    await saveArrival(db, req.user, a, code, away);
    await db.query('UPDATE trip_master SET current_latitude = $2, current_longitude = $3, location_at = now() WHERE trip_id = $1',
      [a.trip_id, body.latitude, body.longitude]);
    return autoArrive(db, req.user, a.trip_id, body); // other coordinators at the same place get their OTP too
  });
  await sendOtp(req.user.mobile, code, 'Kit handover');
  for (const stop of others) await sendOtp(req.user.mobile, stop.code, `Kit handover at ${stop.village_name}`);
  res.json(await getAssignment(req)); // includes nm_otp for the driver to tell the coordinator
});

// Stage 3: coordinator enters the driver's OTP, counts every kit type and takes one photo
router.post('/:id/handover', allow('FIELD_EXECUTIVE'), uploadPhoto, async (req, res) => {
  const body = z.object({ otp, kits: jsonList(z.object({ kit_id: id, received_quantity: quantity })), remarks: z.string().trim().max(500).optional(), latitude, longitude }).parse(req.body);
  const { village_name } = await getAssignment(req);
  const photo = await geoTagPhoto(req.file, { title: 'NAAM - Kits received', place: village_name, ...body });

  const wrongOtp = await tx(async (db) => {
    const a = await lockAssignment(db, req, 'ARRIVED');
    if (a.otp_attempts >= MAX_OTP_TRIES) throw new ApiError(429, 'Too many wrong OTPs. Ask the driver to create a new OTP');
    if (body.otp !== a.nm_otp) {
      await db.query('UPDATE assign_master SET otp_attempts = otp_attempts + 1 WHERE assign_id = $1', [a.assign_id]);
      return true; // returned, not thrown, so the wrong try is saved
    }
    if (body.kits.length !== a.kits.length) throw new ApiError(400, 'Enter the received quantity of every kit');
    const counted = a.kits.map((k) => {
      const received = body.kits.find((b) => b.kit_id === k.kit_id)?.received_quantity;
      if (received === undefined) throw new ApiError(400, `Enter the received quantity of ${k.kit_title}`);
      if (received > k.quantity) throw new ApiError(400, `${k.kit_title}: only ${k.quantity} kits were sent`);
      return { ...k, received };
    });
    const total = counted.reduce((sum, k) => sum + k.received, 0);
    const short = total < a.quantity;
    if (short && !body.remarks) throw new ApiError(400, 'Remarks are required when kits are missing or damaged');
    for (const k of counted) {
      await db.query('UPDATE assign_kit_master SET received_quantity = $3 WHERE assign_id = $1 AND kit_id = $2', [a.assign_id, k.kit_id, k.received]);
    }
    await db.query(
      `UPDATE assign_master SET assign_status = $2, received_quantity = $3, remarks = $4, received_photo = $5,
         received_at = now(), nm_otp = NULL WHERE assign_id = $1`,
      [a.assign_id, short ? 'FLAGGED' : 'RECEIVED', total, body.remarks || null, await savePhoto(photo)]);
    // The trip ends when every coordinator has received their kits
    await db.query('SELECT 1 FROM trip_master WHERE trip_id = $1 FOR UPDATE', [a.trip_id]);
    await db.query(
      `UPDATE trip_master SET trip_status = 'COMPLETED' WHERE trip_id = $1
       AND NOT EXISTS (SELECT 1 FROM assign_master WHERE trip_id = $1 AND assign_status IN ('PENDING','ARRIVED'))`, [a.trip_id]);
    await addLog(db, req.user.user_id, short ? 'RECEIVED_WITH_MISMATCH' : 'RECEIVED',
      { tripId: a.trip_id, assignId: a.assign_id, details: counted.map((k) => `${k.kit_title}: ${k.received} of ${k.quantity}`).join(', ') });
    return false;
  });
  if (wrongOtp) throw new ApiError(400, 'Wrong OTP');
  res.json(await getAssignment(req));
});

// Admin clears a quantity mismatch
router.post('/:id/resolve', allow(...ADMINS), async (req, res) => {
  const { notes } = z.object({ notes: text(500) }).parse(req.body);
  await tx(async (db) => {
    const a = await lockAssignment(db, req, 'FLAGGED');
    await db.query("UPDATE assign_master SET assign_status = 'RECEIVED', resolution_notes = $2 WHERE assign_id = $1", [a.assign_id, notes]);
    await addLog(db, req.user.user_id, 'MISMATCH_RESOLVED', { tripId: a.trip_id, assignId: a.assign_id, details: notes });
  });
  res.json(await getAssignment(req));
});

// Finds the person, and the kits of this stop that they can still get (one per batch)
async function checkBeneficiary(db, a, beneficiaryId) {
  const person = (await db.query(
    'SELECT * FROM beneficiary_master WHERE beneficiary_id = $1 AND nm_id = $2 AND is_active', [beneficiaryId, a.nm_id])).rows[0];
  if (!person) throw new ApiError(404, 'Beneficiary is not in your list');
  const had = (await db.query('SELECT kit_id, kit_serial FROM distribution_master WHERE beneficiary_id = $1 AND kit_id = ANY($2::int[])',
    [beneficiaryId, a.kits.map((k) => k.kit_id)])).rows;
  const left = a.kits.filter((k) => k.received_quantity > k.distributed_quantity);
  const canGet = left.filter((k) => !had.some((h) => h.kit_id === k.kit_id));
  if (!left.length) throw new ApiError(409, 'All kits are already given');
  if (!canGet.length) throw new ApiError(409, `Already received kit ${had.map((h) => h.kit_serial).join(', ')}`);
  return { person, canGet, had };
}

// People get the kits that came for their own village first. Finds the coordinator's
// delivery for the person's village, if it still has a kit for them and they are now served from another village's delivery.
async function findOwnVillageDelivery(db, a, person) {
  if (person.village_id === a.village_id) return null;
  return (await db.query(
    `SELECT o.assign_id, v.village_name FROM assign_master o JOIN village_master v USING (village_id) JOIN assign_kit_master ak USING (assign_id)
     WHERE o.nm_id = $1 AND o.village_id = $2 AND o.assign_status = 'RECEIVED'
       AND ak.received_quantity > (SELECT count(*) FROM distribution_master x WHERE x.assign_id = o.assign_id AND x.kit_id = ak.kit_id)
       AND NOT EXISTS (SELECT 1 FROM distribution_master x WHERE x.beneficiary_id = $3 AND x.kit_id = ak.kit_id)
     ORDER BY o.received_at DESC LIMIT 1`, [a.nm_id, person.village_id, person.beneficiary_id])).rows[0];
}

// Stage 4a: send an OTP to the beneficiary. other_village = the coordinator has confirmed to use another village's kits.
router.post('/:id/send-otp', allow('FIELD_EXECUTIVE'), async (req, res) => {
  const { beneficiary_id, other_village } = z.object({ beneficiary_id: id, other_village: z.boolean().optional() }).parse(req.body);
  const code = createOtp();
  const person = await tx(async (db) => {
    const a = await lockAssignment(db, req, 'RECEIVED');
    const { person: found } = await checkBeneficiary(db, a, beneficiary_id);
    const own = other_village ? null : await findOwnVillageDelivery(db, a, found);
    if (own) {
      throw new ApiError(409, `${found.full_name} is from ${own.village_name}. Open delivery DLV-${String(own.assign_id).padStart(4, '0')} (${own.village_name}), or confirm to use the kits of ${a.village_name}`);
    }
    const recent = await db.query(
      `SELECT 1 FROM otp_master WHERE assign_id = $1 AND beneficiary_id = $2 AND created_at > now() - interval '30 seconds'`,
      [a.assign_id, beneficiary_id]);
    if (recent.rowCount) throw new ApiError(429, 'Wait 30 seconds before sending another OTP');
    await db.query(
      "INSERT INTO otp_master (assign_id, beneficiary_id, otp_code, expires_at) VALUES ($1,$2,$3, now() + interval '10 minutes')",
      [a.assign_id, beneficiary_id, code]);
    return found;
  });
  res.json({ message: `OTP sent to ******${person.mobile.slice(-4)}`, ...await sendOtp(person.mobile, code, 'Kit delivery') });
});

// Stage 4b: check the OTP, save the geotagged photo and give one or more kits
router.post('/:id/distribute', allow('FIELD_EXECUTIVE'), uploadPhoto, async (req, res) => {
  const body = z.object({ beneficiary_id: id, kit_ids: jsonList(id), otp, latitude, longitude }).parse(req.body);
  const kitIds = [...new Set(body.kit_ids)];
  const { village_name } = await getAssignment(req);
  const photo = await geoTagPhoto(req.file, { title: 'NAAM - Kit delivered', place: village_name, ...body });

  const result = await tx(async (db) => {
    // The kits are locked first, so two coordinators never get the same serial number
    await db.query('SELECT 1 FROM kit_master WHERE kit_id = ANY($1::int[]) ORDER BY kit_id FOR UPDATE', [kitIds]);
    const a = await lockAssignment(db, req, 'RECEIVED');
    const { canGet, had } = await checkBeneficiary(db, a, body.beneficiary_id);
    for (const kitId of kitIds) {
      const kit = a.kits.find((k) => k.kit_id === kitId);
      if (!kit) throw new ApiError(400, 'This kit is not part of the delivery');
      const old = had.find((h) => h.kit_id === kitId);
      if (old) throw new ApiError(409, `Already received kit ${old.kit_serial}`);
      if (!canGet.includes(kit)) throw new ApiError(409, `${kit.kit_title}: all kits are already given`);
    }
    const sent = (await db.query(
      `SELECT *, expires_at < now() AS expired FROM otp_master WHERE assign_id = $1 AND beneficiary_id = $2 ORDER BY otp_id DESC LIMIT 1`,
      [a.assign_id, body.beneficiary_id])).rows[0];
    if (!sent || sent.is_used || sent.expired) throw new ApiError(400, 'OTP expired. Send a new OTP');
    if (sent.attempts >= MAX_OTP_TRIES) throw new ApiError(429, 'Too many wrong OTPs. Send a new OTP');
    if (sent.otp_code !== body.otp) {
      await db.query('UPDATE otp_master SET attempts = attempts + 1 WHERE otp_id = $1', [sent.otp_id]);
      return null;
    }
    await db.query('UPDATE otp_master SET is_used = TRUE WHERE otp_id = $1', [sent.otp_id]);
    const photoName = await savePhoto(photo); // one photo for all kits given together
    const given = [];
    for (const kitId of kitIds) {
      const { n } = (await db.query('SELECT count(*)::int + 1 AS n FROM distribution_master WHERE kit_id = $1', [kitId])).rows[0];
      const serial = `${a.kits.find((k) => k.kit_id === kitId).batch_code}-${String(n).padStart(4, '0')}`;
      const { rows } = await db.query(
        `INSERT INTO distribution_master (assign_id, kit_id, beneficiary_id, kit_serial, photo, latitude, longitude)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [a.assign_id, kitId, body.beneficiary_id, serial, photoName, body.latitude, body.longitude]);
      given.push(rows[0]);
    }
    await addLog(db, req.user.user_id, 'KIT_GIVEN', { tripId: a.trip_id, assignId: a.assign_id, details: given.map((g) => g.kit_serial).join(', ') });
    return given;
  });
  if (!result) throw new ApiError(400, 'Wrong OTP');
  res.status(201).json(result);
});

// Stage 5: final check. After this nothing can change.
router.post('/:id/lock', allow('SUPERADMIN'), async (req, res) => {
  await tx(async (db) => {
    const a = await lockAssignment(db, req, 'RECEIVED');
    if (!a.distributed_quantity && a.received_quantity > 0) throw new ApiError(409, 'No kit has been given to a beneficiary yet');
    const certificate = `CERT-NAAM-${new Date().getFullYear()}-${String(a.assign_id).padStart(5, '0')}`;
    await db.query(
      "UPDATE assign_master SET assign_status = 'COMPLETED', certificate_no = $2, locked_by = $3, locked_at = now() WHERE assign_id = $1",
      [a.assign_id, certificate, req.user.user_id]);
    await addLog(db, req.user.user_id, 'LOCKED', { tripId: a.trip_id, assignId: a.assign_id, details: certificate });
  });
  res.json(await getAssignment(req));
});

export default router;
