// List, add, update, activate / deactivate and delete for every master table.
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, tx } from '../db.js';
import { ADMINS, allow } from '../middleware/auth.js';
import { linkBeneficiaries } from '../services/linkBeneficiaries.js';
import { ApiError, addLog, hashAadhaar, id, latitude, longitude, mobile, paramId, quantity, text } from '../utils.js';

const LOGIN_ROLES = ['SUPERADMIN', 'SUBADMIN', 'DRIVER', 'FIELD_EXECUTIVE'];
const date = z.iso.date();
const upper = (max) => text(max).transform((v) => v.toUpperCase());

// Stops, for example, a coordinator being saved as a vendor
async function mustBeRole(db, userId, role, label) {
  if (userId == null) return;
  const { rows } = await db.query('SELECT 1 FROM user_master WHERE user_id = $1 AND role = $2 AND is_active', [userId, role]);
  if (!rows[0]) throw new ApiError(400, `Select an active ${label}`);
}

// A driver or coordinator with open trips must finish them first, or the trip gets stuck
async function mustHaveNoOpenWork(db, userId) {
  const { rowCount } = await db.query(
    `SELECT 1 FROM trip_master t JOIN assign_master a USING (trip_id)
     WHERE (t.driver_id = $1 AND t.trip_status IN ('CREATED','IN_TRANSIT'))
        OR (a.nm_id = $1 AND t.trip_status <> 'CANCELLED' AND a.assign_status <> 'COMPLETED') LIMIT 1`, [userId]);
  if (rowCount) throw new ApiError(409, 'This user has unfinished deliveries. Finish or cancel them first');
}

// Things that a running or planned trip uses cannot be deactivated or moved
const OPEN_TRIP = "tr.trip_status IN ('CREATED','IN_TRANSIT')";
async function mustBeFree(db, sql, rowId, message) {
  const { rowCount } = await db.query(`${sql} LIMIT 1`, [rowId]);
  if (rowCount) throw new ApiError(409, message);
}

// What the user reads when other records still need the one that must be deleted
const USED_BY = {
  user_master: 'users', vehicle_master: 'vehicles', kit_master: 'kit batches', beneficiary_master: 'beneficiaries', trip_master: 'trips',
  assign_master: 'trips', assign_kit_master: 'trips', otp_master: 'kits given', distribution_master: 'kits given', audit_log: 'the activity history',
};

const gzip = promisify(zlib.gzip);

