// Full flow test. Needs an EMPTY test database, for example:
//   TEST_DATABASE_URL=postgresql://postgres:PASSWORD@localhost:5432/naam_test
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import sharp from 'sharp';

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.includes('test')) throw new Error('Set TEST_DATABASE_URL to a database with "test" in its name');
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'naam-test-'));
Object.assign(process.env, {
  DATABASE_URL: url, JWT_SECRET: 'test-jwt', AADHAAR_SECRET: 'test-aadhaar', OTP_MODE: 'mock', SEED_PASSWORD: 'test-password', UPLOAD_DIR: uploadDir,
  SMTP_HOST: '127.0.0.1', SMTP_USER: 'sender@example.invalid', SMTP_PASS: 'abcd efgh',
});

let server, base, pool, photo;
// A pretend mail server: keeps every email here and sends nothing
const mails = [];
let mailWorks = true;
let refused = 0;
const mailServer = net.createServer((socket) => {
  let text = '';
  let inData = false;
  const mail = {};
  socket.on('error', () => {});
  socket.write('220 test\r\n');
  socket.on('data', (part) => {
    text += part;
    for (let end = text.indexOf('\r\n'); end >= 0; end = text.indexOf('\r\n')) {
      const line = text.slice(0, end);
      text = text.slice(end + 2);
      if (inData) {
        if (line === '.') {
          inData = false;
          mail.body = Buffer.from(mail.raw.split('\n\n')[1], 'base64').toString();
          mails.push({ ...mail });
          socket.write('250 ok\r\n');
        } else mail.raw += `${line}\n`;
      } else if (line.startsWith('EHLO')) socket.write('250-test\r\n250 AUTH PLAIN\r\n');
      else if (line.startsWith('AUTH')) {
        mail.auth = Buffer.from(line.split(' ')[2], 'base64').toString();
        if (!mailWorks) refused += 1;
        socket.write(mailWorks ? '235 ok\r\n' : '535 no\r\n');
      } else if (line === 'DATA') { inData = true; mail.raw = ''; socket.write('354 go\r\n'); }
      else {
        if (line.startsWith('RCPT')) mail.to = line.match(/<(.*)>/)[1];
        socket.write(line === 'QUIT' ? '221 bye\r\n' : '250 ok\r\n');
      }
    }
  });
});
const token = {};
const TODAY = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const RIHE = { latitude: 18.545, longitude: 73.681 };

