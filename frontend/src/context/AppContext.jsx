import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { nextTestPlace } from '../services/roadRoute';
import { DELIVERY_STATUSES } from '../utils/geoAndFormat';
import { every } from '../services/timer';
import { DEMO_MODE, api, changePassword as sendNewPassword, clearLists, clearPhotos, getLocation, getLongList, getToken, setToken } from '../services/api';
import { IN_ANDROID_APP, startTracker } from '../services/tracker';
import * as map from '../services/mappers';

const AppContext = createContext(null);
const GPS_MS = 2000; // how often the driver's phone sends its position
const LIVE_MS = 2000; // how often every screen gets the position of the vehicles
const TEST_DRIVE_KEY = 'naam_test_drive';
const TEST_KMPH = 40; // normal speed of the test drive
const REFRESH_MS = 10000; // how often the screens get new data
const EMPTY = {
  users: [], trucks: [], godowns: [], villages: [], kits: [], beneficiaries: [], deliveries: [], cancelled: [], distributions: [], resetRequests: [],
  off: { trucks: [], godowns: [], villages: [], kits: [], beneficiaries: [] }, // deactivated records
};
const isServerDown = (error) => !error.status || error.status >= 500;

const nameOf = (row) => row.fullName || row.regNumber || row.title || row.name;

const homeView = (role) => (role === 'Admin' ? 'dashboard' : 'mobile-simulator');

// Loads only the lists this role is allowed to see
async function loadData(role) {
  const get = (allowed, path, convert) => (allowed ? api.get(path).then((rows) => rows.map(convert)) : []);
  const admin = role === 'Admin';
  const coordinator = role === 'NM Coordinator';
  const [users, trucks, godowns, villages, kits, beneficiaries, distributions, resetRequests, assignments] = await Promise.all([
    get(admin, '/users', map.toUser),
    get(admin, '/vehicles', (v) => ({ ...map.toTruck(v), active: v.is_active })),
    get(true, '/godowns', (g) => ({ ...map.toGodown(g), active: g.is_active })),
    get(true, '/villages', (v) => ({ ...map.toVillage(v), active: v.is_active })),
    get(true, '/kits', (k) => ({ ...map.toKit(k), active: k.is_active })),
    admin || coordinator ? getLongList('/beneficiaries', (b) => ({ ...map.toBeneficiary(b), active: b.is_active })) : [],
    get(admin || coordinator, '/distributions', map.toDistribution),
    get(admin, '/auth/resets', map.toResetRequest),
    api.get('/assignments'),
  ]);
  const active = (rows) => rows.filter((row) => row.active);
  const off = (rows) => rows.filter((row) => !row.active);
  return {
    users, distributions, resetRequests, trucks: active(trucks), godowns: active(godowns), villages: active(villages),
    kits: active(kits), beneficiaries: active(beneficiaries), ...toStops(assignments),
    off: { trucks: off(trucks), godowns: off(godowns), villages: off(villages), kits: off(kits), beneficiaries: off(beneficiaries) },
  };
}

const toStops = (rows) => ({ deliveries: map.toDeliveries(rows), cancelled: map.toCancelledDeliveries(rows) });

// The newest position of a trip stays, also when an older answer of the server comes later
const moveTrucks = (deliveries, places) => deliveries.map((d) => {
  const place = d.onTheWay && places[d.tripId];
  return place && place.at > d.locationAt ? { ...d, currentCoords: place.coords, locationAt: place.at } : d;
});

function photoForm(photo, fields) {
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) form.append(key, String(value));
  });
  form.append('latitude', String(photo.latitude));
  form.append('longitude', String(photo.longitude));
  form.append('photo', photo.blob, 'photo.jpg');
  return form;
}

