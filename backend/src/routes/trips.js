// A trip = one vehicle + one driver + many stops. Each stop is one NM coordinator with their own kits.
import { Router } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { pool, tx } from '../db.js';
import { ADMINS, allow, makeTrackingToken } from '../middleware/auth.js';
import { geoTagPhoto, savePhoto, uploadPhoto } from '../services/photo.js';
import { ApiError, addLog, distanceMeters, id, latitude, longitude, paramId, quantity, text, todayInIndia } from '../utils.js';
import { sendOtp } from '../services/otp.js';
import { autoArrive, listAssignments } from './assignments.js';
import { USED_STOCK } from './masters.js';

const router = Router();
const TRIP_SQL = `SELECT t.*, g.godown_name, g.latitude AS godown_latitude, g.longitude AS godown_longitude,
    v.vehicle_number, v.vehicle_model, d.full_name AS driver_name, d.mobile AS driver_mobile
  FROM trip_master t JOIN godown_master g USING (godown_id)
  JOIN vehicle_master v USING (vehicle_id) JOIN user_master d ON d.user_id = t.driver_id`;

async function getTrips(user, tripId = null) {
  const { rows } = await pool.query(
    `${TRIP_SQL} WHERE ($1::int IS NULL OR t.trip_id = $1) AND ($2::int IS NULL OR t.driver_id = $2) ORDER BY t.trip_id DESC`,
    [tripId, user.role === 'DRIVER' ? user.user_id : null]);
  const lots = await listAssignments(user, { tripId });
  return rows.map((trip) => ({ ...trip, assignments: lots.filter((a) => a.trip_id === trip.trip_id) }));
}

const STATUS_WORDS = { CREATED: 'has not started yet', IN_TRANSIT: 'is already on the road', COMPLETED: 'is finished', CANCELLED: 'is cancelled' };
const showDate = (isoDate) => isoDate.split('-').reverse().join('-');

// Stops are always locked before their trip, so two requests never block each other
const lockStops = (db, tripId) => db.query('SELECT 1 FROM assign_master WHERE trip_id = $1 ORDER BY assign_id FOR UPDATE', [tripId]);

async function lockTrip(db, req, ...statuses) {
  const trip = (await db.query('SELECT * FROM trip_master WHERE trip_id = $1 FOR UPDATE', [paramId(req)])).rows[0];
  if (!trip || (req.user.role === 'DRIVER' && trip.driver_id !== req.user.user_id)) throw new ApiError(404, 'Trip not found');
  if (!statuses.includes(trip.trip_status)) throw new ApiError(409, `Not possible now. This trip ${STATUS_WORDS[trip.trip_status]}`);
  return trip;
}

router.get('/', allow(...ADMINS, 'DRIVER'), async (req, res) => res.json(await getTrips(req.user)));

// Only where the vehicles on the road are now. Very small, because every screen asks for it every 2 seconds.
// waiting = stops that are not reached yet. When it changes, the screens load the deliveries again.
router.get('/live', async (req, res) => {
  const { user_id, role } = req.user;
  const { rows } = await pool.query(
    `SELECT t.trip_id, t.current_latitude, t.current_longitude, t.location_at,
       (SELECT count(*)::int FROM assign_master a WHERE a.trip_id = t.trip_id AND a.assign_status = 'PENDING') AS waiting
     FROM trip_master t WHERE t.trip_status = 'IN_TRANSIT' AND ($1::int IS NULL OR t.driver_id = $1)
       AND ($2::int IS NULL OR EXISTS (SELECT 1 FROM assign_master a WHERE a.trip_id = t.trip_id AND a.nm_id = $2)) ORDER BY t.trip_id`,
    [role === 'DRIVER' ? user_id : null, role === 'FIELD_EXECUTIVE' ? user_id : null]);
  res.json(rows);
});

// For the Android app of the driver, see routes/tracking.js
router.post('/tracking-token', allow('DRIVER'), async (req, res) => res.json({ token: await makeTrackingToken(req.user.user_id) }));

router.get('/:id', allow(...ADMINS, 'DRIVER'), async (req, res) => {
  const [trip] = await getTrips(req.user, paramId(req));
  if (!trip) throw new ApiError(404, 'Trip not found');
  res.json(trip);
});

