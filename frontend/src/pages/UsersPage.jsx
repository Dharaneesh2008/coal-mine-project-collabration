import React, { useEffect, useState } from 'react';
import { KeyRound, Plus, Shield, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { ROLES } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';

const ROLE_PRIVILEGE_SUMMARY = {
  [ROLES.SUPER_ADMIN]: 'Platform Users (Create/Remove), 3D Digital Twin, Analytics & System Mode Config',
  [ROLES.MINE_ADMIN]: 'Workers HR (Create/Remove), Equipment Fleet, ESP32 Hardware Nodes & Maintenance',
  [ROLES.SAFETY_OFFICER]: 'Gas Sensors, Hazard Resolution, Emergency Sirens, Safety Audits & Compliance Exports',
  [ROLES.MINE_SUPERVISOR]: 'Underground Shift Crew Roll-Call, RFID Gate Check-In/Out, Zone Fans & Handovers',
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: ROLES.MINE_SUPERVISOR,
    department: 'Underground Operations',
    badgeId: '',
  });

  const loadUsers = () => {
    api
      .get('/auth/users')
      .then(({ data }) => setUsers(data.users || []))
      .catch((err) => setFeedback(err.response?.data?.error || 'Could not load users.'));
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      const { data } = await api.post('/auth/users', form);
      setFeedback(`Created ${data.user.role} account for ${data.user.name} (${data.user.email}).`);
      setForm({
        name: '',
        email: '',
        password: '',
        role: ROLES.MINE_SUPERVISOR,
        department: 'Underground Operations',
        badgeId: '',
      });
      setShowCreate(false);
      loadUsers();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to create operator account.');
    }
  };

  const handleToggleStatus = async (u) => {
    try {
      await api.patch(`/auth/users/${u.id}/status`, { isActive: !u.isActive });
      setFeedback(`${!u.isActive ? 'Activated' : 'Suspended'} ${u.name} (${u.role}).`);
      loadUsers();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Status update failed.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/auth/users/${deleteTarget.id}`);
      setFeedback(`Removed user account ${deleteTarget.email}.`);
      loadUsers();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Could not delete account.');
    } finally {
      setDeleteTarget(null);
    }
  };

  const activeCount = users.filter((u) => u.isActive).length;
  const suspendedCount = users.length - activeCount;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Users & Role Privileges"
        subtitle="Create, suspend, or remove operator accounts with strict module isolation per role"
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE] text-xs font-semibold">
            SUPER ADMIN EXCLUSIVE
          </span>
        }
        actions={
          <button
            onClick={() => setShowCreate(true)}
            className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" /> Create User Account
          </button>
        }
      />

      {feedback && (
        <div className="p-3.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1D4ED8] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="hover:text-[#0F172A] ml-4">✕</button>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard title="Total Accounts" value={users.length} subtitle="Registered role operators" icon={KeyRound} tone="info" />
        <MetricCard title="Active Operators" value={activeCount} subtitle="Authorized to sign in" icon={UserCheck} tone="success" />
        <MetricCard title="Suspended" value={suspendedCount} subtitle="Access revoked" icon={UserX} tone={suspendedCount > 0 ? 'warning' : 'neutral'} />
      </div>

      {/* Role Privilege Matrix */}
      <div className="mono-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#2563EB]" /> Enforced Module Privilege Boundaries
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {Object.entries(ROLE_PRIVILEGE_SUMMARY).map(([roleName, scope]) => (
            <div key={roleName} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-[#2563EB]" /> {roleName}
              </div>
              <div className="text-[11px] text-[#475569] mt-1">{scope}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Accounts Table */}
      <div className="mono-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                <th className="py-3 px-4 font-semibold">Operator</th>
                <th className="py-3 px-4 font-semibold">Assigned Role &amp; Scope</th>
                <th className="py-3 px-4 font-semibold">Badge / Dept</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs">
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id || u.email === currentUser?.email;
                return (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]/80">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0F172A]">{u.name}</div>
                      <div className="text-[11px] font-mono text-[#64748B]">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-block px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] font-mono text-[11px] font-semibold">
                        {u.role}
                      </span>
                      <div className="text-[11px] text-[#64748B] mt-1 max-w-sm truncate">
                        {ROLE_PRIVILEGE_SUMMARY[u.role]}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono text-[#0F172A]">{u.badgeId || '—'}</div>
                      <div className="text-[11px] text-[#64748B]">{u.department}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={u.isActive ? 'ONLINE' : 'OFFLINE'} label={u.isActive ? 'ACTIVE' : 'DISABLED'} size="xs" />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {isSelf ? (
                        <span className="text-[11px] font-mono text-[#64748B]">Current Session</span>
                      ) : (
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleToggleStatus(u)}
                            className="mono-btn-secondary px-2.5 py-1 text-[11px]"
                          >
                            {u.isActive ? 'Suspend' : 'Activate'}
                          </button>
                          <button
                            onClick={() => setDeleteTarget(u)}
                            className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
                            title="Remove user account"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <form onSubmit={handleCreate} className="mono-card w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#0F172A]">Create Operator Account</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#64748B] hover:text-[#0F172A]">✕</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Aarav Mehta"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="operator@minetwin.local"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Temporary Password</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min 6 characters"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Module Role Privilege</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="mono-input w-full px-3 py-2 text-xs"
                >
                  <option value={ROLES.MINE_ADMIN}>Mine Administrator</option>
                  <option value={ROLES.SAFETY_OFFICER}>Safety Officer</option>
                  <option value={ROLES.MINE_SUPERVISOR}>Mine Supervisor</option>
                  <option value={ROLES.SUPER_ADMIN}>Super Admin</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Department</label>
                <input
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Badge ID (optional)</label>
                <input
                  value={form.badgeId}
                  onChange={(e) => setForm({ ...form, badgeId: e.target.value })}
                  placeholder="SUP-204"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] text-[#475569]">
              <strong>Privilege Scope:</strong> {ROLE_PRIVILEGE_SUMMARY[form.role]}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="mono-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">
                Create Account
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove User Account"
        message={`Permanently delete user ${deleteTarget?.name} (${deleteTarget?.email})? They will immediately lose system access.`}
        confirmText="Remove User"
        danger
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
