// Sends a plain text email with the mailbox in backend/.env, for example a free Gmail account. No extra package is needed.
import net from 'node:net';
import os from 'node:os';
import tls from 'node:tls';
import { config } from '../config.js';

const TIMEOUT = 20000;
const oneLine = (value) => String(value).replace(/[\r\n]+/g, ' ');
const base64 = (value) => Buffer.from(value, 'utf8').toString('base64');
const inLines = (value) => base64(value).replace(/.{1,76}/g, '$&\r\n');

export const mailReady = () => Boolean(config.smtp.user && config.smtp.pass);

export async function sendMail({ to, subject, body }) {
  if (!mailReady()) throw new Error('Set SMTP_USER and SMTP_PASS in backend/.env');
  const { host, port, user, pass } = config.smtp;
  if (/[\s<>]/.test(to)) throw new Error('Not a valid email address');
  // Always encrypted. Only the pretend mail server of the tests, on this computer, is not.
  const socket = host === '127.0.0.1' ? net.connect(port, host) : tls.connect({ host, port, servername: host });

  // The server answers every command with "250 text". "250-text" means that more lines follow.
  let buffer = '';
  let waiting = null;
  let failure = null;
  const check = () => {
    if (!waiting) return;
    const end = buffer.match(/^\d{3}(?: .*)?\r?\n/m);
    if (end) {
      const answer = buffer.slice(0, end.index + end[0].length);
      buffer = buffer.slice(answer.length);
      waiting.resolve(answer);
    } else if (failure) waiting.reject(failure);
    else return;
    waiting = null;
  };
  const fail = (error) => { failure ||= error; check(); };
  socket.setEncoding('utf8');
  socket.setTimeout(TIMEOUT, () => { fail(new Error('The mail server does not answer')); socket.destroy(); });
  socket.on('data', (text) => { buffer += text; check(); });
  socket.on('error', fail);
  socket.on('close', () => fail(new Error('The mail server closed the connection')));

  const command = async (line, wanted) => {
    if (line !== null) socket.write(`${line}\r\n`);
    const answer = await new Promise((resolve, reject) => { waiting = { resolve, reject }; check(); });
    if (!answer.startsWith(wanted)) {
      throw new Error(answer.startsWith('535') ? 'The mail server refused SMTP_USER or SMTP_PASS' : `Mail server: ${oneLine(answer).trim()}`);
    }
  };

  try {
    await command(null, '220');
    await command(`EHLO ${os.hostname().replace(/[^\w.-]/g, '') || 'localhost'}`, '250');
    await command(`AUTH PLAIN ${base64(`\0${user}\0${pass}`)}`, '235');
    await command(`MAIL FROM:<${user}>`, '250');
    try {
      await command(`RCPT TO:<${to}>`, '250');
    } catch (error) {
      error.badAddress = true; // the mailbox works, only this address does not
      throw error;
    }
    await command('DATA', '354');
    await command([
      `From: "NAAM Foundation" <${user}>`, `To: <${to}>`, `Subject: =?utf-8?B?${base64(oneLine(subject))}?=`, `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', `${inLines(body)}.`,
    ].join('\r\n'), '250');
    socket.write('QUIT\r\n');
  } finally {
    socket.end();
  }
}
