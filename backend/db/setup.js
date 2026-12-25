// Creates the database, the tables and demo data. Never deletes anything.
import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import { config } from '../src/config.js';
import { pool, tx } from '../src/db.js';
import { hashAadhaar } from '../src/utils.js';

async function createDatabase() {
  const url = new URL(config.databaseUrl);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = '/postgres';
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!found.rowCount) await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
  } finally {
    await client.end();
  }
}

async function seed(db) {
  const add = async (table, id, row) => {
    const keys = Object.keys(row);
    const result = await db.query(
      `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(',')}) RETURNING ${id}`,
      Object.values(row));
    return result.rows[0][id];
  };
  const password_hash = await bcrypt.hash(config.seedPassword, 10);
  const user = (full_name, name, mobile, role, extra = {}) =>
    add('user_master', 'user_id', { full_name, email: `${name}@naamfoundation.org`, mobile, role, password_hash, ...extra });

  await user('Ananya Joshi', 'admin', '9822010001', 'SUPERADMIN');
  await user('Demo Sub Admin', 'subadmin', '9822010002', 'SUBADMIN');
  await user('Ramesh Shinde', 'driver', '9823155101', 'DRIVER', { dl_number: 'MH12 20160048291', dl_expiry: '2029-05-14' });
  const nm1 = await user('Suresh Deshpande', 'coordinator', '9823155201', 'FIELD_EXECUTIVE');
  const nm2 = await user('Demo Coordinator Two', 'coordinator2', '9823155202', 'FIELD_EXECUTIVE');
  const vendor = await user('Sahyadri Rural Logistics', 'vendor', '9823155301', 'VENDOR', { password_hash: null });

  await add('vehicle_master', 'vehicle_id', { vendor_id: vendor, vehicle_model: 'Eicher 14ft', vehicle_number: 'MH12AB1234', capacity: 150, fuel_type: 'Diesel' });
  await add('vehicle_master', 'vehicle_id', { vendor_id: vendor, vehicle_model: 'Bolero Pickup', vehicle_number: 'MH14CD5678', capacity: 80, fuel_type: 'Diesel' });
  const pune = await add('godown_master', 'godown_id', { godown_name: 'Pune Central Godown', address: 'Market Yard, Gultekdi, Pune 411037', latitude: 18.5204, longitude: 73.8567 });
  const latur = await add('godown_master', 'godown_id', { godown_name: 'Latur Relief Hub', address: 'MIDC, Barshi Road, Latur 413512', latitude: 18.4088, longitude: 76.5604 });
  const rihe = await add('village_master', 'village_id', { village_name: 'Rihe', taluka: 'Mulshi', district: 'Pune', latitude: 18.545, longitude: 73.681 });
  const baramati = await add('village_master', 'village_id', { village_name: 'Baramati', taluka: 'Baramati', district: 'Pune', latitude: 18.1517, longitude: 74.5768 });
  await add('kit_master', 'kit_id', { kit_title: 'Agri Kit', batch_code: 'NAAM-AGR-2026-01', description: 'Seeds, bio-fertilizer and tools', total_quantity: 600, godown_id: pune });
  await add('kit_master', 'kit_id', { kit_title: 'Cycle Kit', batch_code: 'NAAM-CYC-2026-02', description: 'Bicycle, lock and pump', total_quantity: 100, godown_id: pune });
  await add('kit_master', 'kit_id', { kit_title: 'Family Ration Kit', batch_code: 'NAAM-RAT-2026-04', description: 'Flour, rice, dal, oil and spices', total_quantity: 550, godown_id: latur });

  const people = [['Demo Beneficiary 1', rihe, nm1], ['Demo Beneficiary 2', rihe, nm1], ['Demo Beneficiary 3', baramati, nm2]];
  for (const [i, [full_name, village_id, nm_id]] of people.entries()) {
    const aadhaar = `00000000000${i + 1}`; // not a real Aadhaar number
    await add('beneficiary_master', 'beneficiary_id', { full_name, mobile: `900000000${i + 1}`, aadhaar_hash: hashAadhaar(aadhaar), aadhaar_last4: aadhaar.slice(-4), village_id, nm_id });
  }
}

try {
  await createDatabase();
  await pool.query(await fs.readFile(path.join(import.meta.dirname, 'schema.sql'), 'utf8'));
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM user_master');
  if (rows[0].n === 0) {
    await tx(seed);
    console.log('Database ready. Demo data added.');
  } else {
    console.log('Database ready. Existing data was kept.');
  }
} catch (err) {
  console.error('Database setup failed:', err.message || err.code);
  if (err.code === '28P01') console.error('Check the PostgreSQL password in DATABASE_URL inside backend/.env');
  process.exitCode = 1;
} finally {
  await pool.end();
}
