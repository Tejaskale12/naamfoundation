import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import * as mockData from '../data/mockData';
import {
  DELIVERY_STATUSES,
  GEOFENCE_RADIUS_METERS,
  isWithinGeofence,
  formatDateDDMMYYYY,
  generateSealNumber,
} from '../utils/geoAndFormat';

const AppContext = createContext(null);

const STORAGE_KEY = 'naam_kdms_state_v2';

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getSeedBundle() {
  const fnSeed =
    typeof mockData.createInitialSeedData === 'function'
      ? mockData.createInitialSeedData()
      : typeof mockData.getInitialSeedData === 'function'
      ? mockData.getInitialSeedData()
      : null;

  const objSeed =
    fnSeed ||
    mockData.INITIAL_STATE ||
    mockData.SEED_DATA ||
    mockData.default ||
    {};

  return {
    godowns: deepClone(
      objSeed.godowns ||
        mockData.INITIAL_GODOWNS ||
        mockData.GODOWNS ||
        mockData.godowns ||
        []
    ),
    villages: deepClone(
      objSeed.villages ||
        mockData.INITIAL_VILLAGES ||
        mockData.VILLAGES ||
        mockData.villages ||
        []
    ),
    kits: deepClone(
      objSeed.kits ||
        mockData.INITIAL_KITS ||
        mockData.KITS ||
        mockData.kits ||
        []
    ),
    trucks: deepClone(
      objSeed.trucks ||
        mockData.INITIAL_TRUCKS ||
        mockData.TRUCKS ||
        mockData.trucks ||
        []
    ),
    drivers: deepClone(
      objSeed.drivers ||
        mockData.INITIAL_DRIVERS ||
        mockData.DRIVERS ||
        mockData.drivers ||
        []
    ),
    users: deepClone(
      objSeed.users ||
        mockData.INITIAL_USERS ||
        mockData.USERS ||
        mockData.users ||
        []
    ),
    deliveries: deepClone(
      objSeed.deliveries ||
        mockData.INITIAL_DELIVERIES ||
        mockData.DELIVERIES ||
        mockData.deliveries ||
        []
    ),
    beneficiaryDistributions: deepClone(
      objSeed.beneficiaryDistributions ||
        objSeed.beneficiaries ||
        mockData.INITIAL_BENEFICIARY_DISTRIBUTIONS ||
        mockData.INITIAL_BENEFICIARIES ||
        mockData.BENEFICIARY_DISTRIBUTIONS ||
        mockData.beneficiaryDistributions ||
        []
    ),
  };
}

function loadInitialState() {
  const seed = getSeedBundle();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        ...seed,
        isAuthenticated: false,
        currentUser: null,
        activeView: 'dashboard',
      };
    }
    const parsed = JSON.parse(raw);
    return {
      godowns: Array.isArray(parsed.godowns) ? parsed.godowns : seed.godowns,
      villages: Array.isArray(parsed.villages)
        ? parsed.villages
        : seed.villages,
      kits: Array.isArray(parsed.kits) ? parsed.kits : seed.kits,
      trucks: Array.isArray(parsed.trucks) ? parsed.trucks : seed.trucks,
      drivers: Array.isArray(parsed.drivers) ? parsed.drivers : seed.drivers,
      users: Array.isArray(parsed.users) ? parsed.users : seed.users,
      deliveries: Array.isArray(parsed.deliveries)
        ? parsed.deliveries
        : seed.deliveries,
      beneficiaryDistributions: Array.isArray(parsed.beneficiaryDistributions)
        ? parsed.beneficiaryDistributions
        : seed.beneficiaryDistributions,
      isAuthenticated: Boolean(parsed.isAuthenticated && parsed.currentUser),
      currentUser: parsed.currentUser || null,
      activeView: parsed.activeView || 'dashboard',
    };
  } catch (err) {
    console.warn('Failed to parse persisted NAAM KDMS state, using seed:', err);
    return {
      ...seed,
      isAuthenticated: false,
      currentUser: null,
      activeView: 'dashboard',
    };
  }
}

function buildRouteWaypoints(startCoords, endCoords) {
  if (
    !Array.isArray(startCoords) ||
    !Array.isArray(endCoords) ||
    startCoords.length < 2 ||
    endCoords.length < 2
  ) {
    return [
      [18.5204, 73.8567],
      [18.51, 73.7],
    ];
  }
  const [lat1, lng1] = startCoords;
  const [lat2, lng2] = endCoords;
  return [
    [lat1, lng1],
    [lat1 + (lat2 - lat1) * 0.33 + 0.012, lng1 + (lng2 - lng1) * 0.33 - 0.01],
    [lat1 + (lat2 - lat1) * 0.67 - 0.01, lng1 + (lng2 - lng1) * 0.67 + 0.012],
    [lat2, lng2],
  ];
}

function interpolateAlongPath(waypoints, progress) {
  if (!Array.isArray(waypoints) || waypoints.length === 0) {
    return [18.5204, 73.8567];
  }
  if (waypoints.length === 1) return waypoints[0];

  const clamped = Math.max(0, Math.min(1, Number(progress) || 0));
  const totalSegments = waypoints.length - 1;
  const scaled = clamped * totalSegments;
  const segIdx = Math.min(Math.floor(scaled), totalSegments - 1);
  const localT = scaled - segIdx;

  const [latA, lngA] = waypoints[segIdx];
  const [latB, lngB] = waypoints[segIdx + 1];

  return [
    Number((latA + (latB - latA) * localT).toFixed(6)),
    Number((lngA + (lngB - lngA) * localT).toFixed(6)),
  ];
}

function generateFourDigitOtp() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function getDefaultViewForRole(role) {
  if (role === 'Admin') return 'dashboard';
  if (role === 'Beneficiary') return 'beneficiary-portal';
  return 'mobile-simulator';
}

