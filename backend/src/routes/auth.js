import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { pool, tx } from '../db.js';
import { ADMINS, allow, requireLogin } from '../middleware/auth.js';
import { mailReady, sendMail } from '../services/mail.js';
import { MAX_CODE_TRIES, OTP_MINUTES, findByLogin, makeEmailOtp, makeResetCode, makeTicket, readTicket, useCode } from '../services/passwordReset.js';
import { ApiError, addLog, paramId, passwordMark, text } from '../utils.js';

const router = Router();
const limitWrongTries = () => rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true,
  message: { message: 'Too many wrong attempts. Try again after 15 minutes' },
});
const loginLimit = limitWrongTries();
const makeToken = (userId, passwordHash) =>
  jwt.sign({ user_id: userId, mark: passwordMark(passwordHash) }, config.jwtSecret, { expiresIn: '12h' });

// "login" can be an email or a mobile number
router.post('/login', loginLimit, async (req, res) => {
  const body = z.object({ login: text(150), password: z.string().min(1).max(72) }).parse(req.body);
  const user = await findByLogin(pool, body.login);
  const ok = user?.password_hash && user.role !== 'VENDOR' && await bcrypt.compare(body.password, user.password_hash);
  if (!ok) throw new ApiError(401, 'Wrong login or password');
  if (!user.is_active) throw new ApiError(403, 'This account is deactivated');
  const token = makeToken(user.user_id, user.password_hash);
  const { user_id, full_name, email, mobile, role } = user;
  res.json({ token, user: { user_id, full_name, email, mobile, role } });
});

router.get('/me', requireLogin, (req, res) => res.json(req.user));

// Everyone can change their own password. Other devices are logged out, this one gets a new token.
router.post('/password', limitWrongTries(), requireLogin, async (req, res) => {
  const body = z.object({ old_password: z.string().min(1).max(72), new_password: z.string().min(8).max(72) }).parse(req.body);
  const { rows } = await pool.query('SELECT password_hash FROM user_master WHERE user_id = $1', [req.user.user_id]);
  if (!await bcrypt.compare(body.old_password, rows[0].password_hash)) throw new ApiError(400, 'The old password is wrong');
  if (body.new_password === body.old_password) throw new ApiError(400, 'The new password must be different');
  const hash = await bcrypt.hash(body.new_password, 10);
  await pool.query('UPDATE user_master SET password_hash = $2 WHERE user_id = $1', [req.user.user_id, hash]);
  await addLog(pool, req.user.user_id, 'PASSWORD_CHANGED');
  res.json({ token: makeToken(req.user.user_id, hash) });
});

// ---------- Forgot password ----------
// The answer is the same for every login name, so nobody can find out who has an account
const canReset = (user) => user?.is_active && user.role !== 'VENDOR';
const limitRequests = () => rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, message: { message: 'Too many requests. Try again after 15 minutes' } });

// Step 1: an OTP goes to the email of the user
let mailFailedAt = 0;
router.post('/forgot/email', limitRequests(), async (req, res) => {
  const email = z.object({ email: z.string().trim().pipe(z.email().max(150)) }).parse(req.body).email;
  if (!mailReady() || Date.now() - mailFailedAt < 2 * 60 * 1000) throw new ApiError(503, 'Email is not working now. Ask your admin for a code');
  const user = await findByLogin(pool, email);
  const code = canReset(user) && await makeEmailOtp(pool, user.user_id);
  if (code) {
    // Nobody waits for the mail server here, or the longer time would show that the account exists
    sendMail({
      to: user.email, subject: 'Your OTP to change the password',
      body: `Hello ${user.full_name},\n\nYour OTP is ${code}\n\nIt works for ${OTP_MINUTES} minutes. Do not give it to anyone, not even to an admin.\nIf you did not ask for it, ignore this email. Your password stays the same.\n\nNAAM Foundation`,
    }).catch((error) => {
      if (!error.badAddress) mailFailedAt = Date.now();
      console.error('OTP email not sent:', error.message || error.code);
    });
  }
  res.json({ message: 'If this account exists, an OTP was sent to the email' });
});

