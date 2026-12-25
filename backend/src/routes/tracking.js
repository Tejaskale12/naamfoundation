// The Android app of the driver sends the GPS here every 2 seconds, also with the screen off or after logout.
import { pool } from '../db.js';
import { moveVehicle, position } from './trips.js';

export async function trackDriver(req, res) {
  const body = position.parse(req.body);
  const trips = (await pool.query(
    `SELECT trip_id FROM trip_master t WHERE driver_id = $1 AND trip_status = 'IN_TRANSIT'
       AND EXISTS (SELECT 1 FROM assign_master a WHERE a.trip_id = t.trip_id AND a.assign_status = 'PENDING') ORDER BY trip_id`,
    [req.user.user_id])).rows;
  const arrived = [];
  for (const { trip_id } of trips) {
    try {
      arrived.push(...await moveVehicle({ user: req.user, params: { id: trip_id } }, body));
    } catch (error) {
      if (error.status !== 409) throw error; // the trip was stopped at this moment
    }
  }
  // Nothing left to drive to: the app stops the GPS by itself
  res.json({ active: trips.length > 0, arrived });
}