export function AppProvider({ children }) {
  const [data, setData] = useState(EMPTY);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));
  const [activeView, setActiveView] = useState('dashboard');
  const [auditDeliveryId, setAuditDeliveryId] = useState(null);
  const [auditTrail, setAuditTrail] = useState([]);
  const [certificateDeliveryId, setCertificateDeliveryId] = useState(null);
  const [selectedMapDeliveryId, setSelectedMapDeliveryId] = useState(null);
  const [toasts, setToasts] = useState([]);
  // Demo mode only: { deliveryId, speed }. Kept after a page refresh, so a test drive does not change to real GPS half way.
  const [testDrive, saveTestDrive] = useState(() => (DEMO_MODE ? JSON.parse(sessionStorage.getItem(TEST_DRIVE_KEY)) : null));
  const setTestDrive = useCallback((value) => {
    if (value) sessionStorage.setItem(TEST_DRIVE_KEY, JSON.stringify(value));
    else sessionStorage.removeItem(TEST_DRIVE_KEY);
    saveTestDrive(value);
  }, []);
  const [offline, setOffline] = useState(false); // the server does not answer, so the screen shows old data
  const [serverDown, setServerDown] = useState(false); // the page was opened, but the server does not answer yet
  const loadNumber = useRef(0); // changes at login and logout
  const asked = useRef(0); // every load gets a number, so an older answer never replaces a newer one
  const shown = useRef({ all: 0, deliveries: 0 });
  const places = useRef({}); // the last known position of every trip on the road: { [tripId]: { coords, at } }
  const waitingStops = useRef('');

  // ---------- Messages ----------
  const dismissToast = useCallback((id) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);
  const addToast = useCallback((type, title, message = '') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
    setTimeout(() => dismissToast(id), type === 'warning' ? 20000 : 4500); // a warning must not be missed
  }, [dismissToast]);

  // ---------- Login ----------
  const logout = useCallback(() => {
    loadNumber.current += 1; // ignore answers that are still on the way
    setToken(null);
    clearPhotos();
    clearLists();
    setCurrentUser(null);
    setData(EMPTY);
    setAuditDeliveryId(null);
    setCertificateDeliveryId(null);
    setSelectedMapDeliveryId(null);
    places.current = {};
    waitingStops.current = '';
    setTestDrive(null);
    setOffline(false);
  }, [setTestDrive]);

  const showError = useCallback((error, title = 'Not Saved') => {
    if (error.status === 401 && getToken()) {
      logout();
      addToast('error', 'Please Log In Again', error.message);
    } else {
      addToast('error', title, error.message);
    }
  }, [addToast, logout]);

  const openSession = useCallback(async (user) => {
    const me = map.toCurrentUser(user);
    const number = (loadNumber.current += 1);
    const loaded = await loadData(me.role);
    if (number !== loadNumber.current) return;
    setData(loaded);
    setCurrentUser(me);
    setActiveView(homeView(me.role));
  }, []);

  const login = useCallback(async (loginName, password) => {
    try {
      const { token, user } = await api.post('/auth/login', { login: loginName, password });
      setToken(token);
      await openSession(user);
      return true;
    } catch (error) {
      setToken(null);
      addToast('error', 'Login Failed', error.message);
      return false;
    }
  }, [addToast, openSession]);

  // Keeps the user logged in after the page is refreshed
  useEffect(() => {
    if (!getToken()) return undefined;
    let timer;
    let stopped = false;
    const start = async () => {
      try {
        await openSession(await api.get('/auth/me'));
      } catch (error) {
        if (stopped) return;
        if (isServerDown(error)) { // the login is still good, so wait for the server
          setServerDown(true);
          timer = setTimeout(start, 5000);
          return;
        }
        showError(error, 'Could Not Load');
      }
      setLoading(false);
    };
    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [openSession, showError]);

  // ---------- Loading data ----------
  const role = currentUser?.role;
  // Remembers whether the server answers, to warn the user when the screen is old
  const watchServer = useCallback((request) => request.then(
    (answer) => { setOffline(false); return answer; },
    (error) => { if (isServerDown(error)) setOffline(true); throw error; }
  ), []);
  const refresh = useCallback(async () => {
    if (!role) return;
    const session = loadNumber.current;
    const number = (asked.current += 1);
    const loaded = await watchServer(loadData(role));
    if (session !== loadNumber.current || number < shown.current.all) return;
    shown.current.all = number;
    const hasNewer = number < shown.current.deliveries;
    if (!hasNewer) shown.current.deliveries = number;
    loaded.deliveries = moveTrucks(loaded.deliveries, places.current);
    setData((prev) => (hasNewer ? { ...loaded, deliveries: prev.deliveries, cancelled: prev.cancelled } : loaded));
  }, [role, watchServer]);

  // Only the deliveries, with the vehicle's position. Small, so it can be loaded often.
  const refreshLive = useCallback(async () => {
    const session = loadNumber.current;
    const number = (asked.current += 1);
    const rows = await watchServer(api.get('/assignments'));
    if (session !== loadNumber.current || number < shown.current.deliveries) return;
    shown.current.deliveries = number;
    const stops = toStops(rows);
    setData((prev) => ({ ...prev, ...stops, deliveries: moveTrucks(stops.deliveries, places.current) }));
  }, [watchServer]);

  // Only where the vehicles are. When a trip started or a stop was reached, the deliveries are loaded too.
  const refreshPlaces = useCallback(async () => {
    const session = loadNumber.current;
    const trips = await watchServer(api.get('/trips/live'));
    if (session !== loadNumber.current) return;
    trips.forEach((t) => {
      if (t.location_at && !(places.current[t.trip_id]?.at >= t.location_at)) {
        places.current[t.trip_id] = { coords: [t.current_latitude, t.current_longitude], at: t.location_at };
      }
    });
    setData((prev) => {
      const deliveries = moveTrucks(prev.deliveries, places.current);
      return deliveries.some((d, i) => d !== prev.deliveries[i]) ? { ...prev, deliveries } : prev; // nothing moved: nothing to draw
    });
    const waiting = trips.map((t) => `${t.trip_id}:${t.waiting}`).join();
    if (waiting === waitingStops.current) return;
    await refreshLive();
    waitingStops.current = waiting; // only when it worked, so it is tried again after an error
  }, [watchServer, refreshLive]);
  useEffect(() => {
    if (!role) return undefined;
    // Also when another page is in front: the request is very small, and an arrival must not be shown late
    let busy = false; // on a slow connection the next question waits for the answer
    return every(LIVE_MS, async () => {
      if (busy) return;
      busy = true;
      await refreshPlaces().catch((error) => error.status === 401 && showError(error));
      busy = false;
    });
  }, [role, refreshPlaces, showError]);

  useEffect(() => {
    if (!role) return undefined;
    const update = () => {
      if (!document.hidden) refresh().catch((error) => error.status === 401 && showError(error));
    };
    const stop = every(REFRESH_MS, update);
    document.addEventListener('visibilitychange', update); // at once when the user comes back to this tab
    return () => {
      stop();
      document.removeEventListener('visibilitychange', update);
    };
  }, [role, refresh, showError]);

  // Runs one change, then reloads. Returns the server's answer, or null if it failed.
  const save = useCallback(async (action, title, message = '', failTitle = undefined) => {
    let result;
    try {
      result = await action();
    } catch (error) {
      showError(error, failTitle);
      return null;
    }
    addToast('success', title, message);
    await refresh().catch((error) => showError(error, 'Saved, But Could Not Reload'));
    return result;
  }, [addToast, refresh, showError]);

  // ---------- Lists used by the screens ----------
  const { godowns, villages, kits, users, beneficiaries, distributions: beneficiaryDistributions } = data;

  const withTrail = useCallback((d) => (d.id === auditDeliveryId ? { ...d, auditTrail } : d), [auditDeliveryId, auditTrail]);
  const deliveries = useMemo(() => data.deliveries.map(withTrail), [data.deliveries, withTrail]);
  const cancelledDeliveries = useMemo(() => data.cancelled.map(withTrail), [data.cancelled, withTrail]);

  // The trip that a vehicle or driver is on now
  const openTrip = useCallback(
    (key, id) => data.deliveries.find((d) => d[key] === id && ['CREATED', 'IN_TRANSIT'].includes(d.tripStatus)),
    [data.deliveries]
  );
  const trucks = useMemo(() => data.trucks.map((truck) => {
    const trip = openTrip('truckId', truck.id);
    return { ...truck, status: !trip ? 'Available' : trip.tripStatus === 'IN_TRANSIT' ? 'In Transit' : 'Assigned' };
  }), [data.trucks, openTrip]);
  const drivers = useMemo(() => users.filter((u) => u.role === 'Driver' && u.active).map((driver) => {
    const trip = openTrip('driverId', driver.id);
    return { ...driver, status: !trip ? 'Available' : trip.tripStatus === 'IN_TRANSIT' ? 'On Trip' : 'Assigned' };
  }), [users, openTrip]);

  const getKitStockStats = useCallback((kitId) => {
    const kit = [...kits, ...data.off.kits].find((k) => k.id === kitId);
    const stats = { total: kit?.totalQuantity || 0, available: kit?.availableQuantity || 0, assigned: 0, verified: 0, missing: 0, flagged: 0 };
    data.deliveries.forEach((d) => {
      const line = d.kits.find((k) => k.kitId === kitId);
      const quantity = line?.quantity || 0;
      if (d.status === DELIVERY_STATUSES.COMPLETED) {
        const received = line?.received ?? quantity;
        stats.verified += received;
        stats.missing += quantity - received; // sent, but lost or damaged on the way
      }
      else if (d.status === DELIVERY_STATUSES.FLAGGED) stats.flagged += quantity;
      else stats.assigned += quantity;
    });
    return stats;
  }, [kits, data.off.kits, data.deliveries]);

  // History of the delivery that is open in the audit drawer
  useEffect(() => {
    const assignId = [...data.deliveries, ...data.cancelled].find((d) => d.id === auditDeliveryId)?.assignId;
    if (!assignId) {
      setAuditTrail([]);
      return undefined;
    }
    let current = true;
    api.get(`/assignments/${assignId}`)
      .then((row) => current && setAuditTrail((row.audit_log || []).map(map.toAuditEntry)))
      .catch((error) => current && showError(error, 'Could Not Load History'));
    return () => { current = false; };
  }, [auditDeliveryId, data.deliveries, data.cancelled, showError]);

  // Tells the driver and the coordinator when an admin cancels their delivery
  const idsBefore = useRef(null);
  useEffect(() => {
    const ids = data.deliveries.map((d) => d.id);
    const gone = role && role !== 'Admin' && idsBefore.current ? idsBefore.current.filter((id) => !ids.includes(id)) : [];
    idsBefore.current = role ? ids : null;
    if (gone.length) addToast('warning', 'Delivery Cancelled', `${gone.join(', ')} was cancelled by the admin.`);
  }, [data.deliveries, role, addToast]);

  // The OTP is on the "My Work" page. When a vehicle arrives while the map is open, that page opens by itself.
  const arrivedBefore = useRef(null);
  useEffect(() => {
    const arrived = data.deliveries.filter((d) => d.status === DELIVERY_STATUSES.ARRIVED).map((d) => d.id);
    const isNew = arrivedBefore.current && arrived.some((id) => !arrivedBefore.current.includes(id));
    arrivedBefore.current = role ? arrived : null;
    if (isNew && role !== 'Admin') setActiveView((view) => (view === 'live-map' ? 'mobile-simulator' : view));
  }, [data.deliveries, role]);

  const openLiveMapForDelivery = useCallback((deliveryId) => {
    setSelectedMapDeliveryId(deliveryId);
    setActiveView('live-map');
  }, []);

  // ---------- Add and update ----------
  const masters = useMemo(() => {
    // Makes the add and update functions for one table
    const make = (path, convert, name) => [
      (form) => save(() => api.post(path, convert(form)), `${name} Added`),
      (id, form) => save(() => api.put(`${path}/${id}`, convert(form)), `${name} Updated`),
    ];
    const [addUser, updateUser] = make('/users', map.fromUser, 'User');
    const [addTruck, updateTruck] = make('/vehicles', map.fromTruck, 'Vehicle');
    const [addGodown, updateGodown] = make('/godowns', map.fromGodown, 'Godown');
    const [addVillage, updateVillage] = make('/villages', map.fromVillage, 'Village');
    const [addKit, updateKit] = make('/kits', map.fromKit, 'Kit Batch');
    const [addBeneficiary, updateBeneficiary] = make('/beneficiaries', map.fromBeneficiary, 'Beneficiary');
    return {
      addUser, updateUser, addTruck, updateTruck, addGodown, updateGodown, addVillage, updateVillage,
      addKit, updateKit, addBeneficiary, updateBeneficiary,
    };
  }, [save]);

  // The rows of an Excel file. Without "saveThem" the server only checks them. Mistakes are shown in the upload window.
  const importBeneficiaries = useCallback(async (rows, saveThem) => {
    const result = await api.post('/beneficiaries/import', { rows, save: saveThem });
    if (saveThem) await refresh().catch((error) => showError(error, 'Saved, But Could Not Reload'));
    return { ...result, saved: saveThem };
  }, [refresh, showError]);

  // Activates or deactivates a record. Old records stay in the history.
  const toggleActive = useCallback((path, row) => save(
    () => api.put(`/${path}/${row.id}`, { is_active: row.active === false }), row.active === false ? 'Activated' : 'Deactivated', nameOf(row)), [save]);

  // Erases a record for ever. The server refuses this when a trip or another record uses it.
  const deleteRecord = useCallback((path, row) => save(() => api.delete(`/${path}/${row.id}`), 'Deleted', nameOf(row), 'Not Deleted'), [save]);

  // ---------- Forgot password: the admin helps ----------
  // No success message here: on a phone it would cover the code
  const makeResetCode = useCallback(async (person) => {
    try {
      const result = await api.post(`/auth/resets/${person.id}/code`);
      refresh().catch(() => {}); // the lists reload again in a few seconds
      return result;
    } catch (error) {
      showError(error, 'No Code Made');
      return null;
    }
  }, [refresh, showError]);
  const removeResetRequest = useCallback((person) => save(() => api.delete(`/auth/resets/${person.id}`), 'Request Removed', person.fullName), [save]);
  const askedBefore = useRef(null);
  useEffect(() => {
    if (role !== 'Admin') { askedBefore.current = null; return; }
    const names = data.resetRequests.filter((r) => !askedBefore.current?.includes(r.id)).map((r) => r.fullName);
    if (names.length) addToast('info', 'Forgot Password Request', `From ${names.join(', ')}. Open Users & Roles.`);
    askedBefore.current = data.resetRequests.map((r) => r.id);
  }, [data.resetRequests, role, addToast]);

  const changePassword = useCallback(async (oldPassword, newPassword) => {
    try {
      await sendNewPassword(oldPassword, newPassword);
      addToast('success', 'Password Changed', 'Use the new password from now on.');
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }, [addToast, showError]);

  // ---------- Trips and the 5 stages ----------
  const createTrip = useCallback((form) => save(() => api.post('/trips', {
    vehicle_id: form.truckId, driver_id: form.driverId, trip_date: form.tripDate, seal_number: form.sealNumber,
    assignments: form.stops.map((stop) => ({
      nm_id: stop.coordinatorId, village_id: stop.villageId,
      kits: stop.kits.map((k) => ({ kit_id: k.kitId, quantity: k.quantity })),
    })),
  }), 'Trip Created', `${form.stops.length} stop(s) added.`), [save]);

  const cancelTrip = useCallback((tripId, reason) => save(
    () => api.post(`/trips/${tripId}/cancel`, { reason: reason || undefined }), 'Trip Cancelled', 'Kits that were not received are back in stock.'), [save]);

  const verifyStage1Dispatch = useCallback((delivery, { sealInput, photo }) => save(
    () => api.post(`/trips/${delivery.tripId}/dispatch`, photoForm(photo, { seal_number: sealInput })),
    'Trip Started', `${delivery.truckReg} left ${delivery.sourceName}.`), [save]);

  // The server answers with the stops that were reached at this position
  const sendLocation = useCallback(async (tripId, [latitude, longitude]) => {
    const result = await api.post(`/trips/${tripId}/location`, { latitude, longitude });
    result.arrived.forEach((stop) => addToast('success', `Reached ${stop.village_name}`, 'The handover OTP is ready.'));
    return result;
  }, [addToast]);

  // Live GPS of the driver
  const [gpsError, setGpsError] = useState('');
  const liveDeliveries = useRef([]);
  liveDeliveries.current = data.deliveries;

  const markDriverDelivered = useCallback((delivery) => save(async () => {
    const arrived = delivery.verification.stage2GpsArrival.verified;
    const [latitude, longitude] = arrived ? delivery.destinationCoords : delivery.currentCoords;
    // A new OTP after arrival needs no new GPS check in demo mode
    const place = testDrive || (DEMO_MODE && arrived) ? { latitude, longitude } : await getLocation();
    return api.post(`/assignments/${delivery.assignId}/arrive`, place);
  }, 'Handover OTP Created', 'Tell this OTP to the coordinator.'), [save, testDrive]);

  // Until the last village is reached, the driver's phone sends its GPS to all live maps
  const runningTrips = role === 'Driver'
    ? [...new Set(data.deliveries.filter((d) => d.onTheWay).map((d) => d.tripId))].join(',')
    : '';
  useEffect(() => {
    if (!runningTrips) return undefined;
    setGpsError('');
    let stopped = false;
    const timer = new Worker(new URL('../services/timerWorker.js', import.meta.url));
    const tracker = testDrive ? null : startTracker();
    let screenLock;
    const send = async () => {
      const began = Date.now();
      try {
        if (testDrive) {
          // Drives along the road at a real speed, and waits at the village
          const delivery = liveDeliveries.current.find((d) => d.id === testDrive.deliveryId);
          if (delivery?.status === DELIVERY_STATUSES.IN_TRANSIT) {
            const meters = (TEST_KMPH / 3.6) * (GPS_MS / 1000) * testDrive.speed;
            await sendLocation(delivery.tripId, nextTestPlace(delivery, meters));
          }
        } else {
          const place = await tracker.next(); // null: the Android app has already sent it
          if (stopped) return;
          if (place) await Promise.all(runningTrips.split(',').map((id) => sendLocation(id, place)));
        }
        setGpsError('');
        await refreshPlaces();
      } catch (error) {
        if (error.status === 401) showError(error);
        setGpsError(error.message);
      }
      if (!stopped) timer.postMessage(Math.max(500, GPS_MS - (Date.now() - began)));
    };
    // A phone stops the GPS of a web page when its screen turns off, so the screen is kept on during the trip.
    // The Android app does not need this.
    const keepScreenOn = async () => {
      if (document.hidden || IN_ANDROID_APP) return;
      const lock = await navigator.wakeLock?.request('screen').catch(() => null);
      if (stopped) lock?.release();
      else screenLock = lock;
    };
    timer.onmessage = send;
    send();
    keepScreenOn();
    document.addEventListener('visibilitychange', keepScreenOn);
    return () => {
      stopped = true;
      timer.terminate();
      tracker?.stop();
      screenLock?.release();
      document.removeEventListener('visibilitychange', keepScreenOn);
    };
  }, [runningTrips, testDrive, sendLocation, refreshPlaces, showError]);

  const verifyStage3Handover = useCallback((delivery, { otp, received, remarks, photo }) => save(
    () => api.post(`/assignments/${delivery.assignId}/handover`, photoForm(photo, {
      otp, remarks, kits: JSON.stringify(delivery.kits.map((k) => ({ kit_id: k.kitId, received_quantity: received[k.kitId] }))),
    })),
    'Kits Received', `${delivery.id} is saved.`), [save]);

  const sendBeneficiaryOtp = useCallback(async (delivery, beneficiaryId, otherVillage = false) => {
    try {
      const result = await api.post(`/assignments/${delivery.assignId}/send-otp`, { beneficiary_id: beneficiaryId, other_village: otherVillage });
      addToast('success', 'OTP Created', result.message);
      return result;
    } catch (error) {
      showError(error, 'OTP Not Sent');
      return null;
    }
  }, [addToast, showError]);

  const distributeKitToBeneficiary = useCallback((delivery, { beneficiaryId, kitIds, otp, photo }) => save(
    () => api.post(`/assignments/${delivery.assignId}/distribute`, photoForm(photo, { beneficiary_id: beneficiaryId, kit_ids: JSON.stringify(kitIds.map(Number)), otp })),
    'Kit Given', 'The geotagged photo is saved.'), [save]);

  const resolveMismatchFlag = useCallback((delivery, notes) => save(
    () => api.post(`/assignments/${delivery.assignId}/resolve`, { notes }), 'Mismatch Cleared', 'The coordinator can now give the kits.'), [save]);

  const approveAndLockAudit = useCallback((delivery) => save(
    () => api.post(`/assignments/${delivery.assignId}/lock`), 'Delivery Locked', 'The certificate is ready to print.'), [save]);

  // ---------- Dashboard numbers ----------
  const metrics = useMemo(() => {
    const activeTransitCount = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.IN_TRANSIT
    ).length;
    const assignedCount = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.ASSIGNED
    ).length;
    const createdCount = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.CREATED
    ).length;
    const receivedCount = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.RECEIVED
    ).length;
    const completedCount = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.COMPLETED
    ).length;
    const flaggedCount = deliveries.filter(
      (d) => d.status === DELIVERY_STATUSES.FLAGGED
    ).length;

    const pendingReceiptCount = deliveries.filter(
      (d) =>
        d.status === DELIVERY_STATUSES.ARRIVED
    ).length;

    const pendingAuditCount = deliveries.filter(
      (d) =>
        d.verification?.stage4Beneficiary?.verified &&
        !d.verification?.stage5AdminAudit?.locked
    ).length;

    const pendingMobileCount =
      assignedCount + activeTransitCount + pendingReceiptCount;

    const totalKitsInventory = kits.reduce(
      (sum, k) => sum + (Number(k.totalQuantity) || 0),
      0
    );

    const stockTotals = kits.reduce(
      (acc, k) => {
        const st = getKitStockStats(k.id);
        acc.available += st.available;
        acc.assigned += st.assigned;
        acc.verified += st.verified;
        acc.flagged += st.flagged;
        return acc;
      },
      { available: 0, assigned: 0, verified: 0, flagged: 0 }
    );

    const totalDispatchedKits = deliveries.reduce(
      (sum, d) => sum + (Number(d.dispatchedQty) || 0),
      0
    );

    const totalVerifiedKits = deliveries.reduce((sum, d) => {
      if (
        d.status === DELIVERY_STATUSES.COMPLETED ||
        d.verification?.stage3Handover?.verified
      ) {
        return sum + (Number(d.receivedQty ?? d.dispatchedQty) || 0);
      }
      return sum;
    }, 0);

    const availableTrucksCount = trucks.filter(
      (t) => t.status === 'Available'
    ).length;
    const inTransitTrucksCount = trucks.filter(
      (t) => t.status === 'In Transit'
    ).length;
    const availableDriversCount = drivers.filter(
      (d) => d.status === 'Available'
    ).length;

    const villagesServed = new Set(
      deliveries
        .filter(
          (d) =>
            d.status === DELIVERY_STATUSES.COMPLETED ||
            d.status === DELIVERY_STATUSES.RECEIVED
        )
        .map((d) => d.villageId)
    ).size;

    const verificationRate =
      deliveries.length > 0
        ? Math.round((completedCount / deliveries.length) * 100)
        : 0;

    return {
      activeTransitCount,
      inTransitCount: activeTransitCount,
      activeFleetCount: inTransitTrucksCount,
      assignedCount,
      createdCount,
      receivedCount,
      completedCount,
      flaggedCount,
      mismatchCount: flaggedCount,
      openMismatchCount: flaggedCount,
      pendingFlagsCount: flaggedCount,
      pendingReceiptCount,
      pendingVerificationCount: pendingReceiptCount + pendingAuditCount,
      pendingAuditCount,
      pendingMobileCount,
      totalDeliveries: deliveries.length,

      totalKits: totalKitsInventory,
      totalKitsInventory,
      availableKits: stockTotals.available,
      assignedKits: stockTotals.assigned,
      dispatchedKits: totalDispatchedKits,
      totalDispatchedKits,
      receivedKits: totalVerifiedKits,
      lockedKits: stockTotals.verified,
      flaggedKits: stockTotals.flagged,

      // One person can get more than one kit type
      totalBeneficiaries: new Set(beneficiaryDistributions.map((r) => r.beneficiaryId)).size,
      beneficiariesServed: new Set(beneficiaryDistributions.map((r) => r.beneficiaryId)).size,
      totalTrucks: trucks.length,
      availableTrucksCount,
      inTransitTrucksCount,
      totalDrivers: drivers.length,
      availableDriversCount,
      totalGodowns: godowns.length,
      totalVillages: villages.length,
      villagesServed,
      verificationRate,
    };
  }, [
    deliveries,
    kits,
    trucks,
    drivers,
    godowns,
    villages,
    beneficiaryDistributions,
    getKitStockStats,
  ]);

  const contextValue = {
    metrics, dashboardMetrics: metrics,
    godowns, villages, kits, trucks, drivers, users, deliveries, cancelledDeliveries, beneficiaries, beneficiaryDistributions,
    inactive: data.off, loading, serverDown, isAuthenticated: Boolean(currentUser), currentUser, activeView, setActiveView, login, logout,
    auditDeliveryId, setAuditDeliveryId, certificateDeliveryId, setCertificateDeliveryId,
    selectedMapDeliveryId, setSelectedMapDeliveryId, openLiveMapForDelivery,
    toasts, addToast, removeToast: dismissToast,
    getKitStockStats, ...masters, importBeneficiaries, toggleActive, deleteRecord, changePassword,
    resetRequests: data.resetRequests, makeResetCode, removeResetRequest,
    createTrip, cancelTrip, verifyStage1Dispatch, markDriverDelivered,
    verifyStage3Handover, sendBeneficiaryOtp, distributeKitToBeneficiary, resolveMismatchFlag, approveAndLockAudit,
    testDrive, setTestDrive, gpsError, offline,
  };

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside an AppProvider');
  return ctx;
}

export default AppContext;