// Without email: the user asks an admin
router.post('/forgot', limitRequests(), async (req, res) => {
  const { login } = z.object({ login: text(150) }).parse(req.body);
  const user = await findByLogin(pool, login);
  if (canReset(user)) {
    // A code that still works is kept, or a stranger could cancel it by asking again
    await pool.query('INSERT INTO password_reset_master (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET requested_at = now()', [user.user_id]);
  }
  res.json({ message: 'If this account exists, the admin can now see your request' });
});

// Step 2: the OTP from the email, or the code of an admin. The right one gives a ticket for step 3.
router.post('/forgot/verify', limitWrongTries(), async (req, res) => {
  const body = z.object({ login: text(150), code: z.string().trim().regex(/^\d{6}$/, 'Enter all 6 digits') }).parse(req.body);
  const ticket = await tx(async (db) => {
    const user = await findByLogin(db, body.login);
    if (!canReset(user)) return null;
    return await useCode(db, user.user_id, body.code) ? makeTicket(user) : null; // returned, not thrown, so a wrong try is saved
  });
  if (!ticket) throw new ApiError(400, 'The code is wrong or has expired. Check it, or ask for a new one');
  res.json({ ticket });
});

// Step 3: the new password. Every old login of this user ends.
router.post('/forgot/password', limitWrongTries(), async (req, res) => {
  const body = z.object({ ticket: z.string().min(1).max(1000), new_password: z.string().min(8).max(72) }).parse(req.body);
  const { reset_user: userId, mark } = readTicket(body.ticket);
  const hash = await bcrypt.hash(body.new_password, 10);
  await tx(async (db) => {
    const user = userId && (await db.query('SELECT * FROM user_master WHERE user_id = $1 FOR UPDATE', [userId])).rows[0];
    if (!canReset(user) || mark !== passwordMark(user.password_hash)) throw new ApiError(400, 'Too much time has passed. Please start again');
    await db.query('UPDATE user_master SET password_hash = $2 WHERE user_id = $1', [userId, hash]);
    await db.query('DELETE FROM password_reset_master WHERE user_id = $1', [userId]);
    await addLog(db, userId, 'PASSWORD_RESET');
  });
  res.json({ message: 'Password changed' });
});

// For admins: who asked. A Sub-admin helps drivers and coordinators, only a Superadmin helps admins.
const helps = (admin) => (admin.role === 'SUPERADMIN' ? [...ADMINS, 'DRIVER', 'FIELD_EXECUTIVE'] : ['DRIVER', 'FIELD_EXECUTIVE']);
router.get('/resets', requireLogin, allow(...ADMINS), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.user_id, u.full_name, u.role, u.mobile, r.requested_at,
       CASE WHEN r.expires_at > now() AND r.attempts < $2 THEN r.expires_at END AS code_until
     FROM password_reset_master r JOIN user_master u USING (user_id)
     WHERE u.is_active AND u.role = ANY($1) ORDER BY r.requested_at DESC`, [helps(req.user), MAX_CODE_TRIES]);
  res.json(rows);
});

async function requestFor(db, req) {
  const { rows } = await db.query(
    `SELECT u.user_id FROM password_reset_master r JOIN user_master u USING (user_id)
     WHERE u.user_id = $1 AND u.is_active AND u.role = ANY($2) FOR UPDATE OF r`, [paramId(req), helps(req.user)]);
  if (!rows[0]) throw new ApiError(404, 'This request is not open any more');
  return rows[0].user_id;
}

router.post('/resets/:id/code', requireLogin, allow(...ADMINS), async (req, res) => {
  res.json(await tx(async (db) => {
    const userId = await requestFor(db, req);
    await addLog(db, req.user.user_id, 'RESET_CODE_MADE', { details: `user_master ${userId}` });
    return makeResetCode(db, userId);
  }));
});

router.delete('/resets/:id', requireLogin, allow(...ADMINS), async (req, res) => {
  await tx(async (db) => {
    const userId = await requestFor(db, req);
    await db.query('DELETE FROM password_reset_master WHERE user_id = $1', [userId]);
    await addLog(db, req.user.user_id, 'RESET_REQUEST_REMOVED', { details: `user_master ${userId}` });
  });
  res.json({ message: 'Removed' });
});

export default router;