export function AppProvider({ children }) {
  const initial = useMemo(() => loadInitialState(), []);

  // Core Domain State
  const [godowns, setGodowns] = useState(initial.godowns);
  const [villages, setVillages] = useState(initial.villages);
  const [kits, setKits] = useState(initial.kits);
  const [trucks, setTrucks] = useState(initial.trucks);
  const [drivers, setDrivers] = useState(initial.drivers);
  const [users, setUsers] = useState(initial.users);
  const [deliveries, setDeliveries] = useState(initial.deliveries);
  const [beneficiaryDistributions, setBeneficiaryDistributions] = useState(
    initial.beneficiaryDistributions
  );

  // Auth & UI Navigation State
  const [isAuthenticated, setIsAuthenticated] = useState(
    initial.isAuthenticated
  );
  const [currentUser, setCurrentUser] = useState(initial.currentUser);
  const [activeView, setActiveView] = useState(initial.activeView);

  // Active Modals / Drawers / Map Focus
  const [auditDeliveryId, setAuditDeliveryId] = useState(null);
  const [certificateDeliveryId, setCertificateDeliveryId] = useState(null);
  const [selectedMapDeliveryId, setSelectedMapDeliveryId] = useState(
    () =>
      initial.deliveries.find((d) => d.status === DELIVERY_STATUSES.IN_TRANSIT)
        ?.id ||
      initial.deliveries[0]?.id ||
      null
  );

  // Toast Notifications
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((type, title, message = '') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Persist to localStorage safely
  useEffect(() => {
    try {
      const payload = {
        godowns,
        villages,
        kits,
        trucks,
        drivers,
        users,
        deliveries,
        beneficiaryDistributions,
        isAuthenticated,
        currentUser,
        activeView,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn(
        'localStorage quota exceeded or unavailable; state remains in memory:',
        err
      );
    }
  }, [
    godowns,
    villages,
    kits,
    trucks,
    drivers,
    users,
    deliveries,
    beneficiaryDistributions,
    isAuthenticated,
    currentUser,
    activeView,
  ]);

  // =========================================================================
  // AUTH & ROLE SWITCHING
  // =========================================================================

  const switchRole = useCallback(
    (role) => {
      const matched =
        users.find((u) => u.role === role && u.active !== false) ||
        users.find((u) => u.role === role) || {
          id: `DEMO-${role.toUpperCase()}`,
          fullName:
            role === 'Admin'
              ? 'NAAM State Operations Admin'
              : role === 'Driver'
              ? 'Ramesh Patil (Driver)'
              : role === 'Field Executive'
              ? 'Suresh Deshmukh (NM Coordinator)'
              : 'Tukaram Dagdu Gaikwad',
          email: `${role.toLowerCase().replace(/\s+/g, '')}@naamfoundation.org`,
          role,
          active: true,
        };

      setCurrentUser(matched);
      setIsAuthenticated(true);
      setActiveView(getDefaultViewForRole(role));
      addToast(
        'info',
        `Switched to ${
          role === 'Field Executive' ? 'NM Village Coordinator' : role
        }`,
        `Active session: ${matched.fullName}`
      );
      return true;
    },
    [users, addToast]
  );

  const login = useCallback(
    (arg1, arg2) => {
      let email = '';
      let password = '';
      let requestedRole = '';

      if (typeof arg1 === 'object' && arg1 !== null) {
        email = String(arg1.email || arg1.username || '').trim().toLowerCase();
        password = String(arg1.password || '').trim();
        requestedRole = arg1.role || '';
      } else {
        email = String(arg1 || '').trim().toLowerCase();
        password = String(arg2 || '').trim();
      }

      let matched = users.find(
        (u) =>
          (u.email && u.email.toLowerCase() === email) ||
          (u.username && u.username.toLowerCase() === email) ||
          (u.mobile &&
            u.mobile.replace(/\s+/g, '') === email.replace(/\s+/g, ''))
      );

      if (!matched && requestedRole) {
        matched =
          users.find((u) => u.role === requestedRole && u.active !== false) ||
          users.find((u) => u.role === requestedRole);
      }

      if (!matched && email) {
        matched =
          users.find((u) => u.role === 'Admin') ||
          users[0] || {
            id: 'USR-ADMIN-01',
            fullName: 'NAAM State Admin',
            email,
            role: requestedRole || 'Admin',
            active: true,
          };
      }

      if (!matched) {
        addToast('error', 'Login Failed', 'Invalid credentials.');
        return false;
      }

      if (matched.active === false) {
        addToast(
          'error',
          'Account Inactive',
          'This user account is deactivated. Contact State Admin.'
        );
        return false;
      }

      if (matched.password && password && matched.password !== password) {
        addToast('error', 'Invalid Password', 'Check your password and retry.');
        return false;
      }

      setCurrentUser(matched);
      setIsAuthenticated(true);
      setActiveView(getDefaultViewForRole(matched.role));
      addToast(
        'success',
        'Welcome to NAAM KDMS',
        `Signed in as ${matched.fullName}`
      );
      return true;
    },
    [users, addToast]
  );

  const logout = useCallback(() => {
    setIsAuthenticated(false);
    setCurrentUser(null);
    setAuditDeliveryId(null);
    setCertificateDeliveryId(null);
    addToast('info', 'Signed Out', 'You have been logged out securely.');
  }, [addToast]);

  const openLiveMapForDelivery = useCallback((deliveryId) => {
    setSelectedMapDeliveryId(deliveryId);
    setActiveView('live-map');
  }, []);

  const resetDemoData = useCallback(() => {
    const seed = getSeedBundle();
    setGodowns(seed.godowns);
    setVillages(seed.villages);
    setKits(seed.kits);
    setTrucks(seed.trucks);
    setDrivers(seed.drivers);
    setUsers(seed.users);
    setDeliveries(seed.deliveries);
    setBeneficiaryDistributions(seed.beneficiaryDistributions);
    setAuditDeliveryId(null);
    setCertificateDeliveryId(null);
    setSelectedMapDeliveryId(
      seed.deliveries.find((d) => d.status === DELIVERY_STATUSES.IN_TRANSIT)
        ?.id ||
        seed.deliveries[0]?.id ||
        null
    );
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    addToast(
      'success',
      'Demo Data Reset',
      'All godowns, fleet, deliveries, and villager logs restored to initial Maharashtra seed.'
    );
  }, [addToast]);

  // =========================================================================
  // KIT INVENTORY & STOCK RECONCILIATION
  // =========================================================================

  const getKitStockStats = useCallback(
    (kitId) => {
      const kit = kits.find((k) => k.id === kitId);
      const total = Number(kit?.totalQuantity) || 0;

      let assigned = 0;
      let verified = 0;
      let flagged = 0;

      deliveries.forEach((dlv) => {
        if (dlv.kitId !== kitId) return;
        const disp = Number(dlv.dispatchedQty) || 0;
        if (dlv.status === DELIVERY_STATUSES.COMPLETED) {
          verified += Number(dlv.receivedQty ?? disp) || 0;
        } else if (dlv.status === DELIVERY_STATUSES.FLAGGED) {
          flagged += disp;
        } else {
          assigned += disp;
        }
      });

      const available = Math.max(0, total - assigned - verified - flagged);
      return { total, available, assigned, verified, flagged };
    },
    [kits, deliveries]
  );

  const addKit = useCallback(
    (formState) => {
      const newKit = {
        id: `KIT-${Date.now()}`,
        title: String(formState.title || '').trim(),
        batchCode: String(formState.batchCode || '').trim().toUpperCase(),
        description: String(formState.description || '').trim(),
        totalQuantity: Math.max(1, Number(formState.totalQuantity) || 1),
        date: formState.date || formatDateDDMMYYYY(new Date()),
        defaultVehicleDetails: String(
          formState.defaultVehicleDetails || ''
        ).trim(),
        godownId: formState.godownId || godowns[0]?.id || 'GDW-PUN-01',
      };
      setKits((prev) => [newKit, ...prev]);
      addToast(
        'success',
        'Kit Batch Added',
        `${newKit.title} (${newKit.batchCode}) — ${newKit.totalQuantity} units added.`
      );
      return newKit;
    },
    [godowns, addToast]
  );

  const updateKit = useCallback(
    (kitId, formState) => {
      setKits((prev) =>
        prev.map((k) =>
          k.id === kitId
            ? {
                ...k,
                title: String(formState.title || k.title).trim(),
                batchCode: String(formState.batchCode || k.batchCode)
                  .trim()
                  .toUpperCase(),
                description: String(
                  formState.description ?? k.description
                ).trim(),
                totalQuantity: Math.max(
                  1,
                  Number(formState.totalQuantity) || k.totalQuantity
                ),
                date: formState.date || k.date,
                defaultVehicleDetails: String(
                  formState.defaultVehicleDetails ?? k.defaultVehicleDetails
                ).trim(),
                godownId: formState.godownId || k.godownId,
              }
            : k
        )
      );
      addToast('success', 'Kit Batch Updated', 'Inventory record saved.');
    },
    [addToast]
  );

  const deleteKit = useCallback(
    (kitId) => {
      setKits((prev) => prev.filter((k) => k.id !== kitId));
      addToast('info', 'Kit Batch Removed', 'Deleted from inventory.');
    },
    [addToast]
  );

  // =========================================================================
  // GODOWNS, VILLAGES, FLEET (TRUCKS & DRIVERS) & USERS CRUD
  // =========================================================================

  const addGodown = useCallback(
    (data) => {
      const item = {
        id: `GDW-${Date.now()}`,
        ...data,
      };
      setGodowns((prev) => [...prev, item]);
      addToast('success', 'Godown Added', item.name || 'New godown saved.');
      return item;
    },
    [addToast]
  );

  const updateGodown = useCallback(
    (id, updates) => {
      setGodowns((prev) =>
        prev.map((g) => (g.id === id ? { ...g, ...updates } : g))
      );
      addToast('success', 'Godown Updated', 'Changes saved.');
    },
    [addToast]
  );

  const addVillage = useCallback(
    (data) => {
      const item = {
        id: `VLG-${Date.now()}`,
        ...data,
      };
      setVillages((prev) => [...prev, item]);
      addToast('success', 'Village Added', item.name || 'New village saved.');
      return item;
    },
    [addToast]
  );

  const updateVillage = useCallback(
    (id, updates) => {
      setVillages((prev) =>
        prev.map((v) => (v.id === id ? { ...v, ...updates } : v))
      );
      addToast('success', 'Village Updated', 'Changes saved.');
    },
    [addToast]
  );

  const addTruck = useCallback(
    (data) => {
      const item = {
        id: `TRK-${Date.now()}`,
        status: 'Available',
        ...data,
        regNumber: String(data.regNumber || '').trim().toUpperCase(),
        maxKits: Number(data.maxKits) || 100,
      };
      setTrucks((prev) => [item, ...prev]);
      addToast('success', 'Truck Registered', `${item.regNumber} added to fleet.`);
      return item;
    },
    [addToast]
  );

  const updateTruck = useCallback(
    (id, updates) => {
      setTrucks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                ...updates,
                regNumber: updates.regNumber
                  ? String(updates.regNumber).trim().toUpperCase()
                  : t.regNumber,
                maxKits:
                  updates.maxKits !== undefined
                    ? Number(updates.maxKits) || t.maxKits
                    : t.maxKits,
              }
            : t
        )
      );
      addToast('success', 'Truck Updated', 'Fleet vehicle record saved.');
    },
    [addToast]
  );

  const deleteTruck = useCallback(
    (id) => {
      setTrucks((prev) => prev.filter((t) => t.id !== id));
      addToast('info', 'Truck Removed', 'Vehicle deleted from fleet.');
    },
    [addToast]
  );

  const addDriver = useCallback(
    (data) => {
      const item = {
        id: `DRV-${Date.now()}`,
        status: 'Available',
        ...data,
        dlNumber: String(data.dlNumber || '').trim().toUpperCase(),
      };
      setDrivers((prev) => [item, ...prev]);
      addToast('success', 'Driver Added', `${item.fullName} registered.`);
      return item;
    },
    [addToast]
  );

  const updateDriver = useCallback(
    (id, updates) => {
      setDrivers((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                ...updates,
                dlNumber: updates.dlNumber
                  ? String(updates.dlNumber).trim().toUpperCase()
                  : d.dlNumber,
              }
            : d
        )
      );
      addToast('success', 'Driver Updated', 'Driver profile saved.');
    },
    [addToast]
  );

  const deleteDriver = useCallback(
    (id) => {
      setDrivers((prev) => prev.filter((d) => d.id !== id));
      addToast('info', 'Driver Removed', 'Driver deleted from directory.');
    },
    [addToast]
  );

  const addUser = useCallback(
    (data) => {
      const item = {
        id: `USR-${Date.now()}`,
        active: true,
        ...data,
      };
      setUsers((prev) => [item, ...prev]);
      addToast('success', 'User Created', `${item.fullName} (${item.role}) added.`);
      return item;
    },
    [addToast]
  );

  const updateUser = useCallback(
    (id, updates) => {
      setUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, ...updates } : u))
      );
      addToast('success', 'User Updated', 'User profile updated.');
    },
    [addToast]
  );

  const toggleUserStatus = useCallback(
    (id) => {
      setUsers((prev) =>
        prev.map((u) => (u.id === id ? { ...u, active: !u.active } : u))
      );
      addToast('info', 'User Status Updated', 'Account active state toggled.');
    },
    [addToast]
  );

  const deleteUser = useCallback(
    (id) => {
      setUsers((prev) => prev.filter((u) => u.id !== id));
      addToast('info', 'User Deleted', 'Account removed.');
    },
    [addToast]
  );

  // =========================================================================
  // DELIVERY CREATION & TRANSPORT ASSIGNMENT
  // =========================================================================

  const createDelivery = useCallback(
    (formState) => {
      const godown = godowns.find((g) => g.id === formState.godownId);
      const village = villages.find((v) => v.id === formState.villageId);
      const kit = kits.find((k) => k.id === formState.kitId);
      const coordinator = users.find((u) => u.id === formState.coordinatorId);
      const truck = formState.truckId
        ? trucks.find((t) => t.id === formState.truckId)
        : null;
      const driver = formState.driverId
        ? drivers.find((d) => d.id === formState.driverId)
        : null;

      if (!godown || !village || !kit || !coordinator) {
        addToast(
          'error',
          'Incomplete Form',
          'Select Source Godown, Destination Village, Kit Batch, and NM Coordinator.'
        );
        return null;
      }

      const qty = Math.max(1, Number(formState.quantity) || 0);
      const stock = getKitStockStats(kit.id);
      if (qty > stock.available) {
        addToast(
          'error',
          'Insufficient Godown Stock',
          `Only ${stock.available} units of ${kit.title} are available in stock.`
        );
        return null;
      }

      const nowIso = new Date().toISOString();
      const seqNum = 1001 + deliveries.length;
      const newId = `DLV-2026-${seqNum}`;
      const sealNum =
        String(formState.sealNumber || '').trim().toUpperCase() ||
        generateSealNumber();

      const hasTransport = Boolean(truck && driver);
      const initialStatus = hasTransport
        ? DELIVERY_STATUSES.ASSIGNED
        : DELIVERY_STATUSES.CREATED;

      const routeWaypoints = buildRouteWaypoints(godown.coords, village.coords);
      const actorName = currentUser?.fullName || 'NAAM State Admin';

      const newDelivery = {
        id: newId,
        createdAt: nowIso,
        dispatchDate: formatDateDDMMYYYY(new Date()),
        godownId: godown.id,
        sourceName: godown.name,
        sourceCoords: godown.coords,
        villageId: village.id,
        destinationName: village.name,
        destinationCoords: village.coords,
        currentCoords: godown.coords,
        routeWaypoints,
        routeProgress: 0,
        speedKmph: 0,
        kitId: kit.id,
        kitTitle: kit.title,
        batchCode: kit.batchCode,
        kitDescription: formState.kitDescription || kit.description,
        dispatchedQty: qty,
        receivedQty: null,
        sealNumber: sealNum,
        handoverOtp: null,
        collectionSource: null,
        truckId: truck?.id || null,
        truckReg: truck?.regNumber || 'Unassigned',
        truckType: truck?.truckType || '',
        driverId: driver?.id || null,
        driverName: driver?.fullName || 'Unassigned',
        driverDl: driver?.dlNumber || '',
        coordinatorId: coordinator.id,
        coordinatorName: coordinator.fullName,
        status: initialStatus,
        verification: {
          stage1Dispatch: { verified: false },
          stage2GpsArrival: { verified: false },
          stage3Handover: { verified: false },
          stage4Beneficiary: { verified: false, distributedCount: 0 },
          stage5AdminAudit: { locked: false },
        },
        auditTrail: [
          {
            id: `AUD-${Date.now()}`,
            timestamp: nowIso,
            actor: actorName,
            role: currentUser?.role || 'Admin',
            action: hasTransport
              ? 'Delivery Order Created & Transport Assigned'
              : 'Delivery Order Created (Awaiting Transport / Godown Pickup)',
            details: `${qty} × ${kit.title} (${kit.batchCode}) allocated from ${godown.name} to ${village.name}. Seal: ${sealNum}.`,
            coords: godown.coords,
            otpStatus: 'Pending Arrival',
            sealStatus: `Issued (${sealNum})`,
          },
        ],
      };

      setDeliveries((prev) => [newDelivery, ...prev]);

      if (truck) {
        setTrucks((prev) =>
          prev.map((t) =>
            t.id === truck.id ? { ...t, status: 'Assigned' } : t
          )
        );
      }
      if (driver) {
        setDrivers((prev) =>
          prev.map((d) =>
            d.id === driver.id ? { ...d, status: 'Assigned' } : d
          )
        );
      }

      addToast(
        'success',
        `Order ${newId} Created`,
        hasTransport
          ? `Assigned to ${truck.regNumber} (${driver.fullName}) → ${village.name}.`
          : `Saved as Created. Ready for transport assignment or Direct Godown Pickup.`
      );

      return newDelivery;
    },
    [
      godowns,
      villages,
      kits,
      users,
      trucks,
      drivers,
      deliveries.length,
      currentUser,
      getKitStockStats,
      addToast,
    ]
  );

  const assignTransportToDelivery = useCallback(
    (deliveryId, { truckId, driverId, sealNumber }) => {
      const truck = trucks.find((t) => t.id === truckId);
      const driver = drivers.find((d) => d.id === driverId);
      if (!truck || !driver) {
        addToast('error', 'Missing Transport', 'Select both a truck and driver.');
        return false;
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.fullName || 'NAAM State Admin';
      const cleanSeal = String(sealNumber || '').trim().toUpperCase();

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;
          const finalSeal = cleanSeal || d.sealNumber;
          return {
            ...d,
            truckId: truck.id,
            truckReg: truck.regNumber,
            truckType: truck.truckType,
            driverId: driver.id,
            driverName: driver.fullName,
            driverDl: driver.dlNumber,
            sealNumber: finalSeal,
            status: DELIVERY_STATUSES.ASSIGNED,
            auditTrail: [
              ...(d.auditTrail || []),
              {
                id: `AUD-${Date.now()}`,
                timestamp: nowIso,
                actor: actorName,
                role: currentUser?.role || 'Admin',
                action: 'Transport & Seal Assigned',
                details: `Assigned Truck ${truck.regNumber} and Driver ${driver.fullName} (${driver.dlNumber}). Seal ${finalSeal}.`,
                coords: d.sourceCoords,
                otpStatus: 'Pending Arrival',
                sealStatus: `Issued (${finalSeal})`,
              },
            ],
          };
        })
      );

      setTrucks((prev) =>
        prev.map((t) => (t.id === truck.id ? { ...t, status: 'Assigned' } : t))
      );
      setDrivers((prev) =>
        prev.map((d) => (d.id === driver.id ? { ...d, status: 'Assigned' } : d))
      );

      addToast(
        'success',
        'Transport Assigned',
        `${deliveryId} assigned to ${truck.regNumber} (${driver.fullName}).`
      );
      return true;
    },
    [trucks, drivers, currentUser, addToast]
  );

  // =========================================================================
  // 5-STAGE VERIFICATION ENGINE
  // =========================================================================

  // STAGE 1: Driver Dispatch Verification at Godown (Live Camera Only)
  const verifyStage1Dispatch = useCallback(
    (
      deliveryId,
      { batchVerified, loadCountVerified, dlVerified, sealInput, loadingPhotoUrl }
    ) => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return false;

      if (!batchVerified || !loadCountVerified || !dlVerified) {
        addToast(
          'warning',
          'Checklist Incomplete',
          'Verify Batch ID, Physical Load Count, and Driver DL before departing.'
        );
        return false;
      }

      if (
        String(sealInput || '').trim().toUpperCase() !==
        String(delivery.sealNumber || '').trim().toUpperCase()
      ) {
        addToast(
          'error',
          'Seal Mismatch',
          `Entered seal must match assigned seal ${delivery.sealNumber}.`
        );
        return false;
      }

      if (!loadingPhotoUrl) {
        addToast(
          'error',
          'Live Loading Photo Required',
          'Capture a live godown loading photo before starting delivery.'
        );
        return false;
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.fullName || delivery.driverName;
      const initialCoords = interpolateAlongPath(
        delivery.routeWaypoints ||
          buildRouteWaypoints(delivery.sourceCoords, delivery.destinationCoords),
        0.15
      );

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;
          return {
            ...d,
            status: DELIVERY_STATUSES.IN_TRANSIT,
            routeProgress: 0.15,
            speedKmph: 44,
            currentCoords: initialCoords,
            verification: {
              ...d.verification,
              stage1Dispatch: {
                verified: true,
                sealNumberConfirmed: d.sealNumber,
                loadingPhotoUrl,
                verifiedBy: actorName,
                timestamp: nowIso,
              },
            },
            auditTrail: [
              ...(d.auditTrail || []),
              {
                id: `AUD-${Date.now()}`,
                timestamp: nowIso,
                actor: actorName,
                role: 'Driver',
                action: 'Stage 1 Dispatch Verified — Departed Godown',
                details: `Batch ${d.batchCode}, ${d.dispatchedQty} kits, DL ${d.driverDl}, Seal ${d.sealNumber}, and Live Loading Photo verified.`,
                coords: d.sourceCoords,
                otpStatus: 'Pending Arrival',
                sealStatus: `Matched (${d.sealNumber})`,
              },
            ],
          };
        })
      );

      if (delivery.truckId) {
        setTrucks((prev) =>
          prev.map((t) =>
            t.id === delivery.truckId ? { ...t, status: 'In Transit' } : t
          )
        );
      }
      if (delivery.driverId) {
        setDrivers((prev) =>
          prev.map((d) =>
            d.id === delivery.driverId ? { ...d, status: 'On Trip' } : d
          )
        );
      }

      addToast(
        'success',
        'Stage 1 Verified — In Transit',
        `${delivery.truckReg} departed ${delivery.sourceName} toward ${delivery.destinationName}.`
      );
      return true;
    },
    [deliveries, currentUser, addToast]
  );

  // STAGE 2 HELPER: Advance Truck Along Route (Demo Telemetry)
  const advanceTruckAlongRoute = useCallback(
    (deliveryId) => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery || delivery.status !== DELIVERY_STATUSES.IN_TRANSIT) return;

      const waypoints =
        delivery.routeWaypoints && delivery.routeWaypoints.length >= 2
          ? delivery.routeWaypoints
          : buildRouteWaypoints(
              delivery.sourceCoords,
              delivery.destinationCoords
            );

      const nextProgress = Math.min(
        1,
        Number(((delivery.routeProgress || 0) + 0.28).toFixed(2))
      );

      const nextCoords =
        nextProgress >= 1
          ? [
              Number((delivery.destinationCoords[0] + 0.00025).toFixed(6)),
              Number((delivery.destinationCoords[1] + 0.0002).toFixed(6)),
            ]
          : interpolateAlongPath(waypoints, nextProgress);

      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? {
                ...d,
                routeWaypoints: waypoints,
                routeProgress: nextProgress,
                currentCoords: nextCoords,
                speedKmph: nextProgress >= 1 ? 0 : 46,
              }
            : d
        )
      );

      const geo = isWithinGeofence(
        nextCoords,
        delivery.destinationCoords,
        GEOFENCE_RADIUS_METERS
      );

      addToast(
        geo.within ? 'success' : 'info',
        geo.within ? 'Entered 100m Village Geofence' : 'GPS Telemetry Updated',
        geo.within
          ? `${delivery.truckReg} is ${geo.distanceMeters}m from ${delivery.destinationName}. Mark Delivered is now unlocked!`
          : `${delivery.truckReg} progressed to ${Math.round(
              nextProgress * 100
            )}% of route.`
      );
    },
    [deliveries, addToast]
  );

  // STAGE 2 HELPER: Snap Truck Inside 100m Geofence for Instant Demo
  const simulateArrivalInsideGeofence = useCallback(
    (deliveryId) => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return;

      const arrivedCoords = [
        Number((delivery.destinationCoords[0] + 0.00022).toFixed(6)),
        Number((delivery.destinationCoords[1] + 0.00018).toFixed(6)),
      ];

      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === deliveryId
            ? {
                ...d,
                currentCoords: arrivedCoords,
                routeProgress: 1,
                speedKmph: 0,
              }
            : d
        )
      );

      const geo = isWithinGeofence(
        arrivedCoords,
        delivery.destinationCoords,
        GEOFENCE_RADIUS_METERS
      );

      addToast(
        'success',
        'Arrived Inside 100m Geofence',
        `${delivery.truckReg} is ${geo.distanceMeters}m from target village. Driver can now tap Mark Delivered.`
      );
    },
    [deliveries, addToast]
  );

  // STAGE 2: Driver Marks Delivered Inside 100m Geofence -> Generates 4-Digit Handover OTP
  const markDriverDelivered = useCallback(
    (deliveryId) => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return false;

      const geo = isWithinGeofence(
        delivery.currentCoords,
        delivery.destinationCoords,
        GEOFENCE_RADIUS_METERS
      );

      if (!geo.within) {
        addToast(
          'error',
          'Geofence Lock Active',
          `Truck is ${geo.distanceMeters}m away. Must be within ${GEOFENCE_RADIUS_METERS}m of village coordinates.`
        );
        return false;
      }

      const nowIso = new Date().toISOString();
      const otp = delivery.handoverOtp || generateFourDigitOtp();
      const actorName = currentUser?.fullName || delivery.driverName;

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;
          return {
            ...d,
            status: DELIVERY_STATUSES.RECEIVED,
            handoverOtp: otp,
            speedKmph: 0,
            routeProgress: 1,
            verification: {
              ...d.verification,
              stage2GpsArrival: {
                verified: true,
                arrivalCoords: d.currentCoords,
                distanceAtArrivalMeters: geo.distanceMeters,
                timestamp: nowIso,
              },
            },
            auditTrail: [
              ...(d.auditTrail || []),
              {
                id: `AUD-${Date.now()}`,
                timestamp: nowIso,
                actor: actorName,
                role: 'Driver',
                action: 'Stage 2 Geofence Arrival Verified — Handover OTP Issued',
                details: `Truck ${d.truckReg} verified ${geo.distanceMeters}m from ${d.destinationName}. 4-Digit Handover OTP (${otp}) generated.`,
                coords: d.currentCoords,
                otpStatus: `Generated (${otp})`,
                sealStatus: `Intact (${d.sealNumber})`,
              },
            ],
          };
        })
      );

      if (delivery.truckId) {
        setTrucks((prev) =>
          prev.map((t) =>
            t.id === delivery.truckId ? { ...t, status: 'Available' } : t
          )
        );
      }
      if (delivery.driverId) {
        setDrivers((prev) =>
          prev.map((d) =>
            d.id === delivery.driverId ? { ...d, status: 'Available' } : d
          )
        );
      }

      addToast(
        'success',
        `Arrival Verified • OTP: ${otp}`,
        `Share OTP ${otp} with NM Village Coordinator ${delivery.coordinatorName}.`
      );
      return true;
    },
    [deliveries, currentUser, addToast]
  );

  // STAGE 3: NM Village Coordinator Collects Kits (From Driver OR Directly From Godown)
  const verifyStage3Handover = useCallback(
    (
      deliveryId,
      {
        collectionSource = 'driver', // 'driver' | 'godown'
        otpInput = '',
        sealInput = '',
        receivedQty,
        checklist = {},
        remarks = '',
        podPhotoUrl = '',
      }
    ) => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return { ok: false };

      const isDirectGodown = collectionSource === 'godown';

      if (!isDirectGodown) {
        if (!delivery.verification?.stage2GpsArrival?.verified) {
          addToast(
            'error',
            'Awaiting Truck Arrival',
            'Driver must enter the 100m village geofence before handover verification.'
          );
          return { ok: false };
        }
        if (
          String(otpInput).trim() !== String(delivery.handoverOtp || '').trim()
        ) {
          addToast(
            'error',
            'Invalid Handover OTP',
            'Entered 4-digit OTP does not match the Driver handover OTP.'
          );
          return { ok: false };
        }
      }

      if (
        String(sealInput).trim().toUpperCase() !==
        String(delivery.sealNumber || '').trim().toUpperCase()
      ) {
        addToast(
          'error',
          'Seal Number Mismatch',
          `Entered seal does not match expected seal ${delivery.sealNumber}.`
        );
        return { ok: false };
      }

      const parsedQty = Number(receivedQty);
      if (Number.isNaN(parsedQty) || parsedQty < 0) {
        addToast(
          'error',
          'Invalid Quantity',
          'Enter a valid collected kit quantity.'
        );
        return { ok: false };
      }

      if (!podPhotoUrl) {
        addToast(
          'error',
          'Live Camera Photo Required',
          'Capture a live photo proof of kit collection before confirming.'
        );
        return { ok: false };
      }

      const hasMismatch = parsedQty !== Number(delivery.dispatchedQty);
      if (hasMismatch && !String(remarks || '').trim()) {
        addToast(
          'warning',
          'Remarks Mandatory on Mismatch',
          'Quantity differs from dispatched count. Add shortage/damage remarks.'
        );
        return { ok: false };
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.fullName || delivery.coordinatorName;
      const newStatus = hasMismatch
        ? DELIVERY_STATUSES.FLAGGED
        : DELIVERY_STATUSES.RECEIVED;

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;

          const updatedVerification = {
            ...d.verification,
            ...(isDirectGodown
              ? {
                  stage1Dispatch: {
                    verified: true,
                    sealNumberConfirmed: d.sealNumber,
                    verifiedBy: `${actorName} (Direct Godown Pickup)`,
                    timestamp: nowIso,
                    loadingPhotoUrl: podPhotoUrl,
                  },
                  stage2GpsArrival: {
                    verified: true,
                    arrivalCoords: d.sourceCoords,
                    distanceAtArrivalMeters: 0,
                    timestamp: nowIso,
                  },
                }
              : {}),
            stage3Handover: {
              verified: true,
              collectionSource,
              receivedQty: parsedQty,
              hasMismatch,
              checklist,
              remarks: String(remarks || '').trim(),
              podPhotoUrl,
              verifiedBy: actorName,
              timestamp: nowIso,
            },
          };

          const auditEntry = {
            id: `AUD-${Date.now()}`,
            timestamp: nowIso,
            actor: actorName,
            role: 'NM Village Coordinator',
            action: hasMismatch
              ? `Stage 3 Flagged Mismatch (${
                  isDirectGodown ? 'Direct Godown Pickup' : 'Driver Handover'
                })`
              : isDirectGodown
              ? 'Stage 1–3 Direct Godown Collection Verified'
              : 'Stage 3 Dual-Party Receipt Verified',
            details: `${
              isDirectGodown
                ? `Collected directly from ${d.sourceName}`
                : `Collected from Driver ${d.driverName} (${d.truckReg})`
            }. Received ${parsedQty}/${d.dispatchedQty} kits.${
              String(remarks || '').trim()
                ? ` Remarks: ${String(remarks).trim()}`
                : ''
            }`,
            coords: isDirectGodown ? d.sourceCoords : d.destinationCoords,
            otpStatus: isDirectGodown
              ? 'Direct Godown'
              : `Matched (${d.handoverOtp})`,
            sealStatus: `Matched (${d.sealNumber})`,
          };

          return {
            ...d,
            status: newStatus,
            receivedQty: parsedQty,
            collectionSource,
            currentCoords: isDirectGodown
              ? d.destinationCoords
              : d.currentCoords,
            routeProgress: isDirectGodown ? 1 : d.routeProgress,
            verification: updatedVerification,
            auditTrail: [...(d.auditTrail || []), auditEntry],
          };
        })
      );

      // Release truck/driver if lot was picked up directly from godown
      if (isDirectGodown) {
        if (delivery.truckId) {
          setTrucks((prev) =>
            prev.map((t) =>
              t.id === delivery.truckId ? { ...t, status: 'Available' } : t
            )
          );
        }
        if (delivery.driverId) {
          setDrivers((prev) =>
            prev.map((d) =>
              d.id === delivery.driverId ? { ...d, status: 'Available' } : d
            )
          );
        }
      }

      addToast(
        hasMismatch ? 'warning' : 'success',
        hasMismatch
          ? 'Mismatch Flagged to Admin'
          : isDirectGodown
          ? 'Godown Collection Verified'
          : 'Driver Handover Verified',
        hasMismatch
          ? `${deliveryId} flagged (${parsedQty}/${delivery.dispatchedQty} kits). Escalated for Admin reconciliation.`
          : `${parsedQty} kits collected and verified. Villager distribution is now unlocked.`
      );

      return { ok: true, hasMismatch };
    },
    [deliveries, currentUser, addToast]
  );

  // STAGE 4: Villager / Beneficiary Distribution (Aadhaar + 4-Digit OTP + Live Selfie)
  const distributeKitToBeneficiary = useCallback(
    (
      deliveryId,
      {
        beneficiaryName,
        beneficiaryMobile,
        aadhaarNumber,
        otpCode,
        selfiePhotoUrl,
      }
    ) => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return { ok: false };

      const s3 = delivery.verification?.stage3Handover || {};
      if (!s3.verified || s3.hasMismatch) {
        addToast(
          'error',
          'Distribution Locked',
          'Complete Stage 3 receipt verification (with no unresolved mismatch) first.'
        );
        return { ok: false };
      }

      const cleanName = String(beneficiaryName || '').trim();
      const cleanMobile = String(beneficiaryMobile || '').replace(/\s+/g, '');
      const cleanAadhaar = String(aadhaarNumber || '').replace(/\D/g, '');
      const cleanOtp = String(otpCode || '').trim();

      if (!cleanName) {
        addToast(
          'error',
          'Missing Name',
          'Enter the villager / beneficiary full name.'
        );
        return { ok: false };
      }

      if (cleanAadhaar.length !== 12) {
        addToast(
          'error',
          'Invalid Aadhaar Number',
          'Enter a valid 12-digit Aadhaar card number.'
        );
        return { ok: false };
      }

      if (cleanOtp.length !== 4) {
        addToast(
          'error',
          'Invalid OTP',
          'Enter the 4-digit beneficiary verification OTP.'
        );
        return { ok: false };
      }

      if (!selfiePhotoUrl) {
        addToast(
          'error',
          'Live Selfie Required',
          'Capture a live selfie photo of the beneficiary before issuing the kit.'
        );
        return { ok: false };
      }

      const aadhaarMasked = `XXXX-XXXX-${cleanAadhaar.slice(-4)}`;
      const aadhaarKey = `UID-${cleanAadhaar}`;

      // Duplicate-claim prevention per batch (Aadhaar OR Mobile match)
      const duplicate = beneficiaryDistributions.find(
        (rec) =>
          rec.batchCode === delivery.batchCode &&
          ((rec.aadhaarKey && rec.aadhaarKey === aadhaarKey) ||
            (cleanMobile &&
              rec.beneficiaryMobile &&
              rec.beneficiaryMobile.replace(/\s+/g, '') === cleanMobile))
      );

      if (duplicate) {
        addToast(
          'error',
          'Duplicate Claim Blocked',
          `Beneficiary (${
            duplicate.aadhaarMasked || duplicate.beneficiaryMobile
          }) already received kit ${duplicate.serializedKitId} from batch ${
            delivery.batchCode
          }.`
        );
        return { ok: false };
      }

      const receivedPool = Number(
        delivery.receivedQty ?? delivery.dispatchedQty ?? 0
      );
      const currentIssued = Number(
        delivery.verification?.stage4Beneficiary?.distributedCount || 0
      );
      if (currentIssued >= receivedPool) {
        addToast(
          'warning',
          'Lot Fully Distributed',
          'All verified kits in this lot have already been issued.'
        );
        return { ok: false };
      }

      const nowIso = new Date().toISOString();
      const nextSeq = String(currentIssued + 1).padStart(3, '0');
      const serializedKitId = `${delivery.batchCode}-${nextSeq}`;
      const actorName = currentUser?.fullName || delivery.coordinatorName;

      const newRecord = {
        id: `BEN-${Date.now()}`,
        deliveryId: delivery.id,
        villageId: delivery.villageId,
        villageName: delivery.destinationName,
        kitTitle: delivery.kitTitle,
        batchCode: delivery.batchCode,
        beneficiaryName: cleanName,
        beneficiaryMobile: String(beneficiaryMobile || '').trim(),
        aadhaarMasked,
        aadhaarKey,
        otpCode: cleanOtp,
        selfiePhotoUrl,
        serializedKitId,
        coordinatorName: actorName,
        distributedAt: nowIso,
      };

      setBeneficiaryDistributions((prev) => [newRecord, ...prev]);

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;
          const newCount = currentIssued + 1;
          return {
            ...d,
            verification: {
              ...d.verification,
              stage4Beneficiary: {
                verified: true,
                distributedCount: newCount,
                timestamp: nowIso,
              },
            },
            auditTrail: [
              ...(d.auditTrail || []),
              {
                id: `AUD-${Date.now()}`,
                timestamp: nowIso,
                actor: actorName,
                role: 'NM Village Coordinator',
                action: `Stage 4 Villager Issued (${serializedKitId})`,
                details: `Issued to ${cleanName} (Aadhaar ${aadhaarMasked}, Mobile ${String(
                  beneficiaryMobile || ''
                ).trim()}) with Live Selfie & OTP ${cleanOtp}.`,
                coords: d.destinationCoords,
                otpStatus: `Villager OTP (${cleanOtp})`,
                sealStatus: 'Aadhaar + Live Selfie Verified',
              },
            ],
          };
        })
      );

      addToast(
        'success',
        'Kit Issued with Live Selfie',
        `${serializedKitId} issued to ${cleanName} (Aadhaar ${aadhaarMasked}).`
      );

      return { ok: true, record: newRecord };
    },
    [deliveries, beneficiaryDistributions, currentUser, addToast]
  );

  // ADMIN RECONCILIATION: Resolve Flagged Quantity Mismatch
  const resolveMismatchFlag = useCallback(
    (deliveryId, resolutionNotes = '') => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return false;

      const cleanNotes = String(resolutionNotes || '').trim();
      if (!cleanNotes) {
        addToast(
          'warning',
          'Resolution Notes Required',
          'Enter admin reconciliation notes before clearing the mismatch hold.'
        );
        return false;
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.fullName || 'NAAM State Admin';

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;
          return {
            ...d,
            status: DELIVERY_STATUSES.RECEIVED,
            verification: {
              ...d.verification,
              stage3Handover: {
                ...d.verification?.stage3Handover,
                verified: true,
                hasMismatch: false,
                mismatchResolved: true,
                resolutionNotes: cleanNotes,
                resolvedBy: actorName,
                resolvedAt: nowIso,
              },
            },
            auditTrail: [
              ...(d.auditTrail || []),
              {
                id: `AUD-${Date.now()}`,
                timestamp: nowIso,
                actor: actorName,
                role: currentUser?.role || 'Admin',
                action: 'Admin Reconciled Quantity Mismatch',
                details: `Shortage hold cleared (${d.receivedQty}/${d.dispatchedQty} kits approved for village distribution). Notes: ${cleanNotes}`,
                coords: d.destinationCoords,
                otpStatus: d.handoverOtp
                  ? `Matched (${d.handoverOtp})`
                  : 'Direct Godown',
                sealStatus: `Reconciled (${d.sealNumber})`,
              },
            ],
          };
        })
      );

      addToast(
        'success',
        'Mismatch Hold Cleared',
        `${deliveryId} reconciled. Stage 4 Villager Distribution is now unlocked.`
      );
      return true;
    },
    [deliveries, currentUser, addToast]
  );

  // STAGE 5: Admin Audit Lock & Certificate Generation
  const approveAndLockAudit = useCallback(
    (deliveryId, auditNotes = '') => {
      const delivery = deliveries.find((d) => d.id === deliveryId);
      if (!delivery) return false;

      const v = delivery.verification || {};
      if (
        !v.stage1Dispatch?.verified ||
        !v.stage2GpsArrival?.verified ||
        !v.stage3Handover?.verified ||
        v.stage3Handover?.hasMismatch ||
        !v.stage4Beneficiary?.verified
      ) {
        addToast(
          'error',
          'Audit Lock Blocked',
          'All preceding stages (1–4) must be verified with no open mismatch flags.'
        );
        return false;
      }

      const nowIso = new Date().toISOString();
      const actorName = currentUser?.fullName || 'NAAM State Admin';
      const certificateId = `CERT-NAAM-${delivery.id.replace('DLV-', '')}`;
      const cleanNotes = String(auditNotes || '').trim();

      setDeliveries((prev) =>
        prev.map((d) => {
          if (d.id !== deliveryId) return d;
          return {
            ...d,
            status: DELIVERY_STATUSES.COMPLETED,
            verification: {
              ...d.verification,
              stage5AdminAudit: {
                locked: true,
                certificateId,
                approvedBy: actorName,
                approvedAt: nowIso,
                notes: cleanNotes,
              },
            },
            auditTrail: [
              ...(d.auditTrail || []),
              {
                id: `AUD-${Date.now()}`,
                timestamp: nowIso,
                actor: actorName,
                role: currentUser?.role || 'Admin',
                action: 'Stage 5 Admin Audit Locked',
                details: `Verified Distribution Certificate ${certificateId} issued.${
                  cleanNotes ? ` Notes: ${cleanNotes}` : ''
                }`,
                coords: d.destinationCoords,
                otpStatus: d.handoverOtp
                  ? `Matched (${d.handoverOtp})`
                  : 'Direct Godown',
                sealStatus: `Audit Locked (${d.sealNumber})`,
              },
            ],
          };
        })
      );

      addToast(
        'success',
        'Audit Approved & Locked',
        `${deliveryId} marked Completed. Certificate ${certificateId} is ready to print.`
      );
      return true;
    },
    [deliveries, currentUser, addToast]
  );

  // =========================================================================
  // LIVE METRICS & SIDEBAR BADGE COUNTS
  // =========================================================================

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
        d.status === DELIVERY_STATUSES.RECEIVED &&
        !d.verification?.stage3Handover?.verified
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
      verifiedKits: totalVerifiedKits,
      verifiedDeliveredKits: totalVerifiedKits,
      flaggedKits: stockTotals.flagged,

      totalBeneficiaries: beneficiaryDistributions.length,
      beneficiariesServed: beneficiaryDistributions.length,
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

  const contextValue = useMemo(
    () => ({
      // Metrics & KPIs
      metrics,
      dashboardMetrics: metrics,

      // Domain collections
      godowns,
      villages,
      kits,
      trucks,
      drivers,
      users,
      deliveries,
      beneficiaryDistributions,

      // Auth & Navigation
      isAuthenticated,
      currentUser,
      activeView,
      setActiveView,
      login,
      loginAsRole: switchRole,
      quickLogin: switchRole,
      switchRole,
      logout,

      // Modals, Drawers & Live Map
      auditDeliveryId,
      setAuditDeliveryId,
      certificateDeliveryId,
      setCertificateDeliveryId,
      selectedMapDeliveryId,
      setSelectedMapDeliveryId,
      openLiveMapForDelivery,
      resetDemoData,

      // Toasts (aliases included for compatibility)
      toasts,
      addToast,
      dismissToast,
      removeToast: dismissToast,

      // Inventory
      getKitStockStats,
      addKit,
      updateKit,
      deleteKit,

      // Infrastructure, Fleet & Users CRUD
      addGodown,
      updateGodown,
      addVillage,
      updateVillage,
      addTruck,
      updateTruck,
      deleteTruck,
      addDriver,
      updateDriver,
      deleteDriver,
      addUser,
      updateUser,
      toggleUserStatus,
      toggleUserActive: toggleUserStatus,
      deleteUser,

      // Distribution & 5-Stage Verification Engine
      createDelivery,
      assignTransportToDelivery,
      verifyStage1Dispatch,
      advanceTruckAlongRoute,
      simulateArrivalInsideGeofence,
      markDriverDelivered,
      verifyStage3Handover,
      distributeKitToBeneficiary,
      resolveMismatchFlag,
      approveAndLockAudit,
    }),
    [
      metrics,
      godowns,
      villages,
      kits,
      trucks,
      drivers,
      users,
      deliveries,
      beneficiaryDistributions,
      isAuthenticated,
      currentUser,
      activeView,
      login,
      switchRole,
      logout,
      auditDeliveryId,
      certificateDeliveryId,
      selectedMapDeliveryId,
      openLiveMapForDelivery,
      resetDemoData,
      toasts,
      addToast,
      dismissToast,
      getKitStockStats,
      addKit,
      updateKit,
      deleteKit,
      addGodown,
      updateGodown,
      addVillage,
      updateVillage,
      addTruck,
      updateTruck,
      deleteTruck,
      addDriver,
      updateDriver,
      deleteDriver,
      addUser,
      updateUser,
      toggleUserStatus,
      deleteUser,
      createDelivery,
      assignTransportToDelivery,
      verifyStage1Dispatch,
      advanceTruckAlongRoute,
      simulateArrivalInsideGeofence,
      markDriverDelivered,
      verifyStage3Handover,
      distributeKitToBeneficiary,
      resolveMismatchFlag,
      approveAndLockAudit,
    ]
  );

  return (
    <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside an AppProvider');
  }
  return ctx;
}

export default AppContext;