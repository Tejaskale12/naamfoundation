import React, { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Edit3,
  ShieldCheck,
  ShieldAlert,
  Phone,
  Mail,
  MapPin,
  IdCard,
  CheckCircle2,
  Lock,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { RBAC_MATRIX } from '../../data/mockData';
import { Modal } from '../common/Modal';
import { StatusBadge } from '../common/StatusBadge';

const ROLES = ['Admin', 'Driver', 'Field Executive', 'Beneficiary'];

const EMPTY_USER_FORM = {
  fullName: '',
  mobile: '',
  email: '',
  role: 'Field Executive',
  panNumber: '',
  aadhaarId: '[Aadhaar Redacted]',
  assignedLocation: '',
  active: true,
};

function getPermissionChipClass(permission) {
  const lower = String(permission || '').toLowerCase();
  if (lower.includes('no access')) {
    return 'bg-slate-100 text-slate-400 border-slate-200';
  }
  if (
    lower.includes('full') ||
    lower.includes('approve') ||
    lower.includes('create') ||
    lower.includes('execute') ||
    lower.includes('verify')
  ) {
    return 'bg-emerald-50 text-naam-green border-emerald-200';
  }
  if (lower.includes('review') || lower.includes('audit') || lower.includes('generate')) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-blue-50 text-blue-700 border-blue-200';
}

export default function UserManagementView() {
  const { users, currentUser, addUser, updateUser, toggleUserActive } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Add / Edit User Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formState, setFormState] = useState(EMPTY_USER_FORM);

  // Summary counts by role
  const roleStats = useMemo(() => {
    const activeCount = users.filter((u) => u.active).length;
    return {
      total: users.length,
      activeCount,
      inactiveCount: users.length - activeCount,
      Admin: users.filter((u) => u.role === 'Admin').length,
      Driver: users.filter((u) => u.role === 'Driver').length,
      'Field Executive': users.filter((u) => u.role === 'Field Executive').length,
      Beneficiary: users.filter((u) => u.role === 'Beneficiary').length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'All' && u.role !== roleFilter) return false;
      if (statusFilter === 'Active' && !u.active) return false;
      if (statusFilter === 'Inactive' && u.active) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.mobile.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q) ||
        (u.panNumber || '').toLowerCase().includes(q) ||
        (u.assignedLocation || '').toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const openAddModal = () => {
    setEditingUser(null);
    setFormState({
      ...EMPTY_USER_FORM,
      aadhaarId: '[Aadhaar Redacted]',
    });
    setModalOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setFormState({
      fullName: user.fullName || '',
      mobile: user.mobile || '',
      email: user.email || '',
      role: user.role || 'Field Executive',
      panNumber: user.panNumber || '',
      aadhaarId: '[Aadhaar Redacted]',
      assignedLocation: user.assignedLocation || '',
      active: Boolean(user.active),
    });
    setModalOpen(true);
  };

  const handleSaveUser = (event) => {
    event.preventDefault();
    if (!formState.fullName.trim() || !formState.email.trim() || !formState.mobile.trim()) {
      return;
    }

    const safePayload = {
      ...formState,
      aadhaarId: '[Aadhaar Redacted]',
    };

    if (editingUser) {
      updateUser(editingUser.id, safePayload);
    } else {
      addUser(safePayload);
    }

    setModalOpen(false);
    setEditingUser(null);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Top Role Breakdown Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="card-surface p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total Accounts
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold text-slate-900">
            {roleStats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {roleStats.activeCount} Active • {roleStats.inactiveCount} Inactive
          </p>
        </div>

        <div className="card-surface border-t-4 border-t-naam-green p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Admins
          </p>
          <p className="mt-2 text-2xl font-extrabold text-naam-green">
            {roleStats.Admin}
          </p>
          <p className="mt-1 text-xs text-slate-500">State Operations &amp; Audit</p>
        </div>

        <div className="card-surface border-t-4 border-t-naam-amber p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Drivers
          </p>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            {roleStats.Driver}
          </p>
          <p className="mt-1 text-xs text-slate-500">Fleet Dispatch &amp; GPS App</p>
        </div>

        <div className="card-surface border-t-4 border-t-purple-600 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Field Executives
          </p>
          <p className="mt-2 text-2xl font-extrabold text-purple-700">
            {roleStats['Field Executive']}
          </p>
          <p className="mt-1 text-xs text-slate-500">NM Village Coordinators</p>
        </div>

        <div className="card-surface border-t-4 border-t-blue-600 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Beneficiaries
          </p>
          <p className="mt-2 text-2xl font-extrabold text-blue-700">
            {roleStats.Beneficiary}
          </p>
          <p className="mt-1 text-xs text-slate-500">Registered Rural Villagers</p>
        </div>
      </section>

      {/* User Directory Table */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              User Accounts Directory
            </h2>
            <p className="text-xs text-slate-500">
              Manage role assignments, optional PAN records, redacted KYC placeholders, and active access toggles
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, mobile, PAN..."
                className="input-field pl-9 py-2 text-xs sm:text-sm"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by role"
            >
              <option value="All">All Roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r === 'Field Executive' ? 'Field Executive (NM Coord.)' : r}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by active state"
            >
              <option value="All">All States</option>
              <option value="Active">Active Only</option>
              <option value="Inactive">Inactive Only</option>
            </select>

            <button
              type="button"
              onClick={openAddModal}
              className="btn-primary py-2 text-xs sm:text-sm"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add User</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">User &amp; Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Assigned Village / Hub</th>
                <th className="px-4 py-3">PAN &amp; KYC Reference</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-naam-border">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const isSelf = currentUser?.id === user.id;
                  return (
                    <tr
                      key={user.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        !user.active ? 'bg-slate-50/40 opacity-75' : ''
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-naam-green/10 text-xs font-bold text-naam-green">
                            {user.fullName
                              .split(' ')
                              .map((n) => n[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate font-bold text-slate-900">
                                {user.fullName}
                              </p>
                              {isSelf && (
                                <span className="rounded bg-naam-green/10 px-1.5 py-0.5 text-[10px] font-bold text-naam-green">
                                  You
                                </span>
                              )}
                            </div>
                            <p className="flex items-center gap-1 text-xs text-slate-500">
                              <Mail className="h-3 w-3 text-slate-400" />
                              <span className="truncate">{user.email}</span>
                            </p>
                            <p className="flex items-center gap-1 text-[11px] text-slate-500">
                              <Phone className="h-3 w-3 text-slate-400" />
                              <span>{user.mobile}</span>
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <StatusBadge status={user.role} />
                        {user.role === 'Field Executive' && (
                          <p className="mt-1 text-[10px] font-medium text-purple-700">
                            NM Village Coordinator
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{user.assignedLocation || 'Maharashtra Region'}</span>
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="space-y-1 text-xs">
                          <p className="font-mono text-[11px] font-semibold text-slate-700">
                            PAN:{' '}
                            <span className="text-slate-900">
                              {user.panNumber || 'Not Provided'}
                            </span>
                          </p>
                          <p className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
                            <IdCard className="h-3 w-3 text-slate-400" />
                            <span>{user.aadhaarId || '[Aadhaar Redacted]'}</span>
                          </p>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <StatusBadge
                            status={user.active ? 'Active' : 'Inactive'}
                          />
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => toggleUserActive(user.id)}
                            title={
                              isSelf
                                ? 'Cannot deactivate currently signed-in account'
                                : user.active
                                ? 'Deactivate user'
                                : 'Activate user'
                            }
                            className={`rounded-md p-1 transition-colors ${
                              isSelf
                                ? 'cursor-not-allowed text-slate-300'
                                : user.active
                                ? 'text-naam-green hover:bg-emerald-50'
                                : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                            aria-label={`Toggle active status for ${user.fullName}`}
                          >
                            {user.active ? (
                              <ToggleRight className="h-5 w-5" />
                            ) : (
                              <ToggleLeft className="h-5 w-5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(user)}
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
      </section>

      {/* RBAC Permissions Matrix */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-naam-border bg-slate-50/70 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-naam-green text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                Role-Based Access Control (RBAC) Permissions Matrix
              </h2>
              <p className="text-xs text-slate-500">
                Strict separation of duties across Admin, Driver, Field Executive (NM Village Coordinator), and Beneficiary workflows
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-naam-green-soft px-3 py-1 text-xs font-semibold text-naam-green">
            <ShieldCheck className="h-3.5 w-3.5" />
            5-Stage Audit Compliant
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-naam-border bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">System Module / Verification Gate</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Driver</th>
                <th className="px-4 py-3">Field Executive (NM Coord.)</th>
                <th className="px-5 py-3">Beneficiary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-naam-border">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.module} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {row.module}
                  </td>
                  {ROLES.map((roleKey) => (
                    <td key={roleKey} className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getPermissionChipClass(
                          row[roleKey]
                        )}`}
                      >
                        {row[roleKey]}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ADD / EDIT USER MODAL */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingUser ? `Edit User — ${editingUser.fullName}` : 'Create New User Account'}
        subtitle="Configure role access, village assignment, and optional PAN / redacted KYC reference"
        size="lg"
      >
        <form onSubmit={handleSaveUser} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={formState.fullName}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, fullName: e.target.value }))
                }
                placeholder="e.g., Meera Sanjay Joshi"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Role *
              </label>
              <select
                value={formState.role}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, role: e.target.value }))
                }
                className="input-field"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r === 'Field Executive'
                      ? 'Field Executive (NM Village Coordinator)'
                      : r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mobile Number *
              </label>
              <input
                type="text"
                required
                value={formState.mobile}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, mobile: e.target.value }))
                }
                placeholder="+91 98220 XXXXX"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={formState.email}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="name@naamfoundation.org"
                className="input-field"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Assigned Village / Operations Hub
              </label>
              <input
                type="text"
                value={formState.assignedLocation}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    assignedLocation: e.target.value,
                  }))
                }
                placeholder="e.g., Village – Rihe, Mulshi or Pune HQ"
                className="input-field"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                PAN Number (Optional)
              </label>
              <input
                type="text"
                maxLength={10}
                value={formState.panNumber}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    panNumber: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="ABCDE1234F"
                className="input-field font-mono uppercase"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>KYC Reference (Optional)</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-naam-green">
                  <ShieldAlert className="h-3 w-3" />
                  Auto-Redacted
                </span>
              </label>
              <input
                type="text"
                readOnly
                value="[Aadhaar Redacted]"
                className="input-field bg-slate-100 font-mono text-xs text-slate-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-naam-border bg-slate-50 p-3">
                <input
                  type="checkbox"
                  checked={formState.active}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, active: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-naam-green focus:ring-naam-green"
                />
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Account Active
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Active accounts can sign in and participate in verification handovers.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-naam-border pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              <CheckCircle2 className="h-4 w-4" />
              <span>{editingUser ? 'Update User' : 'Create User'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}