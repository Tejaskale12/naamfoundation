import pg from 'pg';
import { config } from './config.js';

pg.types.setTypeParser(1082, (value) => value); // keep DATE as 'YYYY-MM-DD'

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl:{
    rejectUnauthorized: false,
  },
  connectionTimeoutMillis: 10000, // a request gets an error message, it never waits for ever
});
pool.on('error', (err) => console.error('Database connection error:', err.message));

// Runs all the queries in fn together: either all are saved, or none.
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
