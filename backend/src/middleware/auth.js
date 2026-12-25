import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';
import { ApiError, passwordMark } from '../utils.js';

export const ADMINS = ['SUPERADMIN', 'SUBADMIN'];

// The Android app sends the GPS of the driver with its own token, so this also works after the driver logs out.
// This token opens nothing else. A deactivated account or a new password ends it, like every login.
const TRACKING = 'tracking';
export const makeTrackingToken = async (userId) => {
  const { rows } = await pool.query('SELECT password_hash FROM user_master WHERE user_id = $1', [userId]);
  return jwt.sign({ user_id: userId, mark: passwordMark(rows[0].password_hash), use: TRACKING }, config.jwtSecret, { expiresIn: '7d' });
};

// Checks the token. The user is read each time, so deactivating works at once.
const requireToken = (use) => async (req, res, next) => {
  const [type, token] = (req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !token) throw new ApiError(401, 'Please log in');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new ApiError(401, 'Session expired. Please log in again');
  }
  if (payload.use !== use) throw new ApiError(401, 'Please log in');
  const { rows } = await pool.query(
    'SELECT user_id, full_name, email, mobile, role, password_hash FROM user_master WHERE user_id = $1 AND is_active', [payload.user_id]);
  if (!rows[0]) throw new ApiError(401, 'Account is not active');
  const { password_hash, ...user } = rows[0];
  if (payload.mark !== passwordMark(password_hash)) throw new ApiError(401, 'Please log in with your new password');
  req.user = user;
  next();
};
export const requireLogin = requireToken(undefined);
export const requireTracking = requireToken(TRACKING);

export const allow = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) throw new ApiError(403, 'You do not have permission for this');
  next();
};