// Admin creates the trip. Every stop can have many kit types, all loaded at the same godown.
router.post('/', allow(...ADMINS), async (req, res) => {
  const body = z.object({
    vehicle_id: id, driver_id: id, trip_date: z.iso.date(), seal_number: text(40).optional(),
    assignments: z.array(z.object({
      nm_id: id, village_id: id,
      kits: z.array(z.object({ kit_id: id, quantity: quantity.pipe(z.number().min(1)) })).min(1).max(20)
        .refine((kits) => new Set(kits.map((k) => k.kit_id)).size === kits.length, 'The same kit is added twice at one stop'),
    })).min(1).max(50)
      .refine((stops) => new Set(stops.map((s) => s.nm_id)).size === stops.length, 'Each stop needs a different coordinator'),
  }).parse(req.body);

  // How many of each kit the whole trip needs
  const needed = {};
  for (const line of body.assignments.flatMap((a) => a.kits)) needed[line.kit_id] = (needed[line.kit_id] || 0) + line.quantity;
  const kitIds = Object.keys(needed).map(Number);
  const total = Object.values(needed).reduce((sum, n) => sum + n, 0);

  const tripId = await tx(async (db) => {
    // Rows are locked so two admins cannot use the same stock, vehicle or driver
    const lock = async (table, key, value, extra = '') =>
      (await db.query(`SELECT * FROM ${table} WHERE ${key} = $1 AND is_active ${extra} FOR UPDATE`, [value])).rows[0];
    const kits = (await db.query(
      'SELECT * FROM kit_master WHERE kit_id = ANY($1::int[]) AND is_active ORDER BY kit_id FOR UPDATE', [kitIds])).rows;
    const vehicle = await lock('vehicle_master', 'vehicle_id', body.vehicle_id);
    const driver = await lock('user_master', 'user_id', body.driver_id, "AND role = 'DRIVER'");
    if (kits.length !== kitIds.length || !vehicle || !driver) throw new ApiError(400, 'Select an active kit, vehicle and driver');
    if (body.trip_date < todayInIndia()) throw new ApiError(400, 'The trip date is in the past');
    if (driver.dl_expiry && driver.dl_expiry < body.trip_date) throw new ApiError(400, `The driving licence of ${driver.full_name} ends on ${showDate(driver.dl_expiry)}. Renew it or select another driver`);

    if (kits.some((k) => k.godown_id !== kits[0].godown_id)) throw new ApiError(400, 'All kits of one trip must be from the same godown');
    const stock = await db.query(`SELECT kit_id, total_quantity - ${USED_STOCK} AS available FROM kit_master t WHERE kit_id = ANY($1::int[])`, [kitIds]);
    for (const { kit_id, available } of stock.rows) {
      const { kit_title } = kits.find((k) => k.kit_id === kit_id);
      if (needed[kit_id] > available) throw new ApiError(409, `${kit_title}: only ${available} kits are available`);
    }
    if (total > vehicle.capacity) throw new ApiError(400, `Vehicle can carry only ${vehicle.capacity} kits`);
    const busy = (await db.query(
      `SELECT vehicle_id FROM trip_master WHERE trip_status IN ('CREATED','IN_TRANSIT') AND (vehicle_id = $1 OR driver_id = $2)`,
      [vehicle.vehicle_id, driver.user_id])).rows[0];
    if (busy) throw new ApiError(409, `${busy.vehicle_id === vehicle.vehicle_id ? 'Vehicle' : 'Driver'} is already on another trip`);

    const seal = body.seal_number?.toUpperCase() || `SEAL-${crypto.randomInt(100000, 1000000)}`;
    const trip = (await db.query(
      `INSERT INTO trip_master (godown_id, vehicle_id, driver_id, trip_date, seal_number, created_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING trip_id`,
      [kits[0].godown_id, vehicle.vehicle_id, driver.user_id, body.trip_date, seal, req.user.user_id])).rows[0];
    for (const a of body.assignments) {
      const valid = await db.query(
        `SELECT 1 FROM user_master u, village_master v WHERE u.user_id = $1 AND u.role = 'FIELD_EXECUTIVE' AND u.is_active
         AND v.village_id = $2 AND v.is_active`, [a.nm_id, a.village_id]);
      if (!valid.rowCount) throw new ApiError(400, 'Select an active coordinator and village');
      const { assign_id } = (await db.query(
        'INSERT INTO assign_master (trip_id, nm_id, village_id, quantity) VALUES ($1,$2,$3,$4) RETURNING assign_id',
        [trip.trip_id, a.nm_id, a.village_id, a.kits.reduce((sum, k) => sum + k.quantity, 0)])).rows[0];
      for (const k of a.kits) {
        await db.query('INSERT INTO assign_kit_master (assign_id, kit_id, quantity) VALUES ($1,$2,$3)', [assign_id, k.kit_id, k.quantity]);
      }
    }
    await addLog(db, req.user.user_id, 'TRIP_CREATED', { tripId: trip.trip_id, details: `${body.assignments.length} stops, ${total} kits, seal ${seal}` });
    return trip.trip_id;
  });
  res.status(201).json((await getTrips(req.user, tripId))[0]);
});

// Before the vehicle leaves: the whole trip is cancelled. On the road, for example after a breakdown: every stop that
// has not received its kits is cancelled, and stops that did receive them stay as they are.
router.post('/:id/cancel', allow(...ADMINS), async (req, res) => {
  const { reason } = z.object({ reason: text(300).optional() }).parse(req.body ?? {});
  await tx(async (db) => {
    await lockStops(db, paramId(req));
    const trip = await lockTrip(db, req, 'CREATED', 'IN_TRANSIT');
    if (trip.trip_status === 'IN_TRANSIT' && !reason) throw new ApiError(400, 'Write why the trip is stopped');
    const NOT_RECEIVED = "assign_status IN ('PENDING','ARRIVED')";
    await db.query(`UPDATE assign_master SET nm_otp = NULL WHERE trip_id = $1 AND ${NOT_RECEIVED}`, [trip.trip_id]);
    const received = await db.query(`SELECT 1 FROM assign_master WHERE trip_id = $1 AND NOT ${NOT_RECEIVED} LIMIT 1`, [trip.trip_id]);
    let cancelledId = trip.trip_id;
    if (received.rowCount) {
      // The stops without kits move to a cancelled copy of the trip. The rest of the trip is then finished.
      cancelledId = (await db.query(
        `INSERT INTO trip_master (godown_id, vehicle_id, driver_id, trip_date, seal_number, trip_status, loading_photo,
           current_latitude, current_longitude, location_at, dispatched_at, created_by, created_at)
         SELECT godown_id, vehicle_id, driver_id, trip_date, seal_number, 'CANCELLED', loading_photo,
           current_latitude, current_longitude, location_at, dispatched_at, created_by, created_at
         FROM trip_master WHERE trip_id = $1 RETURNING trip_id`, [trip.trip_id])).rows[0].trip_id;
      await db.query(`UPDATE assign_master SET trip_id = $2 WHERE trip_id = $1 AND ${NOT_RECEIVED}`, [trip.trip_id, cancelledId]);
      await db.query("UPDATE trip_master SET trip_status = 'COMPLETED' WHERE trip_id = $1", [trip.trip_id]);
      await addLog(db, req.user.user_id, 'TRIP_STOPPED', { tripId: trip.trip_id, details: reason });
    } else {
      await db.query("UPDATE trip_master SET trip_status = 'CANCELLED' WHERE trip_id = $1", [trip.trip_id]);
    }
    await addLog(db, req.user.user_id, 'TRIP_CANCELLED', { tripId: cancelledId, details: reason });
  });
  res.json({ message: 'Trip cancelled' });
});

// Stage 1: driver checks the seal, takes the loading photo and leaves
router.post('/:id/dispatch', allow('DRIVER'), uploadPhoto, async (req, res) => {
  const body = z.object({ seal_number: text(40), latitude, longitude }).parse(req.body);
  const photo = await geoTagPhoto(req.file, { title: 'NAAM - Godown loading', place: `Trip ${paramId(req)}`, ...body });
  const arrived = await tx(async (db) => {
    await lockStops(db, paramId(req));
    const trip = await lockTrip(db, req, 'CREATED');
    if (body.seal_number.toUpperCase() !== trip.seal_number) throw new ApiError(400, 'Seal number does not match');
    await db.query(
      `UPDATE trip_master SET trip_status = 'IN_TRANSIT', dispatched_at = now(), loading_photo = $2,
         current_latitude = $3, current_longitude = $4, location_at = now() WHERE trip_id = $1`,
      [trip.trip_id, await savePhoto(photo), body.latitude, body.longitude]);
    // The distance is saved, so an admin can see when the loading photo was taken far from the godown
    const godown = (await db.query('SELECT latitude, longitude FROM godown_master WHERE godown_id = $1', [trip.godown_id])).rows[0];
    const away = distanceMeters(body.latitude, body.longitude, godown.latitude, godown.longitude);
    await addLog(db, req.user.user_id, 'DISPATCHED', { tripId: trip.trip_id, details: `${away} m from godown` });
    return autoArrive(db, req.user, trip.trip_id, body); // a stop can be right next to the godown
  });
  for (const stop of arrived) await sendOtp(req.user.mobile, stop.code, `Kit handover at ${stop.village_name}`);
  res.json((await getTrips(req.user, paramId(req)))[0]);
});

// The driver's phone sends its GPS position here. It moves the vehicle on the live map
// and marks the stops that the vehicle has reached.
export const position = z.object({ latitude, longitude });
export async function moveVehicle(req, body) {
  const arrived = await tx(async (db) => {
    const stops = await autoArrive(db, req.user, paramId(req), body); // stops are locked before the trip, as everywhere
    const trip = await lockTrip(db, req, 'IN_TRANSIT');
    // After the last stop is reached the vehicle stays there. Later GPS (the way home) must not move it away.
    const waiting = await db.query("SELECT 1 FROM assign_master WHERE trip_id = $1 AND assign_status = 'PENDING' LIMIT 1", [trip.trip_id]);
    if (!stops.length && !waiting.rowCount) return stops;
    await db.query('UPDATE trip_master SET current_latitude = $2, current_longitude = $3, location_at = now() WHERE trip_id = $1',
      [trip.trip_id, body.latitude, body.longitude]);
    return stops;
  });
  for (const stop of arrived) await sendOtp(req.user.mobile, stop.code, `Kit handover at ${stop.village_name}`);
  return arrived.map(({ code, ...stop }) => stop);
}
router.post('/:id/location', allow('DRIVER'), async (req, res) => {
  res.json({ message: 'Location updated', arrived: await moveVehicle(req, position.parse(req.body)) });
});

export default router;
