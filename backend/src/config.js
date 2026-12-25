import path from 'node:path';
import dotenv from 'dotenv';

const root = path.join(import.meta.dirname, '..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });

function required(name) {
  const value = process.env[name];
  if (!value || value.startsWith('change-me')) throw new Error(`Set ${name} in backend/.env`);
  return value;
}

export const config = {
  port: Number(process.env.PORT) || 5000,
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  aadhaarSecret: required('AADHAAR_SECRET'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  otpMode: process.env.OTP_MODE || 'mock',
  seedPassword: required('SEED_PASSWORD'),
  webDir: process.env.WEB_DIR || '', // folder of the built website; empty = the website runs on its own
  // The mailbox that sends the OTP of "Forgot password". Gmail shows its app password with spaces.
  smtp: {
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT) || 465,
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').replace(/\s/g, ''),
  },
  uploadDir: process.env.UPLOAD_DIR || path.join(root, 'uploads'),
};
