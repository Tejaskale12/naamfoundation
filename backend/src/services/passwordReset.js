// "Forgot password". Normally an OTP is sent to the email of the user.
// Who cannot open the email asks an admin, who makes a code and tells it by phone.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { passwordMark } from '../utils.js';

export const CODE_MINUTES = 30;
export const MAX_CODE_TRIES = 5;
export const OTP_MINUTES = 10;
const MAX_OTP_MAILS = 5; // for one user in one hour

export const hashCode = (userId, code) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`reset:${userId}:${code}`).digest('hex');

// A login name can be an email or a mobile number
export async function findByLogin(db, login) {
  const phone = login.replace(/\D/g, '').slice(-10);
  const { rows } = await db.query('SELECT * FROM user_master WHERE lower(email) = lower($1) OR mobile = $2 LIMIT 1',
    [login, login.includes('@') ? null : phone]);
  return rows[0];
}

const newCode = () => String(crypto.randomInt(1000000)).padStart(6, '0');

// Returns the OTP to send, or null when the last one was sent less than a minute ago, or too many were sent
export async function makeEmailOtp(db, userId) {
  const code = newCode();
  const { rowCount } = await db.query(
    `INSERT INTO email_otp_master AS o (user_id, code_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))
     ON CONFLICT (user_id) DO UPDATE SET code_hash = $2, attempts = 0, sent_at = now(), expires_at = now() + make_interval(mins => $3),
       hour_start = CASE WHEN o.hour_start < now() - interval '1 hour' THEN now() ELSE o.hour_start END,
       hour_count = CASE WHEN o.hour_start < now() - interval '1 hour' THEN 1 ELSE o.hour_count + 1 END
     WHERE o.sent_at < now() - interval '55 seconds' AND (o.hour_count < $4 OR o.hour_start < now() - interval '1 hour')`,
    [userId, hashCode(userId, code), OTP_MINUTES, MAX_OTP_MAILS]);
  return rowCount ? code : null;
}

// True when the code is the email OTP or the code of the admin. Every wrong try is counted, and a right code works once.
export async function useCode(db, userId, code) {
  const wanted = hashCode(userId, code);
  let right = false;
  for (const table of ['email_otp_master', 'password_reset_master']) {
    const { rows } = await db.query(
      `SELECT code_hash FROM ${table} WHERE user_id = $1 AND code_hash IS NOT NULL AND expires_at > now() AND attempts < $2 FOR UPDATE`, [userId, MAX_CODE_TRIES]);
    if (rows[0]?.code_hash === wanted) right = true;
  }
  for (const table of ['email_otp_master', 'password_reset_master']) {
    await db.query(`UPDATE ${table} SET ${right ? 'code_hash = NULL' : 'attempts = attempts + 1'} WHERE user_id = $1`, [userId]);
  }
  return right;
}

// After the right code, the browser gets this ticket to set one new password. It is not a login.
// The mark of the old password is inside, so the ticket stops working when the password changes.
export const makeTicket = (user) =>
  jwt.sign({ reset_user: user.user_id, mark: passwordMark(user.password_hash) }, config.jwtSecret, { expiresIn: `${OTP_MINUTES}m` });
export function readTicket(ticket) {
  try {
    return jwt.verify(ticket, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    return {};
  }
}

// A new code replaces the old one. It is returned only here.
export async function makeResetCode(db, userId) {
  const code = newCode();
  const { rows } = await db.query(
    `INSERT INTO password_reset_master (user_id, code_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))
     ON CONFLICT (user_id) DO UPDATE SET code_hash = $2, attempts = 0, expires_at = now() + make_interval(mins => $3)
     RETURNING expires_at`, [userId, hashCode(userId, code), CODE_MINUTES]);
  return { code, expires_at: rows[0].expires_at };
}
