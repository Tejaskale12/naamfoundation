import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from './config.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Goes into the login token. A new password gives a new mark, so every old login stops working.
export const passwordMark = (passwordHash) =>
  crypto.createHmac('sha256', config.jwtSecret).update(passwordHash || '').digest('hex').slice(0, 16);

export const todayInIndia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD

export const hashAadhaar = (aadhaar) =>
  crypto.createHmac('sha256', config.aadhaarSecret).update(aadhaar).digest('hex');

export function distanceMeters(lat1, lng1, lat2, lng2) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(a)));
}

export const addLog = (db, userId, action, { tripId = null, assignId = null, details = null } = {}) =>
  db.query('INSERT INTO audit_log (user_id, trip_id, assign_id, action, details) VALUES ($1,$2,$3,$4,$5)',
    [userId, tripId, assignId, action, details]);

// ---- Input rules shared by the routes ----
// Simple words for every wrong input that has no message of its own
z.config({ customError: ({ code, input, minimum, maximum, origin, format }) => {
  if (input === undefined || input === null || input === '') return 'required';
  if (code === 'too_small') {
    if (origin === 'array') return `add at least ${minimum}`;
    return origin === 'string' ? (minimum > 1 ? `minimum ${minimum} characters` : 'required') : `must be ${minimum} or more`;
  }
  if (code === 'too_big') return origin === 'array' ? `maximum ${maximum}` : origin === 'string' ? `maximum ${maximum} characters` : `must be ${maximum} or less`;
  if (format === 'date') return 'not a valid date';
  if (format === 'email') return 'not a valid email address';
  return 'not valid';
} });
// The names that people see in messages about a wrong or repeated input
const FIELD_NAMES = {
  full_name: 'Full name', mobile: 'Mobile number', email: 'Email', role: 'Role', password: 'Password', old_password: 'Old password', new_password: 'New password',
  dl_number: 'Driving licence number', dl_expiry: 'Licence valid till', vendor_id: 'Vendor', vehicle_model: 'Vehicle model', vehicle_number: 'Vehicle number',
  capacity: 'Capacity', fuel_type: 'Fuel type', godown_name: 'Godown name', address: 'Address',
  latitude: 'Latitude', longitude: 'Longitude', village_name: 'Village name', taluka: 'Taluka', district: 'District', pincode: 'Pincode', geofence_meters: 'Allowed distance',
  kit_title: 'Kit title', batch_code: 'Batch code', description: 'Description', total_quantity: 'Total quantity', godown_id: 'Godown',
  village_id: 'Village', nm_id: 'Coordinator', aadhaar: 'Aadhaar number', vehicle_id: 'Vehicle', driver_id: 'Driver', trip_date: 'Trip date',
  seal_number: 'Seal number', assignments: 'Stops', kits: 'Kits', kit_id: 'Kit', kit_ids: 'Kits', quantity: 'Quantity', received_quantity: 'Received quantity',
  otp: 'OTP', remarks: 'Remarks', notes: 'Notes', reason: 'Reason', beneficiary_id: 'Beneficiary', login: 'Email or mobile number', code: 'OTP',
};
export function inputMessage(issue) {
  const field = issue.path.findLast((part) => typeof part === 'string');
  return `${FIELD_NAMES[field] || field || 'Input'}: ${issue.message}`;
}

// Accepts 5 or "5" (form uploads send text), but not an empty value.
const number = (rule) => z.union([z.number(), z.string().trim().min(1).transform(Number)]).pipe(rule);
export const id = number(z.number().int().positive().max(2147483647));
export const quantity = number(z.number().int().min(0).max(1000000));
export const latitude = number(z.number().min(-90).max(90));
export const longitude = number(z.number().min(-180).max(180));
export const text = (max = 120) => z.string().trim().min(1).max(max);
export const mobile = z.string().transform((v) => v.replace(/\D/g, '').slice(-10))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'));
export const otp = z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit OTP');
export const paramId = (req) => id.parse(req.params.id);
