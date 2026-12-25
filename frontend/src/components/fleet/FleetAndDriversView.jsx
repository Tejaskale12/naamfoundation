import React, { useState } from 'react';
import { Briefcase, Truck, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import CrudPanel from '../common/CrudPanel';
import Select from '../common/Select';
import { StatusBadge } from '../common/StatusBadge';
import { ddmmyyyyToIsoDate } from '../../utils/geoAndFormat';

const ALL = ''; // vendor filter
const NO_VENDOR = 'none';
const FUEL_TYPES = ['Diesel', 'Petrol', 'CNG', 'Electric'];
const asOptions = (values) => values.map((value) => ({ value, label: value }));

function StatCard({ label, value, note, icon: Icon, tone }) {
  return (
    <div className="card-surface p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></div>
      </div>
      <p className="mt-2.5 text-2xl font-extrabold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </div>
  );
}

export default function FleetAndDriversView() {
  const { trucks, drivers, users, addTruck, updateTruck, addUser, updateUser, inactive } = useApp();
  const [tab, setTab] = useState('trucks');
  const [vendorFilter, setVendorFilter] = useState(ALL);

  const vendors = users.filter((u) => u.role === 'Vendor' && u.active);
  // Vendors of the filter: all active ones, and an inactive one while it still has vehicles
  const vehiclesOf = (rows, vendor) => (vendor === ALL ? rows : rows.filter((t) => (t.vendorId || NO_VENDOR) === vendor));
  const filterVendors = [
    ...users.filter((u) => u.role === 'Vendor' && (u.active || vehiclesOf([...trucks, ...inactive.trucks], u.id).length)).map((u) => ({ id: u.id, name: u.fullName })),
    ...(vehiclesOf([...trucks, ...inactive.trucks], NO_VENDOR).length ? [{ id: NO_VENDOR, name: 'No vendor' }] : []),
  ];
  const vendor = filterVendors.some((v) => v.id === vendorFilter) ? vendorFilter : ALL; // the selected one can be deleted
  const count = (rows, status) => rows.filter((row) => row.status === status).length;
  // Keeps a fuel type that is not in the list above
  const fuels = [...new Set([...FUEL_TYPES, ...trucks.map((t) => t.fuelType).filter(Boolean)])];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Registered Vehicles" value={trucks.length} icon={Truck} tone="bg-emerald-50 text-naam-green"
          note={`${count(trucks, 'Available')} available, ${count(trucks, 'In Transit')} in transit`} />
        <StatCard label="Drivers" value={drivers.length} icon={UserCheck} tone="bg-blue-50 text-blue-700"
          note={`${count(drivers, 'Available')} ready, ${count(drivers, 'On Trip')} on trip`} />
        <StatCard label="Vendors" value={vendors.length} icon={Briefcase} tone="bg-purple-50 text-purple-700"
          note="Add vendors in Users & Roles" />
      </section>

      <div className="inline-flex rounded-xl border border-naam-border bg-white p-1 shadow-sm">
        {[['trucks', 'Vehicles', Truck], ['drivers', 'Drivers', UserCheck]].map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-colors sm:text-sm ${
              tab === id ? 'bg-naam-green text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'trucks' ? (
        <CrudPanel
          key="trucks" title="Vehicles" itemName="Vehicle" subtitle="Vehicle number, model, capacity, fuel and vendor"
          rows={vehiclesOf(trucks, vendor)} offRows={vehiclesOf(inactive.trucks, vendor)} path="vehicles" filterKey={vendor}
          moreButtons={(
            <Select aria-label="Vehicles of vendor" value={vendor} onChange={(e) => setVendorFilter(e.target.value)} className="input-field w-auto py-2 text-xs sm:text-sm">
              <option value={ALL}>All vendors ({trucks.length})</option>
              {filterVendors.map((v) => <option key={v.id} value={v.id}>{v.name} ({vehiclesOf(trucks, v.id).length})</option>)}
            </Select>
          )}
          onAdd={addTruck} onUpdate={updateTruck}
          search={(t) => `${t.regNumber} ${t.truckType} ${t.vendorName} ${t.fuelType} ${t.maxKits} kits ${t.status || 'Inactive'}`}
          toForm={(t) => t}
          columns={[
            { label: 'Vehicle', render: (t) => <><p className="font-bold text-slate-900">{t.regNumber}</p><p className="text-slate-500">{t.truckType}</p></> },
            { label: 'Capacity', render: (t) => `${t.maxKits} kits` },
            { label: 'Fuel', render: (t) => t.fuelType || '—' },
            { label: 'Vendor', render: (t) => t.vendorName || '—' },
            { label: 'Status', render: (t) => <StatusBadge status={t.status || 'Inactive'} /> },
          ]}
          fields={[
            { name: 'regNumber', label: 'Vehicle Number', required: true, placeholder: 'MH12AB1234' },
            { name: 'truckType', label: 'Vehicle Model', required: true, maxLength: 80, placeholder: 'Tata Ace' },
            { name: 'maxKits', label: 'Capacity (Kits)', required: true, type: 'number', min: 1 },
            { name: 'fuelType', label: 'Fuel Type', required: true, options: asOptions(fuels) },
            { name: 'vendorId', label: 'Vendor', initial: vendors.some((v) => v.id === vendor) ? vendor : '', options: vendors.map((v) => ({ value: v.id, label: v.fullName })) },
          ]}
        />
      ) : (
        <CrudPanel
          key="drivers" title="Drivers" itemName="Driver" subtitle="Driver contact, licence and login"
          rows={drivers} offRows={users.filter((u) => u.role === 'Driver' && !u.active)} path="users"
          search={(d) => `${d.fullName} ${d.mobile} ${d.email} ${d.dlNumber} ${d.dlExpiry} ${d.status || 'Inactive'}`}
          onAdd={(form) => addUser({ ...form, role: 'Driver' })} onUpdate={(id, form) => updateUser(id, { ...form, role: 'Driver' })}
          toForm={(d) => ({ ...d, dlExpiry: ddmmyyyyToIsoDate(d.dlExpiry) })}
          columns={[
            { label: 'Driver', render: (d) => <p className="font-bold text-slate-900">{d.fullName}</p> },
            { label: 'Contact', render: (d) => <><p>{d.mobile}</p><p className="text-slate-500">{d.email}</p></> },
            { label: 'Licence Number', render: (d) => <span className="font-mono">{d.dlNumber}</span> },
            { label: 'Licence Valid Till', render: (d) => d.dlExpiry || '—' },
            { label: 'Status', render: (d) => <StatusBadge status={d.status || 'Inactive'} /> },
          ]}
          fields={[
            { name: 'fullName', label: 'Full Name', required: true },
            { name: 'mobile', label: 'Mobile Number', required: true, inputMode: 'numeric' },
            { name: 'email', label: 'Email', type: 'email' },
            { name: 'dlNumber', label: 'Driving Licence Number', required: true },
            { name: 'dlExpiry', label: 'Licence Valid Till', type: 'date' },
            { name: 'password', label: 'Password', type: 'password', minLength: 8, requiredOnAdd: true, autoComplete: 'new-password',
              hint: 'Minimum 8 characters. When editing, leave empty to keep the old one.' },
          ]}
        />
      )}
    </div>
  );
}
