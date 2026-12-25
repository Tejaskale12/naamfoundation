import React, { useState } from 'react';
import {
  Database,
  KeyRound,
  MapPin,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DEMO_MODE } from '../../services/api';
import NaamLogo from '../common/NaamLogo';

const EMPTY_PASSWORDS = { old: '', next: '', again: '' };

function ChangePassword() {
  const { changePassword, addToast } = useApp();
  const [form, setForm] = useState(EMPTY_PASSWORDS);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (form.next !== form.again) {
      addToast('error', 'Not Saved', 'The two new passwords are not the same.');
      return;
    }
    setSaving(true);
    const saved = await changePassword(form.old, form.next);
    setSaving(false);
    if (saved) setForm(EMPTY_PASSWORDS);
  };

  return (
    <section className="card-surface p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
          <KeyRound className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-900 sm:text-base">Change My Password</h2>
          <p className="text-xs text-slate-500">Your other phones and computers are logged out. This one stays logged in.</p>
        </div>
      </div>
      <form onSubmit={submit} className="mt-4 grid grid-cols-1 items-end gap-3 md:grid-cols-4">
        {[['old', 'Old Password', 'current-password'], ['next', 'New Password (Minimum 8)', 'new-password'], ['again', 'New Password Again', 'new-password']].map(([name, label, autoComplete]) => (
          <label key={name} className="block text-xs font-semibold text-slate-700">
            <span className="mb-1 block">{label} *</span>
            <input type="password" required minLength={name === 'old' ? undefined : 8} maxLength={72} autoComplete={autoComplete} value={form[name]}
              onChange={(e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))} className="input-field" />
          </label>
        ))}
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving...' : 'Change Password'}</button>
      </form>
    </section>
  );
}

export default function SettingsView() {
  const {
    currentUser,
    deliveries,
    trucks,
    drivers,
    kits,
    users,
    beneficiaryDistributions,
  } = useApp();

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      {/* Organization & Brand Asset Card */}
      <section className="card-surface p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-naam-border pb-5 sm:flex-row sm:items-center">
          <NaamLogo size="lg" variant="light" showTagline />
          <div className="rounded-xl border border-emerald-200 bg-naam-green-soft px-3.5 py-2 text-xs">
            <p className="font-bold text-naam-green">
              NAAM Foundation • KDMS v1.0
            </p>
            <p className="text-[11px] text-slate-600">
              Maharashtra Rural Relief Operations
            </p>
          </div>
        </div>

        <div className="mt-5">
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <MapPin className="h-4 w-4 text-naam-amber" />
              <span>Arrival Check</span>
            </div>
            <p className="mt-1.5 leading-relaxed text-slate-600">
              A driver gets the handover OTP only near the saved location of the village (normally within 100 m).
            </p>
          </div>
        </div>
      </section>

      <ChangePassword />

      {currentUser.role === 'Admin' && (
      <section className="card-surface p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
            <Database className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              Saved Records
            </h2>
            <p className="text-xs text-slate-500">
              Active records in the system
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Deliveries
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {deliveries.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Trucks
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {trucks.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Drivers
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {drivers.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Kit Batches
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {kits.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Villager Issues
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {beneficiaryDistributions.length}
            </p>
          </div>
          <div className="rounded-xl border border-naam-border bg-slate-50/70 p-3 text-center">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Users
            </p>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {users.length}
            </p>
          </div>
        </div>
      </section>
      )}

      <section className="card-surface p-5 text-xs text-slate-600 sm:p-6">
        Signed in as <strong className="text-slate-900">{currentUser.fullName}</strong> ({currentUser.roleLabel}).
        {DEMO_MODE && ' Demo mode is on: test buttons for GPS and photos are shown.'}
      </section>
    </div>
  );
}