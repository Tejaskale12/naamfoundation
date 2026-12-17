import React, { useState, useMemo } from 'react';
import {
  Truck,
  UserCheck,
  Plus,
  Search,
  Edit3,
  ShieldCheck,
  AlertTriangle,
  Radio,
  Phone,
  IdCard,
  Calendar,
  Briefcase,
  Wrench,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';
import { formatDateDDMMYYYY } from '../../utils/geoAndFormat';

const TRUCK_TYPES = ['Tata Ace', 'Bolero Pickup', 'Eicher 14ft', '10-Wheeler'];
const TRUCK_STATUSES = ['Available', 'In Transit', 'Maintenance'];
const PUC_STATUSES = ['Valid', 'Expiring Soon'];
const LICENSE_CLASSES = ['LMV', 'HMV'];
const DRIVER_STATUSES = ['Available', 'On Trip', 'Off Duty'];

const EMPTY_TRUCK_FORM = {
  regNumber: '',
  truckType: 'Eicher 14ft',
  capacityTons: '4.5',
  maxKits: '150',
  vendorName: '',
  rcNumber: '',
  insuranceExpiry: '31-12-2027',
  fitnessPucStatus: 'Valid',
  gpsTrackerId: '',
  status: 'Available',
};

const EMPTY_DRIVER_FORM = {
  fullName: '',
  mobile: '',
  emergencyContact: '',
  dlNumber: '',
  dlExpiry: '31-12-2029',
  licenseClass: 'HMV',
  assignedTruckId: '',
  experienceYears: '5',
  status: 'Available',
  aadhaarId: '[Aadhaar Redacted]',
};

export default function FleetAndDriversView() {
  const {
    trucks,
    drivers,
    addTruck,
    updateTruck,
    addDriver,
    updateDriver,
  } = useApp();

  const [activeTab, setActiveTab] = useState('trucks');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  // Truck Modal State
  const [truckModalOpen, setTruckModalOpen] = useState(false);
  const [editingTruck, setEditingTruck] = useState(null);
  const [truckForm, setTruckForm] = useState(EMPTY_TRUCK_FORM);

  // Driver Modal State
  const [driverModalOpen, setDriverModalOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [driverForm, setDriverForm] = useState(EMPTY_DRIVER_FORM);

  // Fleet & Driver KPI Summary
  const summaryStats = useMemo(() => {
    const availableTrucks = trucks.filter((t) => t.status === 'Available').length;
    const transitTrucks = trucks.filter((t) => t.status === 'In Transit').length;
    const expiringPuc = trucks.filter((t) => t.fitnessPucStatus === 'Expiring Soon').length;
    const availableDrivers = drivers.filter((d) => d.status === 'Available').length;
    const onTripDrivers = drivers.filter((d) => d.status === 'On Trip').length;

    return {
      totalTrucks: trucks.length,
      availableTrucks,
      transitTrucks,
      expiringPuc,
      totalDrivers: drivers.length,
      availableDrivers,
      onTripDrivers,
    };
  }, [trucks, drivers]);

  // Lookup helpers
  const truckById = useMemo(() => {
    const map = new Map();
    trucks.forEach((t) => map.set(t.id, t));
    return map;
  }, [trucks]);

  // Filtered Trucks
  const filteredTrucks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trucks.filter((t) => {
      const matchesStatus =
        statusFilter === 'All' ||
        t.status === statusFilter ||
        t.fitnessPucStatus === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      return (
        t.regNumber.toLowerCase().includes(q) ||
        t.truckType.toLowerCase().includes(q) ||
        t.vendorName.toLowerCase().includes(q) ||
        t.rcNumber.toLowerCase().includes(q) ||
        t.gpsTrackerId.toLowerCase().includes(q)
      );
    });
  }, [trucks, searchQuery, statusFilter]);

  // Filtered Drivers
  const filteredDrivers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return drivers.filter((d) => {
      const matchesStatus =
        statusFilter === 'All' ||
        d.status === statusFilter ||
        d.licenseClass === statusFilter;
      if (!matchesStatus) return false;
      if (!q) return true;
      const assignedTruck = truckById.get(d.assignedTruckId);
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.mobile.toLowerCase().includes(q) ||
        d.dlNumber.toLowerCase().includes(q) ||
        (assignedTruck?.regNumber || '').toLowerCase().includes(q)
      );
    });
  }, [drivers, searchQuery, statusFilter, truckById]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSearchQuery('');
    setStatusFilter('All');
  };

  // Truck Modal Handlers
  const openAddTruckModal = () => {
    setEditingTruck(null);
    setTruckForm({
      ...EMPTY_TRUCK_FORM,
      gpsTrackerId: `GPS-NAAM-${107 + trucks.length}`,
      insuranceExpiry: formatDateDDMMYYYY(
        new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
      ),
    });
    setTruckModalOpen(true);
  };

  const openEditTruckModal = (truck) => {
    setEditingTruck(truck);
    setTruckForm({
      regNumber: truck.regNumber,
      truckType: truck.truckType,
      capacityTons: String(truck.capacityTons),
      maxKits: String(truck.maxKits),
      vendorName: truck.vendorName,
      rcNumber: truck.rcNumber,
      insuranceExpiry: truck.insuranceExpiry,
      fitnessPucStatus: truck.fitnessPucStatus,
      gpsTrackerId: truck.gpsTrackerId,
      status: truck.status,
    });
    setTruckModalOpen(true);
  };

  const handleSaveTruck = (event) => {
    event.preventDefault();
    if (!truckForm.regNumber.trim() || !truckForm.vendorName.trim()) return;

    if (editingTruck) {
      updateTruck(editingTruck.id, truckForm);
    } else {
      addTruck(truckForm);
    }
    setTruckModalOpen(false);
    setEditingTruck(null);
  };

  // Driver Modal Handlers
  const openAddDriverModal = () => {
    setEditingDriver(null);
    setDriverForm({
      ...EMPTY_DRIVER_FORM,
      aadhaarId: '[Aadhaar Redacted]',
    });
    setDriverModalOpen(true);
  };

  const openEditDriverModal = (driver) => {
    setEditingDriver(driver);
    setDriverForm({
      fullName: driver.fullName,
      mobile: driver.mobile,
      emergencyContact: driver.emergencyContact,
      dlNumber: driver.dlNumber,
      dlExpiry: driver.dlExpiry,
      licenseClass: driver.licenseClass,
      assignedTruckId: driver.assignedTruckId || '',
      experienceYears: String(driver.experienceYears),
      status: driver.status,
      aadhaarId: driver.aadhaarId || '[Aadhaar Redacted]',
    });
    setDriverModalOpen(true);
  };

  const handleSaveDriver = (event) => {
    event.preventDefault();
    if (!driverForm.fullName.trim() || !driverForm.dlNumber.trim()) return;

    const safePayload = {
      ...driverForm,
      aadhaarId: '[Aadhaar Redacted]',
    };

    if (editingDriver) {
      updateDriver(editingDriver.id, safePayload);
    } else {
      addDriver(safePayload);
    }
    setDriverModalOpen(false);
    setEditingDriver(null);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Top Fleet & Driver Overview Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Registered Fleet
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-naam-green">
              <Truck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {summaryStats.totalTrucks} Trucks
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summaryStats.availableTrucks} Available •{' '}
            {summaryStats.transitTrucks} In Transit
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active Drivers
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {summaryStats.totalDrivers} Drivers
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summaryStats.availableDrivers} Ready • {summaryStats.onTripDrivers}{' '}
            On Trip
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Fitness / PUC Alerts
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-naam-amber">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {summaryStats.expiringPuc} Expiring Soon
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Compliance monitored prior to dispatch
          </p>
        </div>

        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              GPS Telemetry Units
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <Radio className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {trucks.filter((t) => Boolean(t.gpsTrackerId)).length} Linked
          </p>
          <p className="mt-1 text-xs text-slate-500">
            100% geofence-enabled tracking fleet
          </p>
        </div>
      </section>

      {/* Main Tabbed Directory Container */}
      <section className="card-surface overflow-hidden">
        {/* Tabs + Toolbar */}
        <div className="flex flex-col gap-4 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          {/* Segmented Tabs */}
          <div className="inline-flex rounded-xl border border-naam-border bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => handleTabChange('trucks')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                activeTab === 'trucks'
                  ? 'bg-naam-green text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Truck className="h-4 w-4" />
              <span>Trucks Directory ({trucks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('drivers')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all sm:text-sm ${
                activeTab === 'drivers'
                  ? 'bg-naam-green text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              <span>Truck Drivers Directory ({drivers.length})</span>
            </button>
          </div>

          {/* Search, Filter & Add CTA */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeTab === 'trucks'
                    ? 'Search Reg No, vendor, RC, GPS...'
                    : 'Search driver, mobile, DL, truck...'
                }
                className="input-field pl-9 py-2 text-xs sm:text-sm"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by status"
            >
              <option value="All">All Statuses</option>
              {activeTab === 'trucks' ? (
                <>
                  {TRUCK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value="Expiring Soon">PUC Expiring Soon</option>
                </>
              ) : (
                <>
                  {DRIVER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                  <option value="HMV">HMV License</option>
                  <option value="LMV">LMV License</option>
                </>
              )}
            </select>

            {activeTab === 'trucks' ? (
              <button
                type="button"
                onClick={openAddTruckModal}
                className="btn-primary py-2 text-xs sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Truck</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openAddDriverModal}
                className="btn-primary py-2 text-xs sm:text-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Driver</span>
              </button>
            )}
          </div>
        </div>

        {/* TAB 1: TRUCKS DIRECTORY TABLE */}
        {activeTab === 'trucks' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Truck Reg. No &amp; Type</th>
                  <th className="px-4 py-3">Capacity (Tons / Kits)</th>
                  <th className="px-4 py-3">Transport Vendor</th>
                  <th className="px-4 py-3">RC &amp; Insurance</th>
                  <th className="px-4 py-3">Fitness / PUC</th>
                  <th className="px-4 py-3">GPS Tracker</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-naam-border">
                {filteredTrucks.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      No trucks match your current search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredTrucks.map((truck) => (
                    <tr
                      key={truck.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                            {truck.status === 'Maintenance' ? (
                              <Wrench className="h-4 w-4 text-red-600" />
                            ) : (
                              <Truck className="h-4 w-4 text-naam-green" />
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">
                              {truck.regNumber}
                            </p>
                            <p className="text-xs font-medium text-slate-500">
                              {truck.truckType}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-xs font-bold text-slate-900">
                          {truck.capacityTons} Tons
                        </p>
                        <p className="text-xs text-slate-500">
                          Max {truck.maxKits} kits
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="max-w-[200px] text-xs font-semibold text-slate-800">
                          {truck.vendorName}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-mono text-xs font-semibold text-slate-700">
                          {truck.rcNumber}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          Ins. Exp: {truck.insuranceExpiry}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={truck.fitnessPucStatus} />
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          <Radio className="h-3 w-3 text-naam-green" />
                          {truck.gpsTrackerId}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={truck.status} />
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditTruckModal(truck)}
                          className="inline-flex items-center gap-1 rounded-lg border border-naam-border bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-naam-green"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2: TRUCK DRIVERS DIRECTORY TABLE */}
        {activeTab === 'drivers' && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3">Driver Name &amp; Contact</th>
                  <th className="px-4 py-3">Emergency Contact</th>
                  <th className="px-4 py-3">Driving License (DL)</th>
                  <th className="px-4 py-3">Assigned Truck</th>
                  <th className="px-4 py-3">Experience &amp; KYC</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-naam-border">
                {filteredDrivers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-10 text-center text-sm text-slate-500"
                    >
                      No drivers match your current search or filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredDrivers.map((driver) => {
                    const assignedTruck = truckById.get(driver.assignedTruckId);
                    return (
                      <tr
                        key={driver.id}
                        className="transition-colors hover:bg-slate-50/80"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-naam-green/10 text-xs font-bold text-naam-green">
                              {driver.fullName
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">
                                {driver.fullName}
                              </p>
                              <p className="flex items-center gap-1 text-xs text-slate-500">
                                <Phone className="h-3 w-3 text-slate-400" />
                                {driver.mobile}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-700">
                            {driver.emergencyContact}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-slate-800">
                              {driver.dlNumber}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                              {driver.licenseClass}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Exp: {driver.dlExpiry}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          {assignedTruck ? (
                            <div>
                              <p className="text-xs font-bold text-naam-green">
                                {assignedTruck.regNumber}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {assignedTruck.truckType}
                              </p>
                            </div>
                          ) : (
                            <span className="text-xs italic text-slate-400">
                              Unassigned
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                            <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                            {driver.experienceYears} yrs exp
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                            <IdCard className="h-3 w-3 text-slate-400" />
                            <span className="font-mono text-[10px]">
                              {driver.aadhaarId || '[Aadhaar Redacted]'}
                            </span>
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <StatusBadge status={driver.status} />
                        </td>

                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openEditDriverModal(driver)}
                            className="inline-flex items-center gap-1 rounded-lg border border-naam-border bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-naam-green"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ADD / EDIT TRUCK MODAL */}
      <Modal
        isOpen={truckModalOpen}
        onClose={() => setTruckModalOpen(false)}
        title={
          editingTruck
            ? `Edit Truck — ${editingTruck.regNumber}`
            : 'Register New Transport Truck'
        }
        subtitle="Maintain verified RC, insurance, PUC compliance, and GPS telemetry mapping"
        size="lg"
      >
        <form onSubmit={handleSaveTruck} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Truck Registration No. *
              </label>
              <input
                type="text"
                required
                value={truckForm.regNumber}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, regNumber: e.target.value }))
                }
                placeholder="e.g., MH12 XY 9876"
                className="input-field uppercase"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Truck Type *
              </label>
              <select
                value={truckForm.truckType}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, truckType: e.target.value }))
                }
                className="input-field"
              >
                {TRUCK_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Load Capacity (Tons) *
              </label>
              <input
                type="number"
                step="0.1"
                min="0.5"
                required
                value={truckForm.capacityTons}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, capacityTons: e.target.value }))
                }
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Max Kit Capacity *
              </label>
              <input
                type="number"
                min="10"
                required
                value={truckForm.maxKits}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, maxKits: e.target.value }))
                }
                className="input-field"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Transport Vendor Name *
              </label>
              <input
                type="text"
                required
                value={truckForm.vendorName}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, vendorName: e.target.value }))
                }
                placeholder="e.g., Sahyadri Rural Logistics Pvt. Ltd."
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                RC Number *
              </label>
              <input
                type="text"
                required
                value={truckForm.rcNumber}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, rcNumber: e.target.value }))
                }
                placeholder="RC-MH12-2024-00112"
                className="input-field uppercase"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Insurance Expiry (dd-mm-yyyy) *
              </label>
              <input
                type="text"
                required
                value={truckForm.insuranceExpiry}
                onChange={(e) =>
                  setTruckForm((p) => ({
                    ...p,
                    insuranceExpiry: e.target.value,
                  }))
                }
                placeholder="15-08-2027"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Fitness / PUC Status
              </label>
              <select
                value={truckForm.fitnessPucStatus}
                onChange={(e) =>
                  setTruckForm((p) => ({
                    ...p,
                    fitnessPucStatus: e.target.value,
                  }))
                }
                className="input-field"
              >
                {PUC_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                GPS Tracker ID *
              </label>
              <input
                type="text"
                required
                value={truckForm.gpsTrackerId}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, gpsTrackerId: e.target.value }))
                }
                placeholder="GPS-NAAM-107"
                className="input-field uppercase"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Operational Status
              </label>
              <select
                value={truckForm.status}
                onChange={(e) =>
                  setTruckForm((p) => ({ ...p, status: e.target.value }))
                }
                className="input-field"
              >
                {TRUCK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
            <button
              type="button"
              onClick={() => setTruckModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              <span>{editingTruck ? 'Save Changes' : 'Register Truck'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT DRIVER MODAL */}
      <Modal
        isOpen={driverModalOpen}
        onClose={() => setDriverModalOpen(false)}
        title={
          editingDriver
            ? `Edit Driver — ${editingDriver.fullName}`
            : 'Register Truck Driver'
        }
        subtitle="Driving license verification details used during Stage 1 Godown Dispatch"
        size="lg"
      >
        <form onSubmit={handleSaveDriver} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={driverForm.fullName}
                onChange={(e) =>
                  setDriverForm((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="e.g., Ashok Shankar Mane"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mobile Number *
              </label>
              <input
                type="text"
                required
                value={driverForm.mobile}
                onChange={(e) =>
                  setDriverForm((p) => ({ ...p, mobile: e.target.value }))
                }
                placeholder="+91 98230 XXXXX"
                className="input-field"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Emergency Contact *
              </label>
              <input
                type="text"
                required
                value={driverForm.emergencyContact}
                onChange={(e) =>
                  setDriverForm((p) => ({
                    ...p,
                    emergencyContact: e.target.value,
                  }))
                }
                placeholder="+91 98230 XXXXX (Family Member Name)"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driving License (DL) Number *
              </label>
              <input
                type="text"
                required
                value={driverForm.dlNumber}
                onChange={(e) =>
                  setDriverForm((p) => ({ ...p, dlNumber: e.target.value }))
                }
                placeholder="MH12 20180045120"
                className="input-field uppercase"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                DL Expiry (dd-mm-yyyy) *
              </label>
              <input
                type="text"
                required
                value={driverForm.dlExpiry}
                onChange={(e) =>
                  setDriverForm((p) => ({ ...p, dlExpiry: e.target.value }))
                }
                placeholder="14-05-2029"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                License Class
              </label>
              <select
                value={driverForm.licenseClass}
                onChange={(e) =>
                  setDriverForm((p) => ({ ...p, licenseClass: e.target.value }))
                }
                className="input-field"
              >
                {LICENSE_CLASSES.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls} ({cls === 'HMV' ? 'Heavy Motor Vehicle' : 'Light Motor Vehicle'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assigned Truck
              </label>
              <select
                value={driverForm.assignedTruckId}
                onChange={(e) =>
                  setDriverForm((p) => ({
                    ...p,
                    assignedTruckId: e.target.value,
                  }))
                }
                className="input-field"
              >
                <option value="">-- Unassigned --</option>
                {trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.regNumber} ({t.truckType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Years of Experience
              </label>
              <input
                type="number"
                min="0"
                max="50"
                value={driverForm.experienceYears}
                onChange={(e) =>
                  setDriverForm((p) => ({
                    ...p,
                    experienceYears: e.target.value,
                  }))
                }
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Driver Status
              </label>
              <select
                value={driverForm.status}
                onChange={(e) =>
                  setDriverForm((p) => ({ ...p, status: e.target.value }))
                }
                className="input-field"
              >
                {DRIVER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Government KYC Reference (Privacy Protected)</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-naam-green">
                  <ShieldCheck className="h-3 w-3" />
                  Redacted in Frontend
                </span>
              </label>
              <input
                type="text"
                readOnly
                value="[Aadhaar Redacted]"
                className="input-field bg-slate-100 font-mono text-xs text-slate-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
            <button
              type="button"
              onClick={() => setDriverModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              <span>{editingDriver ? 'Save Changes' : 'Register Driver'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}