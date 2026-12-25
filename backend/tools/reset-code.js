// For a Superadmin who forgot the password when no other Superadmin can help. Works only on the computer of the server:
//   npm run reset-code -- 9822010001        (mobile number or email)
import { pool } from '../src/db.js';
import { addLog } from '../src/utils.js';
import { CODE_MINUTES, findByLogin, makeResetCode } from '../src/services/passwordReset.js';

try {
  const user = await findByLogin(pool, (process.argv[2] || '').trim());
  if (!user || !user.is_active || user.role === 'VENDOR') {
    console.log('No active login with this mobile number or email. Example: npm run reset-code -- 9822010001');
    process.exitCode = 1;
  } else {
    const { code } = await makeResetCode(pool, user.user_id);
    await addLog(pool, null, 'RESET_CODE_MADE', { details: `user_master ${user.user_id} on the server computer` });
    console.log(`Code for ${user.full_name}: ${code}\nOn the login page: Forgot password? > Cannot open your email? > I have a code. It works for ${CODE_MINUTES} minutes.`);
  }
} catch (error) {
  console.error('Could not make a code:', error.message || error.code);
  process.exitCode = 1;
} finally {
  await pool.end();
}
