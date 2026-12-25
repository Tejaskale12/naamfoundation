# NAAM Foundation - Kit Distribution

- `backend/` Node.js + PostgreSQL API (details in `backend/README.md`)
- `frontend/` React website

## First time only
1. Put your PostgreSQL password in `backend/.env`.
2. `cd backend`, then `npm install`, then `npm run db:setup`
3. `cd frontend`, then `npm install`

## Every time (two terminals)
1. `npm --prefix backend run dev` starts the API on http://localhost:5000
2. `npm --prefix frontend run dev` starts the website on http://localhost:5173

## Good to know
- OTPs are mock: no SMS is sent and nothing is paid. The OTP is shown on the screen.
- `VITE_DEMO_MODE=true` in `frontend/.env` shows the test buttons (Demo Photo, Test Drive). Set it to `false` for real use.
- On a real phone, the camera and GPS work only on an `https://` address.

## Android app of the driver (`android/`)

A web page cannot send the GPS while the screen is off, so drivers use this small app. It shows the same website.
During a trip it sends the GPS every 2 seconds to `POST /api/tracking`, also with the screen off or after logout.
It shows a notification all the time and stops by itself after the last village.

- Build: `node android/build.mjs` makes `android/naam-driver.apk`. It uses the installed Android SDK and Java, and downloads nothing.
- Install: copy the APK to the phone and open it. The first start asks for the website address. It must be `https://`;
  `http://` works only inside the same Wi-Fi, and there the camera does not work.
- Keep a copy of `android/signing/` and never share it: without this key, updates cannot be installed over the old app.
- Limits: a phone that is switched off, has no internet or has location turned off cannot send. After "Force stop" or a restart,
  the driver must open the app once. There is no iPhone app.
