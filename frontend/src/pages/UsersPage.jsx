import React, { useEffect, useState } from 'react';
import {
  Activity,
  Edit2,
  KeyRound,
  Lock,
  Plus,
  Search,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import { ACTIONS, ACTION_LABELS, MODULES, hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { TableRowsSkeleton } from '../components/Skeletons';

const ALL_ZONES = ['ZONE-A', 'ZONE-B', 'ZONE-C', 'ZONE-D', 'ZONE-E'];

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const { zones } = useMine();
  const availableZones = zones.length > 0 ? zones.map((z) => z.zoneId) : ALL_ZONES;

  const canCreate = hasPerm(currentUser, 'users', 'create');
  const canEdit = hasPerm(currentUser, 'users', 'edit');
  const canDelete = hasPerm(currentUser, 'users', 'delete');

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [feedback, setFeedback] = useState('');

  const [showUserModal, setShowUserModal] = useState(false);
  const [modalTab, setModalTab] = useState('profile');
  const [editingUser, setEditingUser] = useState(null);
  const [resetPwdTarget, setResetPwdTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [activityTarget, setActivityTarget] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'Mine Supervisor',
    department: 'Underground Operations',
    badgeId: '',
    phone: '',
    status: 'ACTIVE',
    assignedZones: ['ZONE-A'],
    linkedWorkerId: '',
    customPermissions: null,
  });

  const loadData = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (roleFilter !== 'ALL') params.set('role', roleFilter);
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (search.trim()) params.set('search', search.trim());

    Promise.allSettled([
      api
        .get(`/auth/users?${params.toString()}`)
        .then(({ data }) => setUsers(data.users || []))
        .catch((err) => setFeedback(err.response?.data?.error || 'Could not load user directory.')),
      api
        .get('/roles')
        .then(({ data }) => setRoles(data.roles || []))
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, [roleFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingUser(null);
    setModalTab('profile');
    setForm({
      name: '',
      email: '',
      password: '',
      role: roles[1]?.name || 'Mine Manager',
      department: 'Mine Operations',
      badgeId: '',
      phone: '',
      status: 'ACTIVE',
      assignedZones: ['ALL'],
      linkedWorkerId: '',
      customPermissions: null,
    });
    setShowUserModal(true);
  };

  const openEditModal = (u) => {
    setEditingUser(u);
    setModalTab('profile');
    setForm({
      name: u.name,
      email: u.email,
      password: '',
      role: u.role,
      department: u.department || '',
      badgeId: u.badgeId || '',
      phone: u.phone || '',
      status: u.status || (u.isActive ? 'ACTIVE' : 'INACTIVE'),
      assignedZones: u.assignedZones || ['ALL'],
      linkedWorkerId: u.linkedWorkerId || '',
      customPermissions: u.customPermissions ? JSON.parse(JSON.stringify(u.customPermissions)) : null,
    });
    setShowUserModal(true);
  };

  const toggleZoneAssignment = (zId) => {
    if (zId === 'ALL') {
      setForm((prev) => ({ ...prev, assignedZones: ['ALL'] }));
      return;
    }
    setForm((prev) => {
      const cleaned = prev.assignedZones.filter((z) => z !== 'ALL');
      const exists = cleaned.includes(zId);
      const next = exists ? cleaned.filter((z) => z !== zId) : [...cleaned, zId];
      return { ...prev, assignedZones: next.length > 0 ? next : ['ZONE-A'] };
    });
  };

  const selectedRoleDefaultPerms = roles.find((r) => r.name === form.role)?.permissions || {};

  const handleToggleCustomPerm = (modKey, act) => {
    setForm((prev) => {
      const base = prev.customPermissions ? { ...prev.customPermissions } : {};
      const currentRow = { ...(base[modKey] || {}) };
      const roleVal = Boolean(selectedRoleDefaultPerms?.[modKey]?.[act]);
      const currentVal = typeof currentRow[act] === 'boolean' ? currentRow[act] : roleVal;
      currentRow[act] = !currentVal;
      return {
        ...prev,
        customPermissions: { ...base, [modKey]: currentRow },
      };
    });
  };

  const handleSubmitUser = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      if (editingUser) {
        const payload = { ...form };
        if (!payload.password) delete payload.password;
        const { data } = await api.put(`/auth/users/${editingUser.id}`, payload);
        setFeedback(`Updated account ${data.user.email} (${data.user.role}).`);
      } else {
        const { data } = await api.post('/auth/users', form);
        setFeedback(`Created user ${data.user.name} (${data.user.role}) with default role permissions.`);
      }
      setShowUserModal(false);
      loadData();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to save user.');
    }
  };

  const handleStatusChange = async (u, nextStatus) => {
    try {
      await api.patch(`/auth/users/${u.id}/status`, { status: nextStatus });
      setFeedback(`Changed ${u.email} status to ${nextStatus}.`);
      loadData();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Could not update status.');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetPwdTarget) return;
    try {
      await api.post(`/auth/users/${resetPwdTarget.id}/reset-password`, { newPassword });
      setFeedback(`Password securely reset for ${resetPwdTarget.email}.`);
      setResetPwdTarget(null);
      setNewPassword('');
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Password reset failed.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/auth/users/${deleteTarget.id}`);
      setFeedback(`Deleted user ${deleteTarget.email}.`);
      loadData();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to delete user.');
    } finally {
      setDeleteTarget(null);
    }
  };

  const activeCount = users.filter((u) => u.isActive).length;
  const inactiveCount = users.length - activeCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management & Access Governance"
        subtitle="Create users, assign roles & mine zones, customize per-user permissions, reset passwords, and inspect activity"
        actions={
          canCreate && (
            <button onClick={openCreateModal} className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Add New User
            </button>
          )
        }
      />

      {feedback && (
        <div className="p-3 rounded-lg bg-[#FAFAFA] border border-[#D4D4D8] text-xs text-[#09090B] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard title="Filtered Users" value={users.length} subtitle="Registered platform accounts" icon={KeyRound} />
        <MetricCard title="Active Accounts" value={activeCount} subtitle="Permitted to authenticate" icon={UserCheck} tone="success" />
        <MetricCard title="Inactive / Suspended" value={inactiveCount} subtitle="Access blocked" icon={UserX} tone={inactiveCount > 0 ? 'warning' : 'neutral'} />
      </div>

      {/* Search & Filters */}
      <div className="mono-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
            placeholder="Search by name, email, badge, or department..."
            className="mono-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Roles</option>
          {roles.map((r) => (
            <option key={r.name} value={r.name}>
              {r.name}
            </option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="INACTIVE">Inactive</option>
        </select>
        <button onClick={loadData} className="mono-btn-secondary px-3.5 py-2 text-xs">
          Apply Filter
        </button>
      </div>

      {/* User Directory Table */}
      <div className="mono-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[11px] uppercase tracking-wider text-[#71717A]">
                <th className="py-3 px-4 font-semibold">User</th>
                <th className="py-3 px-4 font-semibold">Assigned Role</th>
                <th className="py-3 px-4 font-semibold">Mine Zones</th>
                <th className="py-3 px-4 font-semibold">Last Login</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7] text-xs">
              {loading && users.length === 0 ? (
                <TableRowsSkeleton rows={6} cols={6} />
              ) : (
                users.map((u) => {
                const isSelf = u.id === currentUser?.id || u.email === currentUser?.email;
                const hasCustom = Boolean(u.customPermissions && Object.keys(u.customPermissions).length > 0);
                return (
                  <tr key={u.id} className="hover:bg-[#FAFAFA]">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-lg bg-[#18181B] text-white flex items-center justify-center text-[11px] font-mono font-semibold shrink-0">
                          {(u.name || 'U').slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#09090B] truncate">{u.name}</div>
                          <div className="text-[11px] font-mono text-[#71717A] truncate">{u.email} • {u.badgeId || 'NO-BADGE'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#18181B] text-white font-mono text-[11px] font-medium">
                        <Shield className="h-3 w-3" /> {u.role}
                      </span>
                      {hasCustom && (
                        <div className="text-[10px] font-mono text-[#52525B] mt-1">
                          + Custom Permission Overrides
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#09090B]">
                      {(u.assignedZones || ['ALL']).join(', ')}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#71717A]">
                      {u.lastLogin ? new Date(u.lastLogin).toLocaleString() : 'Never'}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge
                        status={u.isActive ? 'ONLINE' : 'CRITICAL'}
                        label={u.status || (u.isActive ? 'ACTIVE' : 'INACTIVE')}
                        size="xs"
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setActivityTarget(u)}
                          className="p-1.5 rounded-md bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B]"
                          title="View user permissions & activity"
                        >
                          <Activity className="h-3.5 w-3.5" />
                        </button>
                        {canEdit && (
                          <>
                            <button
                              onClick={() => openEditModal(u)}
                              className="p-1.5 rounded-md bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B]"
                              title="Edit user, zones & permissions"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                setResetPwdTarget(u);
                                setNewPassword('');
                              }}
                              className="p-1.5 rounded-md bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B]"
                              title="Reset password"
                            >
                              <Lock className="h-3.5 w-3.5" />
                            </button>
                            {!isSelf && (
                              <button
                                onClick={() => handleStatusChange(u, u.isActive ? 'SUSPENDED' : 'ACTIVE')}
                                className="mono-btn-secondary px-2 py-1 text-[11px]"
                              >
                                {u.isActive ? 'Suspend' : 'Activate'}
                              </button>
                            )}
                          </>
                        )}
                        {canDelete && !isSelf && u.role !== 'Super Admin' && (
                          <button
                            onClick={() => setDeleteTarget(u)}
                            className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E4E4E7] text-[#DC2626]"
                            title="Delete user"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit User + Zone Assignment + Per-User Custom Permissions Modal */}
      {showUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto">
          <form onSubmit={handleSubmitUser} className="mono-card w-full max-w-3xl p-6 space-y-5 shadow-2xl my-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <h3 className="text-base font-semibold text-[#09090B]">
                {editingUser ? `Edit User — ${editingUser.name}` : 'Create New User Account'}
              </h3>
              <button type="button" onClick={() => setShowUserModal(false)} className="text-[#71717A] hover:text-[#09090B]" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            {form.role !== 'Super Admin' && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7] w-fit">
                <button
                  type="button"
                  onClick={() => setModalTab('profile')}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    modalTab === 'profile' ? 'bg-[#18181B] text-white shadow-sm' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  Account &amp; Zones
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('permissions')}
                  className={`px-3.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    modalTab === 'permissions' ? 'bg-[#18181B] text-white shadow-sm' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  <span>Custom Overrides</span>
                  {form.customPermissions && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                  )}
                </button>
              </div>
            )}

            {(modalTab === 'profile' || form.role === 'Super Admin') && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Full Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Email Address</label>
                <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">
                  {editingUser ? 'New Password (optional)' : 'Initial Password'}
                </label>
                <input
                  required={!editingUser}
                  type="password"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder={editingUser ? 'Leave blank to keep' : 'Min 6 characters'}
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Assigned Role</label>
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="mono-input w-full px-3 py-2 text-xs">
                  {roles.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Account Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mono-input w-full px-3 py-2 text-xs">
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Department</label>
                <input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Badge ID</label>
                <input value={form.badgeId} onChange={(e) => setForm({ ...form, badgeId: e.target.value })} placeholder="SUP-205" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Linked Worker ID (for Worker Role)</label>
                <input value={form.linkedWorkerId} onChange={(e) => setForm({ ...form, linkedWorkerId: e.target.value })} placeholder="WRK-101" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mono-input w-full px-3 py-2 text-xs" />
              </div>
            </div>

            {/* Assigned Mine Zones */}
            <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-2">
              <div className="text-xs font-semibold text-[#09090B]">Assigned Mine Zones</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => toggleZoneAssignment('ALL')}
                  className={`px-3 py-1 rounded-md text-xs font-mono border ${
                    form.assignedZones.includes('ALL') ? 'bg-[#18181B] text-white border-[#18181B]' : 'bg-white text-[#52525B] border-[#D4D4D8]'
                  }`}
                >
                  ALL ZONES
                </button>
                {availableZones.map((zId) => (
                  <button
                    key={zId}
                    type="button"
                    onClick={() => toggleZoneAssignment(zId)}
                  className={`px-3 py-1 rounded-md text-xs font-mono border ${
                      form.assignedZones.includes(zId) ? 'bg-[#18181B] text-white border-[#18181B]' : 'bg-white text-[#52525B] border-[#D4D4D8]'
                    }`}
                  >
                    {zId}
                  </button>
                ))}
              </div>
            </div>
              </>
            )}

            {/* Per-User Custom Permission Overrides */}
            {form.role !== 'Super Admin' && modalTab === 'permissions' && (
              <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-[#09090B] flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5" /> Per-User Permission Overrides (Optional)
                  </div>
                  {form.customPermissions && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, customPermissions: null }))}
                      className="text-[11px] font-medium text-[#DC2626] hover:underline"
                    >
                      Clear Overrides (Use Role Default)
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto max-h-72 border border-[#E4E4E7] rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="sticky top-0 bg-[#FAFAFA] border-b border-[#E4E4E7]">
                      <tr>
                        <th className="py-2 px-3 font-semibold">Module</th>
                        {ACTIONS.map((a) => (
                          <th key={a} className="py-2 px-2 text-center font-semibold">{ACTION_LABELS[a]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E4E7]">
                      {MODULES.map((m) => (
                        <tr key={m.key}>
                          <td className="py-1.5 px-3 font-medium text-[#09090B]">{m.label}</td>
                          {ACTIONS.map((a) => {
                            const hasOverride = typeof form.customPermissions?.[m.key]?.[a] === 'boolean';
                            const checked = hasOverride
                              ? form.customPermissions[m.key][a]
                              : Boolean(selectedRoleDefaultPerms?.[m.key]?.[a]);
                            return (
                              <td key={a} className="py-1.5 px-2 text-center">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleCustomPerm(m.key, a)}
                                  className="accent-[#18181B] h-3.5 w-3.5 cursor-pointer"
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowUserModal(false)} className="mono-btn-secondary px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="mono-btn-primary px-5 py-2 text-xs">
                {editingUser ? 'Save User Changes' : 'Create Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetPwdTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <form onSubmit={handleResetPassword} className="mono-card max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-sm font-semibold text-[#09090B]">Reset Password — {resetPwdTarget.email}</h3>
            <input
              required
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password (min 6 chars)"
              className="mono-input w-full px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetPwdTarget(null)} className="mono-btn-secondary px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">Reset Password</button>
            </div>
          </form>
        </div>
      )}

      {/* User Permissions & Recent Activity Modal */}
      {activityTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="mono-card max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#09090B]">{activityTarget.name} — Permissions &amp; Activity</h3>
                <div className="text-xs text-[#71717A]">{activityTarget.role} • Zones: {(activityTarget.assignedZones || []).join(', ')}</div>
              </div>
              <button onClick={() => setActivityTarget(null)} className="text-[#71717A] hover:text-[#09090B]" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#09090B]">Effective Module Permissions</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {MODULES.map((m) => {
                  const granted = ACTIONS.filter((a) => activityTarget.effectivePermissions?.[m.key]?.[a]);
                  if (granted.length === 0) return null;
                  return (
                    <div key={m.key} className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-[11px]">
                      <div className="font-semibold text-[#09090B]">{m.label}</div>
                      <div className="font-mono text-[#52525B] mt-0.5">{granted.join(', ')}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#09090B]">Recent User Activity</div>
              {(!activityTarget.recentActivity || activityTarget.recentActivity.length === 0) ? (
                <div className="text-xs text-[#71717A] p-3 rounded bg-[#FAFAFA] border border-[#E4E4E7]">No recent audit events recorded.</div>
              ) : (
                activityTarget.recentActivity.map((act) => (
                  <div key={act.auditId} className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between text-[11px]">
                    <span className="font-mono text-[#09090B]">{act.action} ({act.module})</span>
                    <span className="font-mono text-[#71717A]">{new Date(act.createdAt).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete User Account"
        message={`Permanently remove ${deleteTarget?.name} (${deleteTarget?.email})? They will lose all access immediately.`}
        confirmLabel="Delete User"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