// checkFree throws when the record is in use, so it cannot be deactivated now.
// version: SQL of a value that changes with the list. For a long list: the screens ask again and again, and get it only after a change.
// after runs when a record was added or changed.
function masterRouter({ table, key, schema, select, version, readRoles, where, checkFree, after, prepare = async (row) => row }) {
  const router = Router();
  const list = select || `SELECT t.* FROM ${table} t`;
  const getOne = async (db, value) => (await db.query(`${list} WHERE t.${key} = $1`, [value])).rows[0];
  const canRead = readRoles ? [allow(...readRoles)] : [];

  router.get('/', ...canRead, async (req, res) => {
    const [filter, params] = where?.(req.user) || ['TRUE', []];
    const read = async () => (await pool.query(`${list} WHERE ${filter} ORDER BY t.${key} DESC`, params)).rows;
    if (!version) return res.json(await read());
    // The version is read first. A change in between is then sent once more, and never missed.
    const etag = `"${req.user.user_id}-${(await pool.query(`SELECT ${version} AS v`)).rows[0].v}"`;
    res.set({ ETag: etag, 'Cache-Control': 'private, no-store' });
    if (req.headers['if-none-match']?.replace(/^W\//, '') === etag) return res.status(304).end();
    const text = JSON.stringify(await read());
    res.type('json').vary('Accept-Encoding');
    if (text.length < 100000 || !req.acceptsEncodings('gzip')) return res.send(text);
    res.set('Content-Encoding', 'gzip').send(await gzip(text)); // about 10 times smaller, for phones
  });

  router.post('/', allow(...ADMINS), async (req, res) => {
    const body = schema.parse(req.body);
    res.status(201).json(await tx(async (db) => {
      const row = await prepare(body, { db, user: req.user });
      const keys = Object.keys(row);
      const { rows } = await db.query(
        `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING ${key}`,
        Object.values(row));
      await after?.(db);
      await addLog(db, req.user.user_id, 'CREATED', { details: `${table} ${rows[0][key]}` });
      return getOne(db, rows[0][key]);
    }));
  });

  router.put('/:id', allow(...ADMINS), async (req, res) => {
    const rowId = paramId(req);
    const body = schema.partial().extend({ is_active: z.boolean().optional() }).parse(req.body);
    if (body.is_active !== undefined && req.user.role !== 'SUPERADMIN') throw new ApiError(403, 'Only Superadmin can do this');
    res.json(await tx(async (db) => {
      const old = (await db.query(`SELECT * FROM ${table} WHERE ${key} = $1 FOR UPDATE`, [rowId])).rows[0];
      if (!old) throw new ApiError(404, 'Record not found');
      if (body.is_active === false) await checkFree?.(db, rowId);
      const row = await prepare(body, { db, user: req.user, old });
      const keys = Object.keys(row);
      if (!keys.length) throw new ApiError(400, 'Nothing to update');
      await db.query(`UPDATE ${table} SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE ${key} = $1`,
        [rowId, ...Object.values(row)]);
      await after?.(db);
      await addLog(db, req.user.user_id, 'UPDATED', { details: `${table} ${rowId}` });
      return getOne(db, rowId);
    }));
  });

  // Erases a record for ever. The database refuses this when another record uses it, so old trips keep their history.
  // Such a record can only be deactivated (PUT with is_active: false).
  router.delete('/:id', allow('SUPERADMIN'), async (req, res) => {
    const rowId = paramId(req);
    if (table === 'user_master' && rowId === req.user.user_id) throw new ApiError(400, 'You cannot delete your own account');
    await tx(async (db) => {
      const { rowCount } = await db.query(`DELETE FROM ${table} WHERE ${key} = $1`, [rowId]).catch((error) => {
        if (!['23503', '23001'].includes(error.code)) throw error;
        throw new ApiError(409, `This cannot be deleted because it is used in ${USED_BY[error.table] || 'other records'}. Deactivate it instead`);
      });
      if (!rowCount) throw new ApiError(404, 'Record not found');
      await addLog(db, req.user.user_id, 'DELETED', { details: `${table} ${rowId}` });
    });
    res.json({ message: 'Deleted' });
  });
  return router;
}

export const users = masterRouter({
  table: 'user_master', key: 'user_id', readRoles: ADMINS, checkFree: mustHaveNoOpenWork, after: linkBeneficiaries,
  select: 'SELECT t.user_id, t.full_name, t.email, t.mobile, t.role, t.dl_number, t.dl_expiry, t.is_active, t.created_at FROM user_master t',
  schema: z.object({
    full_name: text(), mobile, email: z.email().max(150).transform((v) => v.toLowerCase()).nullish(),
    role: z.enum([...LOGIN_ROLES, 'VENDOR']), password: z.string().min(8).max(72).optional(),
    dl_number: upper(30).optional(), dl_expiry: date.nullish(),
  }),
  async prepare({ password, ...row }, { db, user, old }) {
    const role = row.role || old.role;
    if (user.role !== 'SUPERADMIN' && [role, old?.role].some((r) => ADMINS.includes(r))) {
      throw new ApiError(403, 'Only Superadmin can manage admins');
    }
    if (old?.user_id === user.user_id && (role !== old.role || row.is_active === false)) {
      throw new ApiError(400, 'You cannot change your own role or deactivate yourself');
    }
    if (old && (role !== old.role || row.is_active === false)) await mustHaveNoOpenWork(db, old.user_id);
    if (role === 'DRIVER' && !(row.dl_number || old?.dl_number)) throw new ApiError(400, 'Driver licence number is required');
    if (role !== 'VENDOR' && !password && !old?.password_hash) throw new ApiError(400, 'Password is required (minimum 8 characters)');
    if (password) row.password_hash = await bcrypt.hash(password, 10);
    return row;
  },
});

export const vehicles = masterRouter({
  table: 'vehicle_master', key: 'vehicle_id', readRoles: ADMINS,
  checkFree: (db, rowId) => mustBeFree(db, `SELECT 1 FROM trip_master tr WHERE tr.vehicle_id = $1 AND ${OPEN_TRIP}`, rowId,
    'This vehicle is on a trip. Finish or cancel the trip first'),
  select: `SELECT t.*, v.full_name AS vendor_name, NOT EXISTS (SELECT 1 FROM trip_master tr
             WHERE tr.vehicle_id = t.vehicle_id AND tr.trip_status IN ('CREATED','IN_TRANSIT')) AS is_available
           FROM vehicle_master t LEFT JOIN user_master v ON v.user_id = t.vendor_id`,
  schema: z.object({
    vendor_id: id.nullish(), vehicle_model: text(80), vehicle_number: upper(20).transform((v) => v.replace(/[\s-]/g, '')),
    capacity: quantity.pipe(z.number().min(1)), fuel_type: text(20),
  }),
  async prepare(row, { db }) {
    await mustBeRole(db, row.vendor_id, 'VENDOR', 'vendor');
    return row;
  },
});

// Shared by godowns, villages and beneficiaries
const addressParts = {
  taluka: text(80).nullish(), district: text(80).nullish(),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'must be 6 digits').nullish(),
};

export const godowns = masterRouter({
  table: 'godown_master', key: 'godown_id',
  async checkFree(db, rowId) {
    await mustBeFree(db, `SELECT 1 FROM trip_master tr WHERE tr.godown_id = $1 AND ${OPEN_TRIP}`, rowId,
      'A trip from this godown is not finished. Finish or cancel the trip first');
    await mustBeFree(db, 'SELECT 1 FROM kit_master WHERE godown_id = $1 AND is_active', rowId,
      'This godown still has kit batches. Move them to another godown or deactivate them first');
  },
  schema: z.object({ godown_name: text(), address: text(500).nullish(), ...addressParts, latitude, longitude }),
});

export const villages = masterRouter({
  table: 'village_master', key: 'village_id', after: linkBeneficiaries,
  checkFree: (db, rowId) => mustBeFree(db, `SELECT 1 FROM assign_master a JOIN trip_master tr USING (trip_id) WHERE a.village_id = $1 AND ${OPEN_TRIP}`, rowId,
    'A trip to this village is not finished. Finish or cancel the trip first'),
  schema: z.object({
    village_name: text(), ...addressParts, latitude, longitude,
    geofence_meters: quantity.pipe(z.number().min(10).max(5000)).optional(),
  }),
});

export const USED_STOCK = `(SELECT COALESCE(sum(ak.quantity), 0)::int
  FROM assign_kit_master ak JOIN assign_master a USING (assign_id) JOIN trip_master tr USING (trip_id)
  WHERE ak.kit_id = t.kit_id AND tr.trip_status <> 'CANCELLED')`;

const kitIsFree = (db, rowId) => mustBeFree(db,
  `SELECT 1 FROM assign_kit_master ak JOIN assign_master a USING (assign_id) JOIN trip_master tr USING (trip_id) WHERE ak.kit_id = $1 AND ${OPEN_TRIP}`, rowId,
  'A trip with these kits is not finished. Finish or cancel the trip first');
export const kits = masterRouter({
  table: 'kit_master', key: 'kit_id', checkFree: kitIsFree,
  select: `SELECT t.*, g.godown_name, t.total_quantity - ${USED_STOCK} AS available_quantity
           FROM kit_master t JOIN godown_master g USING (godown_id)`,
  schema: z.object({ kit_title: text(), batch_code: upper(50), description: text(1000).nullish(), total_quantity: quantity, godown_id: id }),
  async prepare(row, { db, old }) {
    if (old && row.godown_id !== undefined && row.godown_id !== old.godown_id) await kitIsFree(db, old.kit_id);
    if (old && row.total_quantity !== undefined) {
      const used = (await db.query(`SELECT ${USED_STOCK} AS used FROM kit_master t WHERE t.kit_id = $1`, [old.kit_id])).rows[0].used;
      if (row.total_quantity < used) throw new ApiError(400, `${used} kits are already assigned to trips`);
    }
    return row;
  },
});

export const beneficiarySchema = z.object({
  full_name: text(), mobile, village_id: id, nm_id: id, ...addressParts,
  // Optional. Empty = not given
  aadhaar: z.string().transform((v) => v.replace(/[\s-]/g, '')).pipe(z.string().regex(/^(\d{12})?$/, 'Enter a 12-digit Aadhaar number')).nullish(),
});
export const SAME_PERSON = 'This person is already in the system: same name, mobile number and village. For another person, enter the Aadhaar number';
// Changes when a row is added, changed or removed (xmin = the number of the last change of a row)
const lastChange = (table) => `(SELECT concat(count(*), '.', sum(xmin::text::bigint)) FROM ${table})`;

export const beneficiaries = masterRouter({
  table: 'beneficiary_master', key: 'beneficiary_id', readRoles: [...ADMINS, 'FIELD_EXECUTIVE'],
  version: ['beneficiary_master', 'village_master', 'user_master'].map(lastChange).join(" || '-' || "),
  // A coordinator sees only their own list
  where: (user) => (user.role === 'FIELD_EXECUTIVE' ? ['t.nm_id = $1 AND t.is_active', [user.user_id]] : null),
  select: `SELECT t.beneficiary_id, t.full_name, t.mobile, 'XXXX-XXXX-' || t.aadhaar_last4 AS aadhaar, t.village_id, COALESCE(v.village_name, t.typed_village) AS village_name,
             t.taluka, t.district, t.pincode, t.nm_id, COALESCE(n.full_name, t.typed_coordinator) AS nm_name, t.is_active, t.created_at
           FROM beneficiary_master t LEFT JOIN village_master v USING (village_id) LEFT JOIN user_master n ON n.user_id = t.nm_id`,
  schema: beneficiarySchema,
  async prepare({ aadhaar, ...row }, { db, old }) {
    await mustBeRole(db, row.nm_id, 'FIELD_EXECUTIVE', 'coordinator');
    if (!old) {
      // Two different Aadhaar numbers are two people. If one of them is not given, it is the same person.
      const { rowCount } = await db.query(`SELECT 1 FROM beneficiary_master WHERE mobile = $1 AND village_id = $2
        AND lower(regexp_replace(full_name, '\\s+', ' ', 'g')) = lower(regexp_replace($3, '\\s+', ' ', 'g')) AND (aadhaar_hash IS NULL OR $4) LIMIT 1`,
      [row.mobile, row.village_id, row.full_name, !aadhaar]);
      if (rowCount) throw new ApiError(409, SAME_PERSON);
    }
    if (row.village_id) row.typed_village = null;
    if (row.nm_id) row.typed_coordinator = null;
    if (aadhaar) Object.assign(row, { aadhaar_hash: hashAadhaar(aadhaar), aadhaar_last4: aadhaar.slice(-4) });
    return row;
  },
});