async function api(role, method, route, body) {
  const form = body instanceof FormData;
  const res = await fetch(base + route, {
    method, body: form ? body : body && JSON.stringify(body),
    headers: { ...(token[role] && { Authorization: `Bearer ${token[role]}` }), ...(body && !form && { 'Content-Type': 'application/json' }) },
  });
  const isJson = res.headers.get('content-type')?.includes('json');
  return { status: res.status, data: isJson ? await res.json() : Buffer.from(await res.arrayBuffer()) };
}
async function ok(...args) {
  const r = await api(...args);
  assert.ok(r.status < 300, `${args[1]} ${args[2]} -> ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}
async function fails(status, pattern, ...args) {
  const r = await api(...args);
  assert.equal(r.status, status, JSON.stringify(r.data));
  assert.match(r.data.message, pattern);
}
function form(fields, withPhoto = true) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.append(k, String(v));
  if (withPhoto) f.append('photo', new Blob([photo], { type: 'image/jpeg' }), 'p.jpg');
  return f;
}
const counts = (...list) => JSON.stringify(list.map(([kit_id, received_quantity]) => ({ kit_id, received_quantity })));
const wrong = (code) => (code === '1111' ? '2222' : '1111');

before(async () => {
  await new Promise((done) => { mailServer.listen(0, '127.0.0.1', done); });
  process.env.SMTP_PORT = String(mailServer.address().port);
  execFileSync(process.execPath, [path.join(import.meta.dirname, '../db/setup.js')], { env: process.env });
  photo = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#7799aa' } }).jpeg().toBuffer();
  ({ pool } = await import('../src/db.js'));
  const { app } = await import('../src/app.js');
  await new Promise((done) => { server = app.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const role of ['admin', 'subadmin', 'driver', 'coordinator', 'coordinator2']) {
    token[role] = (await ok(null, 'POST', '/auth/login', { login: `${role}@naamfoundation.org`, password: 'test-password' })).token;
  }
});
after(async () => {
  mailServer.close();
  server?.close();
  await pool?.end();
  fs.rmSync(uploadDir, { recursive: true, force: true });
});

test('login rules', async () => {
  await fails(401, /Wrong/, null, 'POST', '/auth/login', { login: 'nobody@x.org', password: 'test-password' });
  await fails(401, /Wrong/, null, 'POST', '/auth/login', { login: 'admin@naamfoundation.org', password: 'bad' });
  await fails(401, /Wrong/, null, 'POST', '/auth/login', { login: 'vendor@naamfoundation.org', password: 'test-password' });
  await ok(null, 'POST', '/auth/login', { login: '+91 98220 10001', password: 'test-password' });
  await fails(401, /log in/, null, 'GET', '/kits');
});

test('role rules and master data', async () => {
  await fails(403, /permission/, 'driver', 'GET', '/users');
  await fails(403, /permission/, 'coordinator', 'POST', '/kits', {});
  const newAdmin = { full_name: 'X', mobile: '9811111111', role: 'SUBADMIN', password: 'long-enough' };
  await fails(403, /Superadmin/, 'subadmin', 'POST', '/users', newAdmin);
  await fails(403, /permission/, 'subadmin', 'DELETE', '/kits/1');
  await fails(400, /your own account/, 'admin', 'DELETE', '/users/1');
  const made = await ok('admin', 'POST', '/users', newAdmin);
  assert.equal(made.password_hash, undefined);
  await fails(403, /Superadmin/, 'subadmin', 'PUT', `/users/${made.user_id}`, { password: 'stolen-pass' });
  await ok('admin', 'PUT', `/users/${made.user_id}`, { is_active: false });
  await fails(403, /deactivated/, null, 'POST', '/auth/login', { login: '9811111111', password: 'long-enough' });

  const v = await ok('subadmin', 'POST', '/vehicles', { vehicle_model: 'Test', vehicle_number: 'mh 12 zz 1', capacity: 10, fuel_type: 'Diesel' });
  assert.equal(v.vehicle_number, 'MH12ZZ1');
  await fails(409, /already exists/, 'admin', 'POST', '/vehicles', { vehicle_model: 'T', vehicle_number: 'MH12ZZ1', capacity: 10, fuel_type: 'Diesel' });
  assert.equal((await ok('admin', 'PUT', `/vehicles/${v.vehicle_id}`, { capacity: 20 })).capacity, 20);
  await fails(400, /Latitude: required/, 'admin', 'POST', '/villages', { village_name: 'V', latitude: '', longitude: 1 });

  const person = { full_name: 'P', mobile: '9811111112', aadhaar: '1234 5678 9012', village_id: 1, nm_id: 4 };
  const b = await ok('subadmin', 'POST', '/beneficiaries', person);
  assert.equal(b.aadhaar, 'XXXX-XXXX-9012');
  assert.ok(!JSON.stringify((await pool.query('SELECT * FROM beneficiary_master')).rows).includes('123456789012'));
  await fails(409, /already exists/, 'admin', 'POST', '/beneficiaries', person);
  assert.equal((await ok('coordinator2', 'GET', '/beneficiaries')).length, 1);
});

test('full delivery from godown to certificate', async () => {
  const trip = { vehicle_id: 1, driver_id: 3, trip_date: TODAY,
    assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 2 }] }, { nm_id: 5, village_id: 2, kits: [{ kit_id: 1, quantity: 5 }] }] };
  await fails(400, /carry only/, 'admin', 'POST', '/trips', { ...trip, assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 151 }] }] });
  await fails(409, /available/, 'admin', 'POST', '/trips', { ...trip, assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 9999 }] }] });
  await fails(400, /coordinator/, 'admin', 'POST', '/trips', { ...trip, assignments: [{ nm_id: 3, village_id: 1, kits: [{ kit_id: 1, quantity: 1 }] }] });

  // Two admins press "create" together: only one trip is made
  const both = await Promise.all([api('admin', 'POST', '/trips', trip), api('subadmin', 'POST', '/trips', trip)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  const first = both.find((r) => r.status === 201).data;
  await ok('admin', 'POST', `/trips/${first.trip_id}/cancel`);
  assert.equal((await ok('admin', 'GET', '/kits')).find((k) => k.kit_id === 1).available_quantity, 600);

  const t = await ok('subadmin', 'POST', '/trips', trip);
  assert.equal(t.trip_date, TODAY);
  const [a1, a2] = [4, 5].map((nm) => t.assignments.find((a) => a.nm_id === nm).assign_id);

  // Stage 1
  await fails(400, /Photo/, 'driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }, false));
  await fails(400, /Seal/, 'driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: 'NO', latitude: 18.52, longitude: 73.85 }));
  await fails(409, /Dispatch/, 'driver', 'POST', `/assignments/${a1}/arrive`, RIHE);
  await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));
  await ok('driver', 'POST', `/trips/${t.trip_id}/location`, { latitude: 18.53, longitude: 73.8 });

  // Stage 2
  await fails(400, /m away/, 'driver', 'POST', `/assignments/${a1}/arrive`, { latitude: 18.55, longitude: 73.681 });
  let { nm_otp } = await ok('driver', 'POST', `/assignments/${a1}/arrive`, RIHE);
  assert.match(nm_otp, /^\d{4}$/);
  assert.equal((await ok('coordinator', 'GET', `/assignments/${a1}`)).nm_otp, undefined);
  await fails(404, /not found/, 'coordinator2', 'GET', `/assignments/${a1}`);

  // Stage 3: five wrong OTPs block it until the driver makes a new one
  const receive = (code, extra) => form({ otp: code, kits: counts([1, 2]), ...RIHE, ...extra });
  for (let i = 0; i < 5; i++) await fails(400, /Wrong OTP/, 'coordinator', 'POST', `/assignments/${a1}/handover`, receive(wrong(nm_otp)));
  await fails(429, /Too many/, 'coordinator', 'POST', `/assignments/${a1}/handover`, receive(nm_otp));
  ({ nm_otp } = await ok('driver', 'POST', `/assignments/${a1}/arrive`, RIHE));
  await fails(404, /not found/, 'coordinator2', 'POST', `/assignments/${a1}/handover`, receive(nm_otp));
  assert.equal((await ok('coordinator', 'POST', `/assignments/${a1}/handover`, receive(nm_otp))).assign_status, 'RECEIVED');

  // Stage 4
  const give = (id, code, extra) => form({ beneficiary_id: id, kit_ids: '[1]', otp: code, ...RIHE, ...extra });
  await fails(404, /your list/, 'coordinator', 'POST', `/assignments/${a1}/send-otp`, { beneficiary_id: 3 });
  const { mock_otp } = await ok('coordinator', 'POST', `/assignments/${a1}/send-otp`, { beneficiary_id: 1 });
  await fails(429, /Wait/, 'coordinator', 'POST', `/assignments/${a1}/send-otp`, { beneficiary_id: 1 });
  await fails(400, /Wrong OTP/, 'coordinator', 'POST', `/assignments/${a1}/distribute`, give(1, wrong(mock_otp)));
  await fails(400, /Latitude: required/, 'coordinator', 'POST', `/assignments/${a1}/distribute`, give(1, mock_otp, { latitude: '' }));
  // Double tap on the button gives only one kit
  const taps = await Promise.all([1, 2].map(() => api('coordinator', 'POST', `/assignments/${a1}/distribute`, give(1, mock_otp))));
  assert.deepEqual(taps.map((r) => r.status).sort(), [201, 409]);
  const given = taps.find((r) => r.status === 201).data[0];
  assert.equal(given.kit_serial, 'NAAM-AGR-2026-01-0001');
  await fails(409, /Already received/, 'coordinator', 'POST', `/assignments/${a1}/send-otp`, { beneficiary_id: 1 });

  // Geotagged photo
  const image = await ok('coordinator', 'GET', `/photos/${given.photo}`);
  const meta = await sharp(image).metadata();
  assert.ok(meta.exif?.length > 50);
  if (process.env.SAVE_PHOTO) fs.writeFileSync(process.env.SAVE_PHOTO, image);
  await fails(404, /not found/, 'coordinator2', 'GET', `/photos/${given.photo}`);
  await fails(404, /not found/, 'driver', 'GET', `/photos/${given.photo}`);

  assert.equal((await ok('coordinator', 'GET', '/distributions'))[0].beneficiary_name, 'Demo Beneficiary 1');
  assert.equal((await ok('coordinator2', 'GET', '/distributions')).length, 0);
  await fails(403, /permission/, 'driver', 'GET', '/distributions');

  // Second lot: two kits missing, admin must clear it first
  const other = { latitude: 18.1517, longitude: 74.5768 };
  const otp2 = (await ok('driver', 'POST', `/assignments/${a2}/arrive`, other)).nm_otp;
  await fails(400, /Remarks/, 'coordinator2', 'POST', `/assignments/${a2}/handover`, form({ otp: otp2, kits: counts([1, 3]), ...other }));
  const flagged = await ok('coordinator2', 'POST', `/assignments/${a2}/handover`, form({ otp: otp2, kits: counts([1, 3]), remarks: '2 damaged', ...other }));
  assert.equal(flagged.assign_status, 'FLAGGED');
  assert.equal(flagged.trip_status, 'COMPLETED');
  await fails(409, /on hold/, 'coordinator2', 'POST', `/assignments/${a2}/send-otp`, { beneficiary_id: 3 });
  assert.equal((await ok('subadmin', 'POST', `/assignments/${a2}/resolve`, { notes: 'Checked' })).assign_status, 'RECEIVED');

  // Stage 5
  await fails(403, /permission/, 'subadmin', 'POST', `/assignments/${a1}/lock`);
  await fails(409, /No kit/, 'admin', 'POST', `/assignments/${a2}/lock`);
  const locked = await ok('admin', 'POST', `/assignments/${a1}/lock`);
  assert.match(locked.certificate_no, /^CERT-NAAM-\d{4}-\d{5}$/);
  await fails(409, /locked/, 'coordinator', 'POST', `/assignments/${a1}/send-otp`, { beneficiary_id: 2 });
  const detail = await ok('admin', 'GET', `/assignments/${a1}`);
  assert.equal(detail.distributions.length, 1);
  assert.ok(detail.audit_log.some((l) => l.action === 'LOCKED'));
  assert.equal((await ok('admin', 'GET', '/dashboard')).kits_given, 1);
  assert.equal(fs.readdirSync(uploadDir).length, 4); // failed tries leave no files behind
});

test('a user with unfinished work cannot be deactivated or deleted', async () => {
  // Coordinator 2 still has kits from the test above
  await fails(409, /is used in /, 'admin', 'DELETE', '/users/5');
  await fails(409, /unfinished/, 'admin', 'PUT', '/users/5', { is_active: false });
  const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY, assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 1 }] }] });
  await fails(409, /unfinished/, 'admin', 'PUT', '/users/3', { is_active: false });
  await fails(409, /unfinished/, 'subadmin', 'PUT', '/users/3', { role: 'VENDOR' });
  await ok('subadmin', 'PUT', '/users/3', { full_name: 'Driver New Name' });
  await ok('admin', 'POST', `/trips/${t.trip_id}/cancel`);
  assert.equal((await ok('admin', 'PUT', '/users/3', { is_active: false })).is_active, false);
  await ok('admin', 'PUT', '/users/3', { is_active: true });
});

test('optional details can be cleared', async () => {
  const v = await ok('admin', 'PUT', '/vehicles/1', { vendor_id: null });
  assert.equal(v.vendor_id, null);
  await fails(400, /Fuel type: required/, 'admin', 'PUT', '/vehicles/1', { fuel_type: null });
  await fails(400, /Fuel type: required/, 'admin', 'POST', '/vehicles', { vehicle_model: 'Tata 407', vehicle_number: 'MH12NF0001', capacity: 5 });
  assert.equal((await ok('admin', 'PUT', '/users/6', { email: null })).email, null);
  await fails(400, /Vehicle model: required/, 'admin', 'PUT', '/vehicles/1', { vehicle_model: null });
});

test('two coordinators giving the same kit together get different serial numbers', async () => {
  const spots = [{ nm: 4, role: 'coordinator', village_id: 1, person: 2, at: RIHE }, { nm: 5, role: 'coordinator2', village_id: 2, person: 3, at: { latitude: 18.1517, longitude: 74.5768 } }];
  const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY,
    assignments: spots.map((s) => ({ nm_id: s.nm, village_id: s.village_id, kits: [{ kit_id: 1, quantity: 1 }] })) });
  await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));
  for (const s of spots) {
    s.id = t.assignments.find((a) => a.nm_id === s.nm).assign_id;
    s.otp = (await ok('driver', 'POST', `/assignments/${s.id}/arrive`, s.at)).nm_otp;
  }
  // Both receive at the same moment: the trip must still end
  await Promise.all(spots.map((s) => ok(s.role, 'POST', `/assignments/${s.id}/handover`, form({ otp: s.otp, kits: counts([1, 1]), ...s.at }))));
  assert.equal((await ok('admin', 'GET', `/trips/${t.trip_id}`)).trip_status, 'COMPLETED');
  for (const s of spots) s.code = (await ok(s.role, 'POST', `/assignments/${s.id}/send-otp`, { beneficiary_id: s.person })).mock_otp;
  const given = await Promise.all(spots.map((s) => ok(s.role, 'POST', `/assignments/${s.id}/distribute`, form({ beneficiary_id: s.person, kit_ids: '[1]', otp: s.code, ...s.at }))));
  assert.notEqual(given[0][0].kit_serial, given[1][0].kit_serial);
});

test('a delivery that lost every kit can still be closed', async () => {
  const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY, assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 1 }] }] });
  const a = t.assignments[0].assign_id;
  await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));
  const code = (await ok('driver', 'POST', `/assignments/${a}/arrive`, RIHE)).nm_otp;
  await ok('coordinator', 'POST', `/assignments/${a}/handover`, form({ otp: code, kits: counts([1, 0]), remarks: 'Lost', ...RIHE }));
  await ok('admin', 'POST', `/assignments/${a}/resolve`, { notes: 'Checked' });
  assert.equal((await ok('admin', 'POST', `/assignments/${a}/lock`)).assign_status, 'COMPLETED');
});

test('one vehicle, many stops, many kit types', async () => {
  const [AGRI, CYCLE, RATION] = [1, 2, 3];
  const BARAMATI = { latitude: 18.1517, longitude: 74.5768 };
  const stock = async (kitId) => (await ok('admin', 'GET', '/kits')).find((k) => k.kit_id === kitId).available_quantity;
  const trip = (...stops) => ({ vehicle_id: 1, driver_id: 3, trip_date: TODAY, assignments: stops.map(([nm_id, village_id, ...kits]) =>
    ({ nm_id, village_id, kits: kits.map(([kit_id, quantity]) => ({ kit_id, quantity })) })) });
  await fails(400, /same godown/, 'admin', 'POST', '/trips', trip([4, 1, [AGRI, 1], [RATION, 1]]));
  await fails(400, /added twice/, 'admin', 'POST', '/trips', trip([4, 1, [AGRI, 1], [AGRI, 1]]));
  await fails(400, /Kits: add at least 1/, 'admin', 'POST', '/trips', trip([4, 1]));
  await fails(400, /different coordinator/, 'admin', 'POST', '/trips', trip([4, 1, [AGRI, 1]], [4, 2, [CYCLE, 1]]));
  // Stock and vehicle space are checked on the sum of all stops
  await fails(409, /Cycle Kit: only 100/, 'admin', 'POST', '/trips', trip([4, 1, [CYCLE, 60]], [5, 2, [CYCLE, 41]]));
  await fails(400, /carry only 150/, 'admin', 'POST', '/trips', trip([4, 1, [CYCLE, 80]], [5, 2, [AGRI, 71]]));

  const before = [await stock(AGRI), await stock(CYCLE)];
  const t = await ok('admin', 'POST', '/trips', trip([4, 1, [AGRI, 2], [CYCLE, 3]], [5, 2, [CYCLE, 4]]));
  assert.deepEqual([await stock(AGRI), await stock(CYCLE)], [before[0] - 2, before[1] - 7]);
  const [a1, a2] = [4, 5].map((nm) => t.assignments.find((a) => a.nm_id === nm));
  assert.deepEqual(a1.kits.map((k) => [k.kit_title, k.quantity]), [['Agri Kit', 2], ['Cycle Kit', 3]]);
  assert.equal(a1.quantity, 5);

  await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));
  const otp1 = (await ok('driver', 'POST', `/assignments/${a1.assign_id}/arrive`, RIHE)).nm_otp;
  const otp2 = (await ok('driver', 'POST', `/assignments/${a2.assign_id}/arrive`, BARAMATI)).nm_otp;
  const receive = (kits, extra) => form({ otp: otp1, kits, ...RIHE, ...extra });
  const url1 = `/assignments/${a1.assign_id}`;
  await fails(400, /every kit/, 'coordinator', 'POST', `${url1}/handover`, receive(counts([AGRI, 2])));
  await fails(400, /Cycle Kit/, 'coordinator', 'POST', `${url1}/handover`, receive(counts([AGRI, 1], [AGRI, 1])));
  await fails(400, /only 2/, 'coordinator', 'POST', `${url1}/handover`, receive(counts([AGRI, 3], [CYCLE, 2]))); // same total, wrong kit
  await fails(400, /Wrong format/, 'coordinator', 'POST', `${url1}/handover`, receive('{bad'));
  const short = await ok('coordinator', 'POST', `${url1}/handover`, receive(counts([AGRI, 2], [CYCLE, 1]), { remarks: '2 cycles missing' }));
  assert.equal(short.assign_status, 'FLAGGED');
  assert.deepEqual(short.kits.map((k) => k.received_quantity), [2, 1]);

  // A problem at one stop does not block the other stop
  await ok('coordinator2', 'POST', `/assignments/${a2.assign_id}/handover`, form({ otp: otp2, kits: counts([CYCLE, 4]), ...BARAMATI }));
  await ok('coordinator2', 'POST', `/assignments/${a2.assign_id}/send-otp`, { beneficiary_id: 3 });

  // One OTP and one photo give two kits to a new person
  await ok('admin', 'POST', `${url1}/resolve`, { notes: 'Checked' });
  const person = (await ok('admin', 'POST', '/beneficiaries', { full_name: 'Two Kits', mobile: '9811111119', aadhaar: '000011112222', village_id: 1, nm_id: 4 })).beneficiary_id;
  const { mock_otp } = await ok('coordinator', 'POST', `${url1}/send-otp`, { beneficiary_id: person });
  const give = (id, kit_ids, otp) => form({ beneficiary_id: id, kit_ids, otp, ...RIHE });
  await fails(400, /not part/, 'coordinator', 'POST', `${url1}/distribute`, give(person, '[1,3]', mock_otp));
  const given = await ok('coordinator', 'POST', `${url1}/distribute`, give(person, '[1,2]', mock_otp));
  assert.equal(given.length, 2);
  assert.equal(given[0].photo, given[1].photo);
  assert.match(given[1].kit_serial, /^NAAM-CYC-2026-02-\d{4}$/);

  // Person 1 already has an Agri kit, and the only cycle here is now given
  await fails(409, /Already received/, 'coordinator', 'POST', `${url1}/send-otp`, { beneficiary_id: 1 });
  const detail = await ok('admin', 'GET', url1);
  assert.deepEqual(detail.kits.map((k) => k.distributed_quantity), [1, 1]);
  assert.equal((await ok('admin', 'POST', `${url1}/lock`)).assign_status, 'COMPLETED');
});

test('GPS marks the reached stop by itself, in any order', async () => {
  const BARAMATI = { latitude: 18.1517, longitude: 74.5768 };
  const kits = [{ kit_id: 1, quantity: 1 }];
  const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY,
    assignments: [{ nm_id: 4, village_id: 1, kits }, { nm_id: 5, village_id: 2, kits }] });
  const [a1, a2] = [4, 5].map((nm) => t.assignments.find((a) => a.nm_id === nm).assign_id);
  const move = (place) => ok('driver', 'POST', `/trips/${t.trip_id}/location`, place);
  await fails(409, /not started/, 'driver', 'POST', `/trips/${t.trip_id}/location`, BARAMATI); // not started yet
  await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));

  assert.deepEqual((await move({ latitude: 18.1517, longitude: 74.5788 })).arrived, []); // 211 m away
  // Stop 2 is reached first, at 72 m. Stop 1 must not change.
  const near = await move({ latitude: 18.15170963, longitude: 74.57612004 });
  assert.deepEqual(near.arrived, [{ assign_id: a2, village_name: 'Baramati' }]);
  const seen = await ok('coordinator2', 'GET', `/assignments/${a2}`);
  assert.deepEqual([seen.assign_status, seen.nm_otp, seen.stop_number, seen.stop_count], ['ARRIVED', undefined, 2, 2]);
  assert.ok(seen.location_at && seen.current_latitude);
  assert.equal((await ok('coordinator', 'GET', `/assignments/${a1}`)).assign_status, 'PENDING');

  // More GPS from the same place keeps the same OTP
  const otp2 = (await ok('driver', 'GET', `/assignments/${a2}`)).nm_otp;
  assert.match(otp2, /^\d{4}$/);
  assert.deepEqual((await move(BARAMATI)).arrived, []);
  assert.equal((await ok('driver', 'GET', `/assignments/${a2}`)).nm_otp, otp2);
  // GPS and the driver's button at the same moment
  await Promise.all([move(RIHE), api('driver', 'POST', `/assignments/${a1}/arrive`, RIHE)]);
  const otp1 = (await ok('driver', 'GET', `/assignments/${a1}`)).nm_otp;
  await ok('coordinator2', 'POST', `/assignments/${a2}/handover`, form({ otp: otp2, kits: counts([1, 1]), ...BARAMATI }));
  await ok('coordinator', 'POST', `/assignments/${a1}/handover`, form({ otp: otp1, kits: counts([1, 1]), ...RIHE }));
  assert.equal((await ok('admin', 'GET', `/trips/${t.trip_id}`)).trip_status, 'COMPLETED');
});

test('the Android app sends the GPS with its own token, until the last village', async () => {
  const kits = [{ kit_id: 1, quantity: 1 }];
  const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY, assignments: [{ nm_id: 4, village_id: 1, kits }] });
  const move = (place) => ok('tracker', 'POST', '/tracking', place);
  const live = async (role) => (await ok(role, 'GET', '/trips/live')).filter((x) => x.trip_id === t.trip_id);
  await fails(403, /permission/, 'coordinator', 'POST', '/trips/tracking-token');
  token.tracker = (await ok('driver', 'POST', '/trips/tracking-token')).token;
  // This token can only send the GPS, and a login token cannot be used for it
  for (const route of ['/auth/me', '/trips', '/trips/live', '/assignments']) await fails(401, /log in/, 'tracker', 'GET', route);
  await fails(401, /log in/, 'tracker', 'POST', '/trips/tracking-token');
  await fails(401, /log in/, 'driver', 'POST', '/tracking', RIHE);
  await fails(401, /log in/, null, 'POST', '/tracking', RIHE);
  await fails(400, /Latitude/, 'tracker', 'POST', '/tracking', { longitude: 73 });

  assert.deepEqual(await move(RIHE), { active: false, arrived: [] }); // not started yet
  await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));
  assert.deepEqual(await move({ latitude: 18.53, longitude: 73.8 }), { active: true, arrived: [] });
  for (const role of ['admin', 'driver', 'coordinator']) {
    const [seen] = await live(role);
    assert.deepEqual([seen.current_latitude, seen.current_longitude, seen.waiting], [18.53, 73.8, 1]);
  }
  assert.deepEqual(await live('coordinator2'), []); // not their trip
  const [stop] = t.assignments;
  assert.deepEqual((await move(RIHE)).arrived, [{ assign_id: stop.assign_id, village_name: stop.village_name }]);
  assert.equal((await live('admin'))[0].waiting, 0);
  assert.equal((await move({ latitude: 18.6, longitude: 73.6 })).active, false); // the way home is not tracked
  assert.equal((await live('admin'))[0].current_latitude, RIHE.latitude);
  const { nm_otp } = await ok('driver', 'GET', `/assignments/${stop.assign_id}`);
  await ok('coordinator', 'POST', `/assignments/${stop.assign_id}/handover`, form({ otp: nm_otp, kits: counts([1, 1]), ...RIHE }));
});

test('every stop at the place of the vehicle arrives, however the position is sent', async () => {
  const start = async (at) => {
    const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY,
      assignments: [4, 5].map((nm_id) => ({ nm_id, village_id: 1, kits: [{ kit_id: 1, quantity: 1 }] })) });
    await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, ...at }));
    return t;
  };
  const statuses = async (t) => (await ok('admin', 'GET', `/trips/${t.trip_id}`)).assignments.map((a) => a.assign_status);
  const finish = async (t) => {
    for (const a of t.assignments) {
      const { nm_otp } = await ok('driver', 'GET', `/assignments/${a.assign_id}`);
      await ok(a.nm_id === 4 ? 'coordinator' : 'coordinator2', 'POST', `/assignments/${a.assign_id}/handover`, form({ otp: nm_otp, kits: counts([1, 1]), ...RIHE }));
    }
    assert.equal((await ok('admin', 'GET', `/trips/${t.trip_id}`)).trip_status, 'COMPLETED');
  };

  // Two coordinators in one village, and the driver presses the button for only one of them
  const one = await start({ latitude: 18.52, longitude: 73.85 });
  assert.deepEqual(await statuses(one), ['PENDING', 'PENDING']);
  await ok('driver', 'POST', `/assignments/${one.assignments[0].assign_id}/arrive`, RIHE);
  assert.deepEqual(await statuses(one), ['ARRIVED', 'ARRIVED']);
  // GPS after the last stop does not move the vehicle away from it
  await ok('driver', 'POST', `/trips/${one.trip_id}/location`, { latitude: 18.52, longitude: 73.93 });
  assert.equal((await ok('admin', 'GET', `/assignments/${one.assignments[0].assign_id}`)).current_longitude, RIHE.longitude);
  await finish(one);

  // The trip starts inside the village area
  const two = await start(RIHE);
  assert.deepEqual(await statuses(two), ['ARRIVED', 'ARRIVED']);
  await finish(two);
});

test('a kit is not given from the delivery of another village by mistake', async () => {
  const BARAMATI = { latitude: 18.1517, longitude: 74.5768 };
  const deliver = async (village_id, at) => {
    const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY,
      assignments: [{ nm_id: 4, village_id, kits: [{ kit_id: 1, quantity: 1 }] }] });
    await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, latitude: 18.52, longitude: 73.85 }));
    const a = t.assignments[0].assign_id;
    const { nm_otp } = await ok('driver', 'POST', `/assignments/${a}/arrive`, at);
    await ok('coordinator', 'POST', `/assignments/${a}/handover`, form({ otp: nm_otp, kits: counts([1, 1]), ...at }));
    return a;
  };
  const other = await deliver(2, BARAMATI);
  const own = await deliver(1, RIHE);
  const newPerson = async (n) => (await ok('admin', 'POST', '/beneficiaries',
    { full_name: `Rihe ${n}`, mobile: `981111113${n}`, aadhaar: `00003333444${n}`, village_id: 1, nm_id: 4 })).beneficiary_id;
  const give = async (a, beneficiary_id, otp) => ok('coordinator', 'POST', `/assignments/${a}/distribute`, form({ beneficiary_id, kit_ids: '[1]', otp, ...RIHE }));
  const [one, two] = [await newPerson(1), await newPerson(2)];

  await fails(409, /from Rihe. Open delivery DLV-/, 'coordinator', 'POST', `/assignments/${other}/send-otp`, { beneficiary_id: one });
  await fails(409, /No kit has been given/, 'admin', 'POST', `/assignments/${own}/lock`);
  await give(own, one, (await ok('coordinator', 'POST', `/assignments/${own}/send-otp`, { beneficiary_id: one })).mock_otp);
  assert.equal((await ok('admin', 'POST', `/assignments/${own}/lock`)).assign_status, 'COMPLETED');
  // On purpose it is still possible
  await give(other, two, (await ok('coordinator', 'POST', `/assignments/${other}/send-otp`, { beneficiary_id: two, other_village: true })).mock_otp);
});

test('an expired licence and old dates are refused', async () => {
  const trip = { vehicle_id: 1, driver_id: 3, trip_date: TODAY, assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 1 }] }] };
  await fails(400, /in the past/, 'admin', 'POST', '/trips', { ...trip, trip_date: '2020-01-01' });
  // An old insurance date that is still in the database does not stop a trip
  await pool.query("UPDATE vehicle_master SET insurance_valid_till = '2020-01-31' WHERE vehicle_id = 1");
  const { dl_expiry } = (await ok('admin', 'GET', '/users')).find((u) => u.user_id === 3);
  await ok('admin', 'PUT', '/users/3', { dl_expiry: '2020-01-31' });
  await fails(400, /licence of .* ends on 31-01-2020/, 'admin', 'POST', '/trips', trip);
  await ok('admin', 'PUT', '/users/3', { dl_expiry });
  await ok('admin', 'POST', `/trips/${(await ok('admin', 'POST', '/trips', trip)).trip_id}/cancel`);
});

test('a trip on the road can be stopped after a breakdown', async () => {
  const BARAMATI = { latitude: 18.1517, longitude: 74.5768 };
  const kits = [{ kit_id: 1, quantity: 2 }];
  const stock = async () => (await ok('admin', 'GET', '/kits')).find((k) => k.kit_id === 1).available_quantity;
  const start = async (at = { latitude: 18.52, longitude: 73.85 }) => {
    const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY,
      assignments: [{ nm_id: 4, village_id: 1, kits }, { nm_id: 5, village_id: 2, kits }] });
    await ok('driver', 'POST', `/trips/${t.trip_id}/dispatch`, form({ seal_number: t.seal_number, ...at }));
    return t;
  };
  const before = await stock();

  // Nothing is received yet: the whole trip is cancelled
  const one = await start({ latitude: 28.6, longitude: 77.2 });
  assert.ok(parseInt((await ok('admin', 'GET', `/assignments/${one.assignments[0].assign_id}`)).loading_note, 10) > 1000000); // loaded far away
  await fails(400, /why/, 'admin', 'POST', `/trips/${one.trip_id}/cancel`);
  await fails(403, /permission/, 'driver', 'POST', `/trips/${one.trip_id}/cancel`, { reason: 'x' });
  await ok('subadmin', 'POST', `/trips/${one.trip_id}/cancel`, { reason: 'Engine problem' });
  const gone = await ok('admin', 'GET', `/trips/${one.trip_id}`);
  assert.deepEqual([gone.trip_status, gone.assignments[0].cancel_note], ['CANCELLED', 'Engine problem']);
  assert.equal(await stock(), before);
  await fails(409, /cancelled/, 'driver', 'POST', `/trips/${one.trip_id}/location`, RIHE);
  await fails(409, /cancelled/, 'driver', 'POST', `/assignments/${one.assignments[0].assign_id}/arrive`, RIHE);

  // One stop has its kits: it stays, and only the other stop is cancelled
  const two = await start();
  const [a1, a2] = [4, 5].map((nm) => two.assignments.find((a) => a.nm_id === nm).assign_id);
  const { nm_otp } = await ok('driver', 'POST', `/assignments/${a1}/arrive`, RIHE);
  await ok('coordinator', 'POST', `/assignments/${a1}/handover`, form({ otp: nm_otp, kits: counts([1, 2]), ...RIHE }));
  await ok('admin', 'POST', `/trips/${two.trip_id}/cancel`, { reason: 'Accident' });
  const kept = await ok('admin', 'GET', `/trips/${two.trip_id}`);
  assert.deepEqual([kept.trip_status, kept.assignments.map((a) => a.assign_id)], ['COMPLETED', [a1]]);
  const stopped = await ok('admin', 'GET', `/assignments/${a2}`);
  assert.deepEqual([stopped.trip_status, stopped.cancel_note, stopped.nm_otp], ['CANCELLED', 'Accident', null]);
  assert.equal((await ok('coordinator2', 'GET', '/assignments')).some((a) => a.assign_id === a2), false);
  assert.equal(await stock(), before - 2);
  // The received kits can still be given, and the vehicle and driver are free again
  await ok('coordinator', 'POST', `/assignments/${a1}/send-otp`, { beneficiary_id: (await ok('admin', 'POST', '/beneficiaries',
    { full_name: 'After Stop', mobile: '9811111141', aadhaar: '000044445555', village_id: 1, nm_id: 4 })).beneficiary_id });
  await fails(409, /finished/, 'admin', 'POST', `/trips/${two.trip_id}/cancel`, { reason: 'x' });
  await ok('admin', 'POST', `/trips/${(await start(BARAMATI)).trip_id}/cancel`, { reason: 'Test' });
});

test('records in use by a trip cannot be deactivated or moved', async () => {
  const t = await ok('admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: TODAY, assignments: [{ nm_id: 4, village_id: 1, kits: [{ kit_id: 1, quantity: 1 }] }] });
  for (const route of ['/vehicles/1', '/villages/1', '/godowns/1', '/kits/1']) {
    await fails(409, /not finished|on a trip/, 'admin', 'PUT', route, { is_active: false });
    await fails(409, /is used in .*Deactivate it instead/, 'admin', 'DELETE', route);
  }
  await fails(409, /not finished/, 'admin', 'PUT', '/kits/1', { godown_id: 2 });
  await ok('admin', 'PUT', '/kits/1', { godown_id: 1, description: 'Same godown is fine' });
  await ok('admin', 'POST', `/trips/${t.trip_id}/cancel`);
  await fails(409, /kit batches/, 'admin', 'PUT', '/godowns/1', { is_active: false });
  await fails(403, /Superadmin/, 'subadmin', 'PUT', '/vehicles/1', { is_active: false });
  for (const route of ['/vehicles/1', '/villages/1', '/kits/1', '/beneficiaries/1']) {
    assert.equal((await ok('admin', 'PUT', route, { is_active: false })).is_active, false);
    assert.equal((await ok('admin', 'PUT', route, { is_active: true })).is_active, true);
  }
});

test('only a record that nothing uses can be deleted, and only by the Superadmin', async () => {
  const place = { latitude: 18.5, longitude: 73.8 };
  const godown = (await ok('admin', 'POST', '/godowns', { godown_name: 'Delete Me', ...place })).godown_id;
  const village = (await ok('admin', 'POST', '/villages', { village_name: 'Delete Me', ...place })).village_id;
  const nm = (await ok('admin', 'POST', '/users', { full_name: 'Delete Me', mobile: '9811111201', role: 'FIELD_EXECUTIVE', password: 'long-password' })).user_id;
  const vendor = (await ok('admin', 'POST', '/users', { full_name: 'Delete Me', mobile: '9811111202', role: 'VENDOR' })).user_id;
  const vehicle = (await ok('admin', 'POST', '/vehicles', { vehicle_number: 'MH99DE1234', vehicle_model: 'Tata Ace', capacity: 5, fuel_type: 'CNG', vendor_id: vendor })).vehicle_id;
  const kit = (await ok('admin', 'POST', '/kits', { kit_title: 'Delete Me', batch_code: 'DEL-1', total_quantity: 5, godown_id: godown })).kit_id;
  const person = (await ok('admin', 'POST', '/beneficiaries', { full_name: 'Delete Me', mobile: '9811111203', aadhaar: '000012121212', village_id: village, nm_id: nm })).beneficiary_id;

  await fails(409, /used in kit batches/, 'admin', 'DELETE', `/godowns/${godown}`);
  await fails(409, /used in beneficiaries/, 'admin', 'DELETE', `/villages/${village}`);
  await fails(409, /used in beneficiaries/, 'admin', 'DELETE', `/users/${nm}`);
  await fails(409, /used in vehicles/, 'admin', 'DELETE', `/users/${vendor}`);
  await fails(400, /your own account/, 'admin', 'DELETE', '/users/1');

  // First the records that use another one, then the others
  for (const [route, rowId] of [['/kits', kit], ['/godowns', godown], ['/beneficiaries', person], ['/villages', village], ['/vehicles', vehicle], ['/users', vendor], ['/users', nm]]) {
    for (const role of ['subadmin', 'driver', 'coordinator']) await fails(403, /permission/, role, 'DELETE', `${route}/${rowId}`);
    const before = (await ok('admin', 'GET', route)).length;
    assert.equal((await ok('admin', 'DELETE', `${route}/${rowId}`)).message, 'Deleted');
    assert.equal((await ok('admin', 'GET', route)).length, before - 1);
    await fails(404, /not found/, 'admin', 'DELETE', `${route}/${rowId}`);
  }
});

test('a new password ends every old login', async () => {
  const login = async (password) => (await ok(null, 'POST', '/auth/login', { login: 'subadmin@naamfoundation.org', password })).token;
  token.otherDevice = await login('test-password');
  await fails(400, /old password is wrong/, 'subadmin', 'POST', '/auth/password', { old_password: 'nope', new_password: 'new-password' });
  await fails(400, /New password: minimum 8/, 'subadmin', 'POST', '/auth/password', { old_password: 'test-password', new_password: 'short' });
  token.subadmin = (await ok('subadmin', 'POST', '/auth/password', { old_password: 'test-password', new_password: 'new-password' })).token;
  await ok('subadmin', 'GET', '/kits'); // this device stays logged in
  await fails(401, /new password/, 'otherDevice', 'GET', '/kits');
  // The same when an admin sets the password
  await ok('admin', 'PUT', '/users/2', { password: 'test-password' });
  await fails(401, /new password/, 'subadmin', 'GET', '/kits');
  token.subadmin = await login('test-password');
});

test('forgot password works for every login, and only with the code of an admin', async () => {
  const people = { admin: 1, subadmin: 2, driver: 3, coordinator: 4 };
  const login = (role) => `${role}@naamfoundation.org`;
  const same = await ok(null, 'POST', '/auth/forgot', { login: 'nobody@x.org' });
  for (const role of Object.keys(people)) assert.deepEqual(await ok(null, 'POST', '/auth/forgot', { login: login(role) }), same);
  await ok(null, 'POST', '/auth/forgot', { login: '9823155301' }); // a vendor cannot log in, so nothing is asked
  const asked = async (who) => (await ok(who, 'GET', '/auth/resets')).map((r) => r.user_id).sort();
  assert.deepEqual(await asked('admin'), [1, 2, 3, 4]);
  assert.deepEqual(await asked('subadmin'), [3, 4]);
  await fails(403, /permission/, 'driver', 'GET', '/auth/resets');
  await fails(403, /permission/, 'driver', 'POST', '/auth/resets/3/code');
  await fails(401, /log in/, null, 'POST', '/auth/resets/3/code');
  await fails(404, /not open/, 'subadmin', 'POST', '/auth/resets/1/code'); // a Sub-admin cannot take over an admin
  await fails(404, /not open/, 'subadmin', 'DELETE', '/auth/resets/1');
  await fails(404, /not open/, 'admin', 'POST', '/auth/resets/5/code'); // did not ask

  const reset = (role, code) => [null, 'POST', '/auth/forgot/verify', { login: login(role), code }];
  const change = async (role, code) => ok(null, 'POST', '/auth/forgot/password', { ticket: (await ok(...reset(role, code))).ticket, new_password: 'reset-password' });
  await fails(400, /wrong or has expired/, ...reset('driver', '123456')); // no code was made yet
  const makeCode = async (who, role) => (await ok(who, 'POST', `/auth/resets/${people[role]}/code`)).code;
  const code = await makeCode('subadmin', 'driver');
  assert.match(code, /^\d{6}$/);
  assert.ok(!JSON.stringify((await pool.query('SELECT * FROM password_reset_master')).rows).includes(code));
  await fails(400, /wrong or has expired/, ...reset('coordinator', code)); // not for another person
  await ok(null, 'POST', '/auth/forgot', { login: login('driver') }); // asking again does not break the code
  await change('driver', code);
  await fails(400, /wrong or has expired/, ...reset('driver', code)); // works once
  await fails(401, /new password/, 'driver', 'GET', '/kits'); // the old login ended
  await fails(401, /Wrong/, null, 'POST', '/auth/login', { login: login('driver'), password: 'test-password' });

  // 5 wrong tries, or 30 minutes, end a code. A new one works again.
  let next = await makeCode('admin', 'coordinator');
  const bad = next === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i += 1) await fails(400, /wrong or has expired/, ...reset('coordinator', bad));
  await fails(400, /wrong or has expired/, ...reset('coordinator', next));
  next = await makeCode('admin', 'coordinator');
  await pool.query("UPDATE password_reset_master SET expires_at = now() - interval '1 second' WHERE user_id = 4");
  await fails(400, /wrong or has expired/, ...reset('coordinator', next));
  await change('coordinator', await makeCode('admin', 'coordinator'));
  await change('subadmin', await makeCode('admin', 'subadmin'));

  // The Superadmin gets the code on the server computer
  const run = (name) => execFileSync(process.execPath, [path.join(import.meta.dirname, '../tools/reset-code.js'), name], { env: process.env, encoding: 'utf8', stdio: 'pipe' });
  assert.throws(() => run('nobody@x.org'));
  await change('admin', run('9822010001').match(/: (\d{6})\b/)[1]);
  for (const role of Object.keys(people)) {
    token[role] = (await ok(null, 'POST', '/auth/login', { login: login(role), password: 'reset-password' })).token;
    await ok(role, 'POST', '/auth/password', { old_password: 'reset-password', new_password: 'test-password' });
    token[role] = (await ok(null, 'POST', '/auth/login', { login: login(role), password: 'test-password' })).token;
  }
  assert.deepEqual(await asked('admin'), []);

  // An admin can remove a request, and a deactivated user cannot use a code
  await ok(null, 'POST', '/auth/forgot', { login: login('coordinator2') });
  await ok('subadmin', 'DELETE', '/auth/resets/5');
  assert.deepEqual(await asked('admin'), []);
});

test('forgot password by email: OTP, then the new password', async () => {
  const mail = (role) => `${role}@naamfoundation.org`;
  const ask = (email) => [null, 'POST', '/auth/forgot/email', { email }];
  const verify = (role, code) => [null, 'POST', '/auth/forgot/verify', { login: mail(role), code }];
  const change = (ticket, new_password = 'email-password') => [null, 'POST', '/auth/forgot/password', { ticket, new_password }];
  const waitFor = async (count) => { for (let i = 0; i < 100 && mails.length < count; i += 1) await new Promise((r) => { setTimeout(r, 20); }); assert.equal(mails.length, count); };
  const otpOf = (sent) => sent.body.match(/OTP is (\d{6})\b/)[1];

  await fails(400, /not a valid email/, ...ask('9822010001'));
  const answer = await ok(...ask('nobody@example.invalid'));
  assert.deepEqual(await ok(...ask('VENDOR@naamfoundation.org')), answer);
  for (const [i, role] of ['admin', 'subadmin', 'driver', 'coordinator'].entries()) {
    assert.deepEqual(await ok(...ask(mail(role).toUpperCase())), answer);
    await waitFor(i + 1);
    assert.equal(mails[i].to, mail(role));
    assert.equal(mails[i].auth, '\0sender@example.invalid\0abcdefgh');
    const code = otpOf(mails[i]);
    assert.ok(!JSON.stringify((await pool.query('SELECT * FROM email_otp_master')).rows).includes(`"${code}"`));
    await fails(400, /wrong or has expired/, ...verify(role, wrong(code).repeat(2).slice(0, 6) === code ? '333333' : wrong(code).repeat(2).slice(0, 6)));
    const { ticket } = await ok(...verify(role, code));
    await fails(400, /wrong or has expired/, ...verify(role, code)); // the OTP works once
    token.ticket = ticket;
    await fails(401, /./, 'ticket', 'GET', '/kits'); // a ticket is not a login
    await fails(400, /start again/, ...change(token[role])); // and a login is not a ticket
    await fails(400, /start again/, ...change(`${ticket}x`));
    await fails(400, /New password: minimum 8/, ...change(ticket, 'short'));
    await ok(...change(ticket));
    await fails(400, /start again/, ...change(ticket, 'second-password')); // the ticket works once
    await fails(401, /new password/, role, 'GET', '/kits');
    token[role] = (await ok(null, 'POST', '/auth/login', { login: mail(role), password: 'email-password' })).token;
    token[role] = (await ok(role, 'POST', '/auth/password', { old_password: 'email-password', new_password: 'test-password' })).token;
  }

  // One email a minute, and 5 in an hour
  const minuteLater = () => pool.query("UPDATE email_otp_master SET sent_at = sent_at - interval '1 minute' WHERE user_id = 3");
  const { makeEmailOtp } = await import('../src/services/passwordReset.js');
  assert.equal(await makeEmailOtp(pool, 3), null);
  for (let i = 0; i < 4; i += 1) { await minuteLater(); assert.match(await makeEmailOtp(pool, 3), /^\d{6}$/); }
  await minuteLater();
  assert.equal(await makeEmailOtp(pool, 3), null);
  await pool.query("UPDATE email_otp_master SET hour_start = now() - interval '61 minutes' WHERE user_id = 3");
  const last = await makeEmailOtp(pool, 3);
  // 5 wrong tries, or 10 minutes, end an OTP
  await pool.query("UPDATE email_otp_master SET attempts = 5 WHERE user_id = 3");
  await fails(400, /wrong or has expired/, ...verify('driver', last));
  await pool.query("UPDATE email_otp_master SET attempts = 0, expires_at = now() WHERE user_id = 3");
  await fails(400, /wrong or has expired/, ...verify('driver', last));

  // When the mailbox does not work, the next person is told to ask the admin
  mailWorks = false;
  await ok(...ask(mail('coordinator2')));
  for (let i = 0; i < 100 && !refused; i += 1) await new Promise((r) => { setTimeout(r, 20); });
  await new Promise((r) => { setTimeout(r, 100); });
  await fails(503, /Ask your admin/, ...ask('nobody@example.invalid'));
  mailWorks = true;
});

test('messages name the wrong field', async () => {
  await fails(409, /mobile number already exists/, 'admin', 'POST', '/users', { full_name: 'X', mobile: '9822010001', role: 'VENDOR' });
  await fails(400, /^Mobile number: Enter a valid/, 'admin', 'POST', '/users', { full_name: 'X', mobile: '123', role: 'VENDOR' });
  await fails(400, /^Trip date: required/, 'admin', 'POST', '/trips', { vehicle_id: 1, driver_id: 3, trip_date: '', assignments: [] });
  await fails(400, /^Email: not a valid email/, 'admin', 'POST', '/users', { full_name: 'X', mobile: '9811111199', role: 'VENDOR', email: 'abc' });
});

test('godowns and villages keep taluka, district and pincode', async () => {
  const place = { taluka: 'Haveli', district: 'Pune', pincode: '411001', latitude: 18.5, longitude: 73.8 };
  for (const [route, name, key] of [['/godowns', 'godown_name', 'godown_id'], ['/villages', 'village_name', 'village_id']]) {
    const made = await ok('subadmin', 'POST', route, { [name]: 'Address Test', ...place });
    assert.deepEqual([made.taluka, made.district, made.pincode], ['Haveli', 'Pune', '411001']);
    for (const pincode of ['41100', '4110011', '011001', '41100A']) await fails(400, /^Pincode: must be 6 digits/, 'admin', 'PUT', `${route}/${made[key]}`, { pincode });
    await ok('admin', 'PUT', `${route}/${made[key]}`, { pincode: '413102' });
    assert.equal((await ok('admin', 'GET', route)).find((r) => r[key] === made[key]).pincode, '413102');
    assert.equal((await ok('admin', 'PUT', `${route}/${made[key]}`, { pincode: null })).pincode, null);
    await ok('admin', 'POST', route, { [name]: 'No Address', latitude: 18.5, longitude: 73.8 }); // still optional
  }
});

test('a beneficiary keeps taluka, district and pincode', async () => {
  const person = { full_name: 'Address Person', mobile: '9811111177', aadhaar: '000077778888', village_id: 1, nm_id: 4 };
  const made = await ok('subadmin', 'POST', '/beneficiaries', { ...person, taluka: 'Mulshi', district: 'Pune', pincode: '412115' });
  const route = `/beneficiaries/${made.beneficiary_id}`;
  const saved = async (who) => (await ok(who, 'GET', '/beneficiaries')).find((b) => b.beneficiary_id === made.beneficiary_id);
  for (const who of ['admin', 'coordinator']) {
    const b = await saved(who);
    assert.deepEqual([b.taluka, b.district, b.pincode], ['Mulshi', 'Pune', '412115']);
    assert.equal(b.aadhaar_hash, undefined);
  }
  for (const pincode of ['41211', '4121155', '012115', '41211A']) await fails(400, /^Pincode: must be 6 digits/, 'admin', 'PUT', route, { pincode });
  await ok('admin', 'PUT', route, { pincode: null });
  assert.equal((await saved('admin')).pincode, null);
  await ok('admin', 'POST', '/beneficiaries', { ...person, aadhaar: '000077779999' }); // still optional
});

test('a beneficiary can be saved without Aadhaar, but not twice', async () => {
  const person = { full_name: 'No Aadhaar', mobile: '9811111188', village_id: 1, nm_id: 4 };
  const made = await ok('admin', 'POST', '/beneficiaries', person);
  assert.equal(made.aadhaar, null);
  const route = `/beneficiaries/${made.beneficiary_id}`;
  for (const aadhaar of ['', null, undefined, '000066661111']) await fails(409, /already in the system/, 'subadmin', 'POST', '/beneficiaries', { ...person, full_name: 'no  AADHAAR', aadhaar });
  const other = await ok('admin', 'POST', '/beneficiaries', { ...person, village_id: 2, aadhaar: '' }); // another village
  await fails(409, /already in the system/, 'admin', 'PUT', `/beneficiaries/${other.beneficiary_id}`, { village_id: 1 });
  await fails(400, /12-digit Aadhaar/, 'admin', 'PUT', route, { aadhaar: '123' });
  assert.equal((await ok('admin', 'PUT', route, { aadhaar: '0000 6666 1111' })).aadhaar, 'XXXX-XXXX-1111'); // added later
  assert.equal((await ok('admin', 'PUT', route, { aadhaar: '', mobile: '9811111189' })).aadhaar, 'XXXX-XXXX-1111'); // empty keeps it
  await fails(409, /Aadhaar number already exists/, 'admin', 'POST', '/beneficiaries', { ...person, full_name: 'Other', aadhaar: '000066661111' });
});

test('people from a file are linked when their village or coordinator is added later', async () => {
  const rows = ['Chichkhandi', ' chichkhandi ', 'Chichkhandi'].map((village, i) => ({
    row: i + 2, full_name: `Later ${i}`, mobile: `981111140${i}`, village, coordinator: ['Ashok Hatangade', 'ashok  hatangade', '98111 11499'][i], ...(i === 1 && { taluka: 'Own' }),
  }));
  const load = (save = true) => ok('admin', 'POST', '/beneficiaries/import', { save, rows });
  const result = await load();
  assert.deepEqual([result.added, result.problems], [3, []]);
  assert.deepEqual(result.notLinked.villages, [{ name: 'Chichkhandi', count: 3, same: 0 }]);
  const saved = async (role = 'admin') => (await ok(role, 'GET', '/beneficiaries')).filter((b) => b.full_name.startsWith('Later ')).sort((a, b) => a.mobile - b.mobile);
  assert.deepEqual((await saved()).map((b) => [b.village_id, b.village_name, b.nm_id]), [[null, 'Chichkhandi', null], [null, 'chichkhandi', null], [null, 'Chichkhandi', null]]);
  assert.equal((await load()).added, 0); // nobody twice
  await ok('admin', 'PUT', `/beneficiaries/${(await saved())[0].beneficiary_id}`, { full_name: 'Later 0', mobile: '9811111400' }); // can be edited

  const village = await ok('admin', 'POST', '/villages', { village_name: 'CHICHKHANDI', taluka: 'Mulshi', district: 'Pune', pincode: '412115', latitude: 18.5, longitude: 73.7 });
  const nm = await ok('admin', 'POST', '/users', { full_name: 'Ashok Hatangade', mobile: '9811111499', role: 'FIELD_EXECUTIVE', password: 'test-password' });
  const now = await saved();
  assert.ok(now.every((b) => b.village_id === village.village_id && b.village_name === 'CHICHKHANDI' && b.nm_id === nm.user_id && b.nm_name === 'Ashok Hatangade'));
  assert.deepEqual(now.map((b) => [b.taluka, b.pincode]), [['Mulshi', '412115'], ['Own', '412115'], ['Mulshi', '412115']]);
  assert.equal((await load()).added, 0); // still nobody twice
  token.ashok = (await ok(null, 'POST', '/auth/login', { login: '9811111499', password: 'test-password' })).token;
  assert.equal((await saved('ashok')).length, 3); // the new coordinator sees them at once
});

test('the long list of beneficiaries is sent again only after a change', async () => {
  const get = (role, etag) => fetch(`${base}/beneficiaries`, { headers: { Authorization: `Bearer ${token[role]}`, ...(etag && { 'If-None-Match': etag }) } });
  const etag = (await get('admin')).headers.get('etag');
  assert.equal((await get('admin', etag)).status, 304);
  assert.equal((await get('admin', `W/${etag}`)).status, 304);
  assert.equal((await get('coordinator', etag)).status, 200); // every user has their own list
  const { village_name: name } = (await ok('admin', 'GET', '/villages')).find((v) => v.village_id === 2);
  await ok('admin', 'PUT', '/villages/2', { village_name: 'New name' }); // the list shows the village too
  const changed = await get('admin', etag);
  assert.equal(changed.status, 200);
  assert.ok((await changed.text()).includes('New name'));
  await ok('admin', 'PUT', '/villages/2', { village_name: name });
});

test('many beneficiaries can be added from a file', async () => {
  const route = '/beneficiaries/import';
  const place = { latitude: 18.5, longitude: 73.8 };
  await ok('admin', 'POST', '/villages', { village_name: 'Twin', taluka: 'Mulshi', district: 'Pune', pincode: '412115', ...place });
  await ok('admin', 'POST', '/villages', { village_name: 'Twin', taluka: 'Baramati', district: 'Pune', ...place });
  const row = (n, extra) => ({ row: n, full_name: `File ${n}`, mobile: '98111 11301', aadhaar: `0000 9999 ${1000 + n}`, village: ' rihe ', coordinator: 'suresh  DESHPANDE', ...extra });
  const rows = [
    row(2), row(3, { coordinator: '+91 98231 55202', taluka: 'Own', pincode: '411001' }), row(4, { village: 'Twin', taluka: 'mulshi' }),
    row(5, { aadhaar: '000099991002' }), row(6, { village: 'Twin' }), row(7, { village: 'Nowhere', coordinator: 'Ramesh Shinde', mobile: '12' }),
    row(8, { aadhaar: '1.23457E+11', mobile: '9.811111112E+09' }), row(9, { full_name: ' ', pincode: '12' }), row(10, { village: '', coordinator: '', aadhaar: '' }),
    row(11, { aadhaar: '000000000001' }),
  ];
  const count = async () => (await ok('admin', 'GET', '/beneficiaries')).length;
  const before = await count();
  const check = await ok('subadmin', 'POST', route, { rows });
  assert.deepEqual([check.total, check.ready, check.added, await count()], [10, 5, 0, before]);
  const why = Object.fromEntries(check.problems.map((p) => [p.row, p.message]));
  assert.deepEqual(Object.keys(why), ['5', '7', '8', '9', '11']);
  assert.match(why[5], /Same Aadhaar number as row 2/);
  // A village or coordinator that is not in the system, or not given, stops nobody
  assert.deepEqual(check.notLinked, { villages: [{ name: 'Twin', count: 1, same: 2 }, { name: '', count: 1, same: 0 }], coordinators: [{ name: '', count: 1, same: 0 }] });
  assert.match(why[7], /10-digit mobile number$/);
  assert.match(why[8], /Mobile number: Excel has shortened.*Aadhaar number: Excel has shortened/);
  assert.match(why[9], /Full name: required.*Pincode: must be 6 digits/);
  assert.match(why[11], /already in the system/);

  const [one, two] = await Promise.all([ok('admin', 'POST', route, { save: true, rows }), ok('subadmin', 'POST', route, { save: true, rows })]);
  assert.equal(one.added + two.added, 5); // two admins at the same moment add nobody twice
  assert.equal(await count(), before + 5);
  const made = Object.fromEntries((await ok('admin', 'GET', '/beneficiaries')).filter((b) => b.full_name.startsWith('File ')).map((b) => [b.full_name, b]));
  assert.deepEqual(['nm_id', 'village_name', 'taluka', 'district', 'mobile', 'aadhaar'].map((k) => made['File 2'][k]), [4, 'Rihe', 'Mulshi', 'Pune', '9811111301', 'XXXX-XXXX-1002']);
  assert.deepEqual(['nm_id', 'taluka', 'district', 'pincode'].map((k) => made['File 3'][k]), [5, 'Own', 'Pune', '411001']);
  assert.equal(made['File 4'].pincode, '412115');
  assert.ok(!JSON.stringify((await pool.query('SELECT * FROM beneficiary_master')).rows).includes('000099991002'));

  // Without Aadhaar: the same name, mobile and village is the same person
  const none = { aadhaar: '' };
  const people = [
    row(2, { full_name: 'Asha  Patil', ...none }), row(3, { full_name: 'asha patil', ...none }), row(4, { full_name: 'Asha Patil', aadhaar: '000099995004' }),
    row(5, { full_name: 'Asha Patil', mobile: '9811111302', ...none }), row(6, { full_name: 'File 2', ...none }), row(7, { full_name: 'Asha Patil', village: 'Baramati', ...none }),
  ];
  const [first, again] = [await ok('admin', 'POST', route, { save: true, rows: people }), await ok('admin', 'POST', route, { save: true, rows: people })];
  assert.equal(first.added, 3);
  assert.deepEqual(first.problems.map((p) => p.row), [3, 4, 6]);
  assert.match(first.problems[0].message, /Same name, mobile number and village as row 2/);
  assert.match(first.problems[2].message, /same name, mobile number and village is already/);
  assert.equal(again.added, 0);
  const both = await Promise.all(['admin', 'subadmin'].map((who) => ok(who, 'POST', route, { save: true, rows: [row(2, { full_name: 'At once', ...none })] })));
  assert.equal(both[0].added + both[1].added, 1);

  const many = Array.from({ length: 30000 }, (_, i) => row(i + 2, { full_name: `नमुना लाभार्थी ${i}`, aadhaar: String(500000000000 + i) }));
  assert.equal((await ok('admin', 'POST', route, { save: true, rows: many })).added, 30000);
  assert.equal((await ok('admin', 'POST', route, { save: true, rows: many })).added, 0);
  await fails(400, /at most 30,000/, 'admin', 'POST', route, { rows: [...many, row(1)] });
  await fails(400, /no beneficiaries/, 'admin', 'POST', route, { rows: [] });
  await fails(403, /permission/, 'coordinator', 'POST', route, { rows });
  await fails(401, /log in/, null, 'POST', route, { rows });
  assert.equal((await api('admin', 'POST', '/beneficiaries', { full_name: 'x'.repeat(300000) })).status, 413); // other requests keep the small limit
});

test('bad input never crashes the server', async () => {
  const big = new FormData();
  big.append('photo', new Blob([Buffer.alloc(9 * 1024 * 1024)]), 'big.jpg');
  assert.equal((await api('driver', 'POST', '/trips/1/dispatch', big)).status, 400);
  const fake = form({ seal_number: 'X', latitude: 1, longitude: 1 }, false);
  fake.append('photo', new Blob(['not an image']), 'x.jpg');
  await fails(400, /valid image/, 'driver', 'POST', '/trips/1/dispatch', fake);
  for (const route of ['/users/abc', '/users/99999999999', '/users/0']) assert.equal((await api('admin', 'PUT', route, { full_name: 'x' })).status, 400);
  assert.equal((await api('admin', 'GET', '/photos/..%2F.env')).status, 404);
  assert.equal((await api('admin', 'POST', '/villages', { village_name: "'; DROP TABLE user_master;--", latitude: 1, longitude: 1 })).status, 201);
  assert.equal((await api('admin', 'GET', '/users')).status, 200);
  const res = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
});

test('error messages are clear and never show technical details', async () => {
  await fails(404, /^Photo not found$/, 'admin', 'GET', '/photos/00000000-0000-0000-0000-000000000000.jpg');
  await fails(400, /cannot be saved/, 'admin', 'POST', '/villages', { village_name: 'a\u0000b', latitude: 1, longitude: 1 });
  const send = async (body) => {
    const res = await fetch(`${base}/villages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.admin}` }, body });
    return [res.status, (await res.json()).message];
  };
  assert.deepEqual(await send('{bad'), [400, 'The request is not valid']);
  assert.deepEqual(await send(JSON.stringify({ a: 'x'.repeat(300000) })), [413, 'Too much data was sent']);

  const realQuery = pool.query;
  try {
    for (const [code, status, message] of [['ENOSPC', 507, /disk of the server is full/], ['53100', 507, /disk/], ['ECONNREFUSED', 503, /database is not answering/], ['OTHER', 500, /^Something went wrong on the server$/]]) {
      pool.query = async () => { throw Object.assign(new Error('secret detail'), { code }); };
      await fails(status, message, 'admin', 'GET', '/kits');
    }
  } finally {
    pool.query = realQuery;
  }
  await ok('admin', 'GET', '/kits'); // works again by itself
});
