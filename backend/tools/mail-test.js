// Checks the mailbox in backend/.env by sending one email:   npm run mail-test -- you@example.com
import { sendMail } from '../src/services/mail.js';

const to = (process.argv[2] || '').trim();
if (!to.includes('@')) {
  console.log('Write an email address, for example: npm run mail-test -- you@example.com');
  process.exitCode = 1;
} else {
  try {
    await sendMail({ to, subject: 'NAAM Foundation: email works', body: 'This is a test. The app can send emails.' });
    console.log(`Sent to ${to}. Look in the inbox, and in Spam too.`);
  } catch (error) {
    console.error('Not sent:', error.message || error.code);
    process.exitCode = 1;
  }
}
