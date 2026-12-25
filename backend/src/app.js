import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { ZodError } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';
import { ADMINS, allow, requireLogin, requireTracking } from './middleware/auth.js';
import { ApiError, inputMessage } from './utils.js';
import authRoutes from './routes/auth.js';
import tripRoutes from './routes/trips.js';
import { trackDriver } from './routes/tracking.js';
import assignmentRoutes from './routes/assignments.js';
import { importBeneficiaries } from './routes/beneficiaryImport.js';
import { SAME_PERSON, beneficiaries, godowns, kits, users, vehicles, villages } from './routes/masters.js';

const REPEATED = {
  user_master_mobile_key: 'A user with this mobile number already exists', user_master_email_key: 'A user with this email already exists',
  vehicle_master_vehicle_number_key: 'A vehicle with this number already exists', kit_master_batch_code_key: 'A kit batch with this batch code already exists',
  beneficiary_master_aadhaar_hash_key: 'A beneficiary with this Aadhaar number already exists', beneficiary_same_person_key: SAME_PERSON,
};

// Problems with a known reason: code -> [status, message]. Everything else is "Something went wrong".
const NO_DATABASE = [503, 'The database is not answering. Please try again in a minute'];
const DISK_FULL = [507, 'The disk of the server is full, so nothing can be saved. Free some space and try again'];
const KNOWN_ERRORS = {
  ENOSPC: DISK_FULL, 53100: DISK_FULL,
  ECONNREFUSED: NO_DATABASE, ECONNRESET: NO_DATABASE, '57P01': NO_DATABASE, '57P03': NO_DATABASE, 53300: NO_DATABASE,
  '22021': [400, 'The text has a character that cannot be saved'],
};

export const app = express();
app.set('trust proxy', 'loopback'); // behind a tunnel on this computer, limits count each visitor and not the tunnel
app.use(helmet({
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }, // the map pictures need to know the site
  contentSecurityPolicy: { directives: {
    imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
    connectSrc: ["'self'", 'https://router.project-osrm.org', 'https://nominatim.openstreetmap.org', 'https://api.postalpincode.in'],
    mediaSrc: ["'self'", 'blob:'],
  } },
}));
app.use(cors({ origin: config.corsOrigin.split(',').map((s) => s.trim()), exposedHeaders: ['ETag'] }));
// A file with many beneficiaries is bigger than any other request, so it has its own limit, for admins only
app.post('/api/beneficiaries/import', requireLogin, allow(...ADMINS), express.json({ limit: '30mb' }), importBeneficiaries);
app.use(express.json({ limit: '200kb' }));

app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});
app.use('/api/auth', authRoutes);
app.post('/api/tracking', requireTracking, allow('DRIVER'), trackDriver);

app.use('/api', requireLogin); // everything below needs a login
app.use('/api/users', users);
app.use('/api/vehicles', vehicles);
app.use('/api/godowns', godowns);
app.use('/api/villages', villages);
app.use('/api/kits', kits);
app.use('/api/beneficiaries', beneficiaries);
app.use('/api/trips', tripRoutes);
app.use('/api/assignments', assignmentRoutes);

app.get('/api/dashboard', allow(...ADMINS), async (req, res) => {
  const { rows } = await pool.query(`SELECT
    (SELECT COALESCE(sum(total_quantity), 0)::int FROM kit_master WHERE is_active) AS total_kits,
    (SELECT count(*)::int FROM distribution_master) AS kits_given,
    (SELECT count(*)::int FROM beneficiary_master WHERE is_active) AS total_beneficiaries,
    (SELECT count(*)::int FROM vehicle_master WHERE is_active) AS total_vehicles,
    (SELECT count(*)::int FROM trip_master WHERE trip_status = 'CREATED') AS trips_created,
    (SELECT count(*)::int FROM trip_master WHERE trip_status = 'IN_TRANSIT') AS trips_in_transit,
    (SELECT count(*)::int FROM trip_master WHERE trip_status = 'COMPLETED') AS trips_completed,
    (SELECT count(*)::int FROM assign_master WHERE assign_status = 'FLAGGED') AS mismatches`);
  res.json(rows[0]);
});

// Every kit given to a beneficiary. Coordinators see only their own.
app.get('/api/distributions', allow(...ADMINS, 'FIELD_EXECUTIVE'), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT x.*, b.full_name AS beneficiary_name, b.mobile AS beneficiary_mobile, 'XXXX-XXXX-' || b.aadhaar_last4 AS aadhaar,
       a.village_id, v.village_name, v.latitude AS village_latitude, v.longitude AS village_longitude, k.kit_title, k.batch_code, n.full_name AS nm_name
     FROM distribution_master x JOIN beneficiary_master b USING (beneficiary_id) JOIN assign_master a USING (assign_id)
     JOIN village_master v ON v.village_id = a.village_id JOIN kit_master k ON k.kit_id = x.kit_id JOIN user_master n ON n.user_id = a.nm_id
     WHERE $1::int IS NULL OR a.nm_id = $1 ORDER BY x.distribution_id DESC`,
    [ADMINS.includes(req.user.role) ? null : req.user.user_id]);
  res.json(rows);
});

// Photos are private: admins see all, others only those of their own work
app.get('/api/photos/:name', async (req, res, next) => {
  const { name } = req.params;
  if (!/^[0-9a-f-]{36}\.jpg$/.test(name)) throw new ApiError(404, 'Photo not found');
  if (!ADMINS.includes(req.user.role)) {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM assign_master a JOIN trip_master t USING (trip_id) LEFT JOIN distribution_master x USING (assign_id)
       WHERE ($1 IN (t.loading_photo, a.received_photo) AND $2 IN (t.driver_id, a.nm_id)) OR (x.photo = $1 AND a.nm_id = $2) LIMIT 1`, [name, req.user.user_id]);
    if (!rowCount) throw new ApiError(404, 'Photo not found');
  }
  res.sendFile(name, { root: path.resolve(config.uploadDir) }, (err) => {
    if (err && !res.headersSent) next(err.status === 404 ? new ApiError(404, 'Photo not found') : err);
  });
});

// With WEB_DIR set, the backend also serves the website, so one address is enough
if (config.webDir) {
  const root = path.resolve(config.webDir);
  app.use(express.static(root));
  app.use((req, res, next) => (req.method === 'GET' && !req.path.startsWith('/api') ? res.sendFile('index.html', { root }) : next()));
}

app.use((req, res) => res.status(404).json({ message: 'Not found' }));

// Every error ends here and is sent as { message }
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  let status = err.status || 500;
  // Only our own messages are shown. Those of the libraries are technical and can show folder names.
  let message = err instanceof ApiError ? err.message : status === 413 ? 'Too much data was sent' : 'The request is not valid';
  if (err instanceof ZodError) {
    status = 400;
    message = inputMessage(err.issues[0]);
  } else if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Photo must be smaller than 8 MB' : 'Send one image in the "photo" field';
  } else if (err.code === '23505') {
    status = 409;
    message = REPEATED[err.constraint] || 'This record already exists';
  } else if (err.code === '23503') {
    status = 400;
    message = 'A selected record does not exist';
  } else if (KNOWN_ERRORS[err.code] || /timeout exceeded when trying to connect|Connection terminated/.test(err.message)) {
    [status, message] = KNOWN_ERRORS[err.code] || NO_DATABASE;
    if (status >= 500) console.error(err.message || err.code);
  } else if (status >= 500 && !(err instanceof ApiError)) {
    console.error(err);
    message = 'Something went wrong on the server';
  }
  res.status(status).json({ message });
});
