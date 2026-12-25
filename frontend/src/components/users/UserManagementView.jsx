import React, { useState, useMemo } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  Phone,
  Mail,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Pager, SearchBox, useList } from '../common/ListTools';
import Select from '../common/Select';
import { RBAC_MATRIX } from '../../data/roles';
import { ddmmyyyyToIsoDate } from '../../utils/geoAndFormat';
import { Modal } from '../common/Modal';
import RowActions from '../common/RowActions';
import ResetRequests from './ResetRequests';
import { StatusBadge } from '../common/StatusBadge';

const ADMIN_ROLES = ['Super Admin', 'Sub Admin'];
const ROLES = [...ADMIN_ROLES, 'Driver', 'NM Coordinator', 'Vendor'];
const LOGIN_ROLES = ROLES.filter((role) => role !== 'Vendor');

const EMPTY_USER_FORM = {
  fullName: '',
  mobile: '',
  email: '',
  role: 'NM Coordinator',
  password: '',
  dlNumber: '',
  dlExpiry: '',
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
  const { users, currentUser, addUser, updateUser } = useApp();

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
      Admin: users.filter((u) => ADMIN_ROLES.includes(u.role)).length,
      Driver: users.filter((u) => u.role === 'Driver').length,
      'NM Coordinator': users.filter((u) => u.role === 'NM Coordinator').length,
      Vendor: users.filter((u) => u.role === 'Vendor').length,
    };
  }, [users]);

  const filteredUsers = useMemo(() => users.filter((u) => {
    if (roleFilter !== 'All' && u.role !== roleFilter) return false;
    if (statusFilter === 'Active' && !u.active) return false;
    return !(statusFilter === 'Inactive' && u.active);
  }), [users, roleFilter, statusFilter]);
  const list = useList(filteredUsers, (u) => `${u.fullName} ${u.email} ${u.mobile} ${u.role} ${u.dlNumber || ''} ${u.active ? 'Active' : 'Inactive'}`,
    { filterKey: `${roleFilter} ${statusFilter}` });

  const openAddModal = () => {
    setEditingUser(null);
    setFormState({
      ...EMPTY_USER_FORM,
    });
    setModalOpen(true);
  };

  const openEditModal = (user) => {
    setEditingUser(user);
    setFormState({
      fullName: user.fullName || '',
      mobile: user.mobile || '',
      email: user.email || '',
      role: user.role || 'NM Coordinator',
      password: '',
      dlNumber: user.dlNumber,
      dlExpiry: ddmmyyyyToIsoDate(user.dlExpiry),
    });
    setModalOpen(true);
  };

  const handleSaveUser = async (event) => {
    event.preventDefault();
    const saved = await (editingUser ? updateUser(editingUser.id, formState) : addUser(formState));
    if (!saved) return;
    if (!editingUser) list.setPage(1); // the new user is the first one
    setModalOpen(false);
    setEditingUser(null);
  };

  // A Sub Admin cannot manage admin accounts
  const canManage = (role) => currentUser.isSuperAdmin || !ADMIN_ROLES.includes(role);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ResetRequests />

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
            NM Coordinators
          </p>
          <p className="mt-2 text-2xl font-extrabold text-purple-700">
            {roleStats['NM Coordinator']}
          </p>
          <p className="mt-1 text-xs text-slate-500">NM Village Coordinators</p>
        </div>

        <div className="card-surface border-t-4 border-t-blue-600 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Vendors
          </p>
          <p className="mt-2 text-2xl font-extrabold text-blue-700">
            {roleStats.Vendor}
          </p>
          <p className="mt-1 text-xs text-slate-500">Vehicle owners (no login)</p>
        </div>
      </section>

      {/* User Directory Table */}
      <section data-list className="card-surface scroll-mt-20 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-naam-border bg-slate-50/70 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 sm:text-base">
              User Accounts Directory ({list.found.length})
            </h2>
            <p className="text-xs text-slate-500">
              {currentUser.isSuperAdmin ? 'Add people, set their role and password, and activate, deactivate or delete accounts' : 'Add people and set their role and password. Only the Superadmin can activate, deactivate or delete accounts.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <SearchBox list={list} placeholder="Search name, email, mobile, role..." label="Search users" />

            <Select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by role"
            >
              <option value="All">All Roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </Select>

            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field w-auto py-2 text-xs sm:text-sm"
              aria-label="Filter by active state"
            >
              <option value="All">All States</option>
              <option value="Active">Active Only</option>
              <option value="Inactive">Inactive Only</option>
            </Select>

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
          <table className="stack-table w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-naam-border bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">User &amp; Contact</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Driving Licence</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-naam-border">
              {list.found.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                list.shown.map((user) => {
                  const isSelf = currentUser?.id === user.id;
                  return (
                    <tr
                      key={user.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        !user.active ? 'bg-slate-50/40 opacity-75' : ''
                      }`}
                    >
                      <td data-label="User" className="px-5 py-3.5">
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

                      <td data-label="Role" className="px-4 py-3.5">
                        <StatusBadge status={user.role} />
                      </td>

                      <td data-label="Licence" className="px-4 py-3.5 font-mono text-xs text-slate-700">{user.dlNumber || '—'}</td>

                      <td data-label="Account" className="px-4 py-3.5">
                        <StatusBadge status={user.active ? 'Active' : 'Inactive'} />
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <RowActions path="users" row={user} itemName="User" name={`${user.fullName} (${user.role})`} onEdit={() => openEditModal(user)}
                          editLocked={canManage(user.role) ? '' : 'Only the Superadmin can edit admins'}
                          locked={isSelf ? 'You cannot deactivate or delete your own account' : ''}
                          offNote="This user is logged out and cannot log in any more."
                          details={[
                            ['Full Name', user.fullName], ['Role', user.role], ['Email', user.email], ['Mobile', user.mobile],
                            ...(user.role === 'Driver' ? [['Driving Licence', user.dlNumber], ['Licence Valid Till', user.dlExpiry]] : []),
                            ['Account Status', <StatusBadge key="status" status={user.active ? 'Active' : 'Inactive'} />],
                          ]} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pager list={list} />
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
                What each role can do
                </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-naam-green-soft px-3 py-1 text-xs font-semibold text-naam-green">
            <ShieldCheck className="h-3.5 w-3.5" />
            5-Stage Audit Compliant
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="stack-table w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-naam-border bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">System Module / Verification Gate</th>
                {LOGIN_ROLES.map((r) => <th key={r} className="px-4 py-3">{r}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-naam-border">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.module} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {row.module}
                  </td>
                  {LOGIN_ROLES.map((roleKey) => (
                    <td key={roleKey} data-label={roleKey} className="px-4 py-3">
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
        subtitle="Vendors do not need a password because they cannot log in"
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
              <Select
                value={formState.role}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, role: e.target.value }))
                }
                className="input-field"
              >
                {ROLES.filter(canManage).map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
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
                Email Address
              </label>
              <input
                type="email"
                value={formState.email}
                onChange={(e) =>
                  setFormState((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="name@naamfoundation.org"
                className="input-field"
              />
            </div>

            {formState.role !== 'Vendor' && (
              <div>
                <label htmlFor="user-password" className="mb-1 block text-xs font-semibold text-slate-700">
                  Password {editingUser ? '(leave empty to keep)' : '*'}
                </label>
                <input
                  id="user-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required={!editingUser}
                  value={formState.password}
                  onChange={(e) => setFormState((p) => ({ ...p, password: e.target.value }))}
                  placeholder="Minimum 8 characters"
                  className="input-field"
                />
              </div>
            )}

            {formState.role === 'Driver' && (
              <>
                <div>
                  <label htmlFor="user-dl" className="mb-1 block text-xs font-semibold text-slate-700">Driving Licence Number *</label>
                  <input
                    id="user-dl"
                    type="text"
                    required
                    value={formState.dlNumber}
                    onChange={(e) => setFormState((p) => ({ ...p, dlNumber: e.target.value }))}
                    className="input-field"
                  />
                </div>
                <div>
                  <label htmlFor="user-dl-expiry" className="mb-1 block text-xs font-semibold text-slate-700">Licence Valid Till</label>
                  <input
                    id="user-dl-expiry"
                    type="date"
                    value={formState.dlExpiry}
                    onChange={(e) => setFormState((p) => ({ ...p, dlExpiry: e.target.value }))}
                    className="input-field"
                  />
                </div>
              </>
            )}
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