# NAAM Backend

Node.js + Express + PostgreSQL. Everything used here is free. SMS OTPs are a mock: no SMS is sent. The OTP of "Forgot password" is really sent, by email.

## Start
1. Open `.env` and replace `YOUR_PASSWORD` in `DATABASE_URL` with your PostgreSQL password
   (write special characters in URL form, for example `@` as `%40`).
2. `npm install`
3. `npm run db:setup` creates the database `naam_db`, the tables and demo data. Run it again after an update: it upgrades old tables and keeps your data.
4. `npm run dev` starts http://localhost:5000

Demo logins: `admin@`, `subadmin@`, `driver@`, `coordinator@`, `coordinator2@` + `naamfoundation.org`.
The password is `SEED_PASSWORD` in `.env`. Change these before real use.

## Email for "Forgot password" (free)
1. Use a Gmail account of the foundation. Turn on 2-Step Verification, then make an app password at https://myaccount.google.com/apppasswords
2. In `.env` set `SMTP_USER` (the Gmail address) and `SMTP_PASS` (the app password, not the normal password). Restart the backend.
3. `npm run mail-test -- you@example.com` sends a test email.

Every user needs a real email. The demo users have made-up ones: change them before real use.
Another mail provider: also set `SMTP_HOST` and `SMTP_PORT` (encrypted port, normally 465).

## A Superadmin forgot the password
Another Superadmin can make a code in Users & Roles. If there is none, run this on the server computer:
`npm run reset-code -- 9822010001` (mobile number or email), then use the code on the login page.

## Folders
| Place | Use |
|---|---|
| `db/schema.sql` | All tables |
| `src/routes` | APIs: `auth`, `masters`, `trips`, `assignments` |
| `src/services/otp.js` | Mock OTP. Add the real SMS provider here later |
| `src/services/photo.js` | Puts the geotag on photos |
| `uploads` | Saved photos |

## APIs (all start with `/api`, send `Authorization: Bearer <token>`)
| API | Who | Use |
|---|---|---|
| `POST /auth/login` `{login, password}` | All | `login` is email or mobile |
| `POST /auth/password` `{old_password, new_password}` | All | Ends every other login of this user. Returns a new token |
| `GET /auth/me` | All | Logged-in user |
| `POST /auth/forgot` `{login}` | No login needed | Asks an admin for help. The answer is the same when the account does not exist |
| `POST /auth/forgot/email` `{email}` | No login needed | Sends a 6-digit OTP: 10 minutes, 5 tries, works once. One email a minute, 5 an hour |
| `POST /auth/forgot/verify` `{login, code}` | No login needed | `code` is the OTP, or the code of an admin (30 minutes). Returns a `ticket` |
| `POST /auth/forgot/password` `{ticket, new_password}` | No login needed | Works once, for 10 minutes. Ends every old login |
| `GET /auth/resets`, `POST /auth/resets/:id/code`, `DELETE /auth/resets/:id` | Admins | Open requests, make a code, remove a request. `:id` is the user. A Sub-admin cannot help admins |
| `GET, POST, PUT /:id, DELETE /:id` on `/users /vehicles /godowns /villages /kits /beneficiaries` | Admins | Superadmin only: `PUT {is_active}` activates or deactivates, DELETE erases a record that nothing uses (else 409). Coordinators can GET their own beneficiaries |
| `POST /beneficiaries/import` `{save, rows:[{row, full_name, mobile, aadhaar, village, taluka, district, pincode, coordinator}]}` | Admins | Rows of an Excel file, at most 2000. `save: false` only checks them. Good rows are added, the others come back in `problems` with the reason |
| `GET /trips`, `GET /trips/:id` | Admins, driver | Driver sees own trips |
| `POST /trips` `{vehicle_id, driver_id, trip_date, seal_number, assignments:[{nm_id, village_id, kits:[{kit_id, quantity}]}]}` | Admins | Create trip. One assignment = one stop. All kits must be from one godown |
| `POST /trips/:id/cancel` `{reason}` | Admins | On the road a reason is needed. Only stops without kits are cancelled |
| `POST /trips/:id/dispatch` form: `seal_number, latitude, longitude, photo` | Driver | Stage 1 |
| `POST /trips/:id/location` `{latitude, longitude}` | Driver | Live map. Also marks every stop inside its village area as arrived and creates its OTP |
| `GET /assignments`, `GET /assignments/:id` | All | Own records only |
| `POST /assignments/:id/arrive` `{latitude, longitude}` | Driver | Stage 2, creates `nm_otp` |
| `POST /assignments/:id/handover` form: `otp, kits, remarks, latitude, longitude, photo` | Coordinator | Stage 3. `kits` is JSON text: `[{"kit_id":1,"received_quantity":5}]` |
| `POST /assignments/:id/resolve` `{notes}` | Admins | Clear a mismatch |
| `POST /assignments/:id/send-otp` `{beneficiary_id, other_village}` | Coordinator | Returns `mock_otp`. `other_village: true` confirms that kits of another village are used |
| `POST /assignments/:id/distribute` form: `beneficiary_id, kit_ids, otp, latitude, longitude, photo` | Coordinator | Stage 4. `kit_ids` is JSON text: `[1,2]` |
| `POST /assignments/:id/lock` | Superadmin | Stage 5, certificate number |
| `GET /photos/:name` | Own records | Photo file |
| `GET /distributions` | Admins, coordinator | Kits given to beneficiaries |
| `GET /dashboard` | Admins | Counts |

Errors always look like `{ "message": "Wrong OTP" }`.

## Test
Set `TEST_DATABASE_URL` to an empty database with "test" in its name, then run `npm test`.
