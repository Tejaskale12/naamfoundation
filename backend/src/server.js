import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

// After the computer starts, PostgreSQL can need some time. Wait up to one minute for it.
const STARTING = ['ECONNREFUSED', '57P03'];
for (let tries = 1; ; tries += 1) {
  try {
    await pool.query('SELECT 1 FROM user_master LIMIT 1');
    break;
  } catch (err) {
    if (STARTING.includes(err.code) && tries < 30) {
      if (tries === 1) console.log('Waiting for the database to start...');
      await new Promise((resolve) => { setTimeout(resolve, 2000); });
      continue;
    }
    console.error(`Database is not ready (${err.message || err.code}). Check that PostgreSQL is running and DATABASE_URL in .env, then run: npm run db:setup`);
    process.exit(1);
  }
}
app.listen(config.port, (err) => {
  if (err?.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use. The backend is probably running already.`);
    process.exit(1);
  }
  if (err) throw err;
  console.log(`NAAM backend running on http://localhost:${config.port}`);
  if (config.otpMode === 'mock') console.log('OTP is in MOCK mode: no real SMS is sent');
});
