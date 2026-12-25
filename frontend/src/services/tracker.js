// The GPS of the driver during a trip.
import { api, getLocation } from './api';

// Set by the Android app (android/). It sends the GPS by itself, also with the screen off or after logout.
const app = window.NaamApp;
export const IN_ANDROID_APP = Boolean(app);

const OLD_MS = 15000; // an older position is not sent: it would show the vehicle at a wrong place

// next() gives the newest position [latitude, longitude], or null when the Android app sends it
export const startTracker = () => (app ? appTracker() : pageTracker());

function appTracker() {
  let askedAt = 0;
  return {
    next: async () => {
      const { running, error } = JSON.parse(app.status());
      // Always once at the start: another driver may have used this phone before
      if (!askedAt || (!running && Date.now() - askedAt > 10000)) {
        askedAt = Date.now();
        app.start((await api.post('/trips/tracking-token')).token);
      }
      if (error) throw new Error(error);
      return null;
    },
    stop: () => {}, // the app stops by itself after the last village
  };
}

function pageTracker() {
  let last = null;
  // Keeps the GPS on, so a new position is always ready
  const id = navigator.geolocation?.watchPosition(
    ({ coords, timestamp }) => { last = { place: [coords.latitude, coords.longitude], at: timestamp }; },
    () => { last = null; },
    { enableHighAccuracy: true, maximumAge: 0 }
  );
  return {
    next: async () => {
      if (last && Date.now() - last.at < OLD_MS) return last.place;
      const { latitude, longitude } = await getLocation(); // the first position, or a vehicle that stands still
      return [latitude, longitude];
    },
    stop: () => navigator.geolocation?.clearWatch(id),
  };
}
