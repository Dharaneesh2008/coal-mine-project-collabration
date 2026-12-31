import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Copy, Plus, RotateCcw, Save, Search, Shield, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { ACTIONS, ACTION_LABELS, MODULES } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { RolesMatrixSkeleton } from '../components/Skeletons';
import { hoverLift, tapScale } from '../utils/motion';

export default function RolesPage() {
  const { refreshUser } = useAuth();
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [draftRole, setDraftRole] = useState(null);
  const [moduleSearch, setModuleSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newRole, setNewRole] = useState({ name: '', description: '', defaultZoneScope: 'ALL' });
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [feedback, setFeedback] = useState('');

  const loadRoles = () => {
    setLoading(true);
    api
      .get('/roles')
      .then(({ data }) => {
        const list = data.roles || [];
        setRoles(list);
        if (!selectedRoleId && list.length > 0) {
          setSelectedRoleId(list[0]._id);
          setDraftRole(JSON.parse(JSON.stringify(list[0])));
        } else if (selectedRoleId) {
          const found = list.find((r) => r._id === selectedRoleId);
          if (found) setDraftRole(JSON.parse(JSON.stringify(found)));
        }
      })
      .catch((err) => setFeedback(err.response?.data?.error || 'Could not load roles.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRoles();
  }, []);

  const selectRole = (r) => {
    setSelectedRoleId(r._id);
    setDraftRole(JSON.parse(JSON.stringify(r)));
  };

  const IMMUTABLE_AUDIT_ACTIONS = new Set(['create', 'edit', 'delete']);

  const toggleMatrixCell = (moduleKey, action) => {
    if (!draftRole || draftRole.isSuperAdmin) return;
    if (moduleKey === 'auditLogs' && IMMUTABLE_AUDIT_ACTIONS.has(action)) return;
    setDraftRole((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [moduleKey]: {
          ...(prev.permissions?.[moduleKey] || {}),
          [action]: !prev.permissions?.[moduleKey]?.[action],
        },
      },
    }));
  };

  const toggleAllInModule = (moduleKey, enable) => {
    if (!draftRole || draftRole.isSuperAdmin) return;
    const row = {};
    for (const act of ACTIONS) {
      row[act] = moduleKey === 'auditLogs' && IMMUTABLE_AUDIT_ACTIONS.has(act) ? false : enable;
    }
    setDraftRole((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [moduleKey]: row,
      },
    }));
  };

  const executeSaveRole = async () => {
    setConfirmSaveOpen(false);
    if (!draftRole) return;
    try {
      const { data } = await api.put(`/roles/${draftRole._id}`, {
        name: draftRole.name,
        description: draftRole.description,
        badgeText: draftRole.badgeText,
        defaultZoneScope: draftRole.defaultZoneScope,
        isActive: draftRole.isActive,
        permissions: draftRole.permissions,
      });
      setFeedback(`Saved permission matrix for "${data.role.name}". Active users updated live.`);
      loadRoles();
      refreshUser();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to save role permissions.');
    }
  };

  const handleCreateCustomRole = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/roles', newRole);
      setFeedback(`Created custom role "${data.role.name}".`);
      setShowCreate(false);
      setNewRole({ name: '', description: '', defaultZoneScope: 'ALL' });
      setSelectedRoleId(data.role._id);
      loadRoles();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to create custom role.');
    }
  };

  const handleDuplicate = async () => {
    if (!draftRole) return;
    const customName = `${draftRole.name} Copy`;
    try {
      const { data } = await api.post(`/roles/${draftRole._id}/duplicate`, { name: customName });
      setFeedback(`Cloned role into "${data.role.name}".`);
      setSelectedRoleId(data.role._id);
      loadRoles();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Role duplication failed.');
    }
  };

  const handleResetDefault = async () => {
    setConfirmResetOpen(false);
    if (!draftRole) return;
    try {
      const { data } = await api.post(`/roles/${draftRole._id}/reset-default`);
      setFeedback(data.message || `Reset "${draftRole.name}" to default permissions.`);
      loadRoles();
      refreshUser();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Reset failed.');
    }
  };

  const confirmDeleteRole = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/roles/${deleteTarget._id}`);
      setFeedback(`Deleted custom role "${deleteTarget.name}".`);
      setSelectedRoleId(roles[0]?._id || null);
      loadRoles();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Could not delete role.');
    } finally {
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles & Module Permission Matrix"
        subtitle="Create custom roles, clone existing templates, configure View/Create/Edit/Delete/Export/Approve/Manage access, or reset defaults"
        actions={
          <button onClick={() => setShowCreate(true)} className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
            <Plus className="h-4 w-4" /> Create Custom Role
          </button>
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

      {loading && roles.length === 0 ? (
        <RolesMatrixSkeleton />
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Role Selector Cards */}
        <div className="xl:col-span-4 space-y-2.5">
          {roles.map((r) => {
            const active = draftRole?._id === r._id;
            return (
              <motion.div
                key={r._id}
                whileHover={hoverLift}
                whileTap={tapScale}
                onClick={() => selectRole(r)}
                className={`mono-card p-4 cursor-pointer transition-all space-y-2 ${
                  active ? 'border-[#18181B] ring-1 ring-[#18181B] bg-white' : 'hover:border-[#A1A1AA]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-[#09090B] shrink-0" />
                      <span className="text-xs font-semibold text-[#09090B] truncate">{r.name}</span>
                    </div>
                    <p className="text-[11px] text-[#71717A] mt-1 line-clamp-2">{r.description}</p>
                  </div>
                  <StatusBadge status={r.isActive ? 'ONLINE' : 'CRITICAL'} label={r.isActive ? 'ACTIVE' : 'OFF'} size="xs" />
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E4E4E7] text-[11px] text-[#52525B]">
                  <span className="font-mono flex items-center gap-1">
                    <Users className="h-3 w-3" /> {r.userCount ?? 0} User(s)
                  </span>
                  <span className="font-mono">
                    {r.isSuperAdmin ? 'LOCKED ROOT' : r.isSystem ? 'SYSTEM ROLE' : 'CUSTOM ROLE'} • {r.defaultZoneScope}
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Right: Role Config + 14x7 Interactive Permission Matrix */}
        {draftRole && (
          <div className="xl:col-span-8 mono-card p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E4E7] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#09090B]" />
                  <h2 className="text-base font-semibold text-[#09090B]">{draftRole.name}</h2>
                  {draftRole.isSuperAdmin && (
                    <span className="px-2 py-0.5 rounded bg-[#18181B] text-white text-[10px] font-mono">
                      PROTECTED SYSTEM ROOT
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#71717A] mt-1">{draftRole.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button onClick={handleDuplicate} className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5">
                  <Copy className="h-3.5 w-3.5" /> Duplicate Role
                </button>
                {draftRole.isSystem && !draftRole.isSuperAdmin && (
                  <button onClick={() => setConfirmResetOpen(true)} className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5">
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Default
                  </button>
                )}
                {!draftRole.isSystem && !draftRole.isSuperAdmin && (
                  <button
                    onClick={() => setDeleteTarget(draftRole)}
                    className="px-3 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-medium flex items-center gap-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Role
                  </button>
                )}
                {!draftRole.isSuperAdmin && (
                  <button onClick={() => setConfirmSaveOpen(true)} className="mono-btn-primary px-4 py-1.5 text-xs flex items-center gap-1.5">
                    <Save className="h-3.5 w-3.5" /> Save Matrix
                  </button>
                )}
              </div>
            </div>

            {!draftRole.isSuperAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7]">
                <div>
                  <label className="block text-[11px] text-[#71717A] mb-1">Zone Scope</label>
                  <select
                    value={draftRole.defaultZoneScope}
                    onChange={(e) => setDraftRole({ ...draftRole, defaultZoneScope: e.target.value })}
                    className="mono-input w-full px-3 py-1.5 text-xs font-mono"
                  >
                    <option value="ALL">ALL ZONES</option>
                    <option value="ASSIGNED">ASSIGNED ZONES ONLY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#71717A] mb-1">Role Status</label>
                  <select
                    value={draftRole.isActive ? 'true' : 'false'}
                    onChange={(e) => setDraftRole({ ...draftRole, isActive: e.target.value === 'true' })}
                    className="mono-input w-full px-3 py-1.5 text-xs"
                  >
                    <option value="true">Active (Enabled)</option>
                    <option value="false">Inactive (Disabled)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[#71717A] mb-1">Description</label>
                  <input
                    value={draftRole.description}
                    onChange={(e) => setDraftRole({ ...draftRole, description: e.target.value })}
                    className="mono-input w-full px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}

            {/* Module Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={moduleSearch}
                  onChange={(e) => setModuleSearch(e.target.value)}
                  placeholder="Filter modules in permission matrix..."
                  className="mono-input w-full pl-9 pr-3 py-1.5 text-xs"
                />
              </div>
              <span className="text-[11px] font-mono text-[#71717A]">
                {MODULES.filter((m) => !moduleSearch.trim() || m.label.toLowerCase().includes(moduleSearch.toLowerCase())).length} / {MODULES.length} modules shown
              </span>
            </div>

            {/* Module-Wise Permission Matrix */}
            <div className="overflow-x-auto border border-[#E4E4E7] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#FAFAFA] border-b border-[#E4E4E7] text-[11px] uppercase tracking-wider text-[#71717A]">
                    <th className="py-3 px-4 font-semibold">Module</th>
                    {ACTIONS.map((act) => (
                      <th key={act} className="py-3 px-2.5 text-center font-semibold">
                        {ACTION_LABELS[act]}
                      </th>
                    ))}
                    {!draftRole.isSuperAdmin && <th className="py-3 px-3 text-right font-semibold">Row</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]">
                  {MODULES.filter((mod) => !moduleSearch.trim() || mod.label.toLowerCase().includes(moduleSearch.toLowerCase())).map((mod) => {
                    const rowPerms = draftRole.permissions?.[mod.key] || {};
                    const enabledCount = draftRole.isSuperAdmin
                      ? ACTIONS.length
                      : ACTIONS.filter((a) => Boolean(rowPerms[a])).length;
                    const allChecked = enabledCount === ACTIONS.length;
                    return (
                      <tr key={mod.key} className="hover:bg-[#FAFAFA]">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[#09090B]">{mod.label}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F4F4F5] text-[#52525B]">
                              {enabledCount}/{ACTIONS.length}
                            </span>
                          </div>
                        </td>
                        {ACTIONS.map((act) => {
                          const on = draftRole.isSuperAdmin ? true : Boolean(rowPerms[act]);
                          return (
                            <td key={act} className="py-2.5 px-2.5 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={on}
                                disabled={draftRole.isSuperAdmin}
                                onClick={() => toggleMatrixCell(mod.key, act)}
                                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                                  on ? 'bg-[#18181B] border-[#18181B]' : 'bg-[#E4E4E7] border-[#D4D4D8]'
                                } disabled:opacity-60`}
                                title={`${mod.label} : ${ACTION_LABELS[act]}`}
                              >
                                <span
                                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                                    on ? 'translate-x-4' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                            </td>
                          );
                        })}
                        {!draftRole.isSuperAdmin && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => toggleAllInModule(mod.key, !allChecked)}
                              className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[#F4F4F5] hover:bg-[#18181B] hover:text-white text-[#09090B] transition-colors"
                            >
                              {allChecked ? 'Clear' : 'All'}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Assigned Users Preview */}
            <div className="p-3.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] space-y-2">
              <div className="text-xs font-semibold text-[#09090B]">
                Users Assigned to {draftRole.name} ({draftRole.assignedUsers?.length || 0})
              </div>
              <div className="flex flex-wrap gap-2">
                {(!draftRole.assignedUsers || draftRole.assignedUsers.length === 0) ? (
                  <span className="text-xs text-[#71717A]">No users currently assigned to this role.</span>
                ) : (
                  draftRole.assignedUsers.map((au) => (
                    <span key={au.id} className="px-2.5 py-1 rounded-md bg-white border border-[#E4E4E7] text-[11px]">
                      <strong className="text-[#09090B]">{au.name}</strong> <span className="font-mono text-[#71717A]">({au.email})</span>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Create Custom Role Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <form onSubmit={handleCreateCustomRole} className="mono-card max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <h3 className="text-sm font-semibold text-[#09090B]">Create Custom Role</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="text-[#71717A] hover:text-[#09090B]" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#52525B] mb-1">Role Name</label>
              <input
                required
                value={newRole.name}
                onChange={(e) => setNewRole({ ...newRole, name: e.target.value })}
                placeholder="Shift Dispatch Lead"
                className="mono-input w-full px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-[#52525B] mb-1">Zone Visibility Scope</label>
              <select
                value={newRole.defaultZoneScope}
                onChange={(e) => setNewRole({ ...newRole, defaultZoneScope: e.target.value })}
                className="mono-input w-full px-3 py-2 text-xs font-mono"
              >
                <option value="ALL">ALL ZONES</option>
                <option value="ASSIGNED">ASSIGNED ZONES ONLY</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#52525B] mb-1">Description</label>
              <textarea
                rows={3}
                value={newRole.description}
                onChange={(e) => setNewRole({ ...newRole, description: e.target.value })}
                placeholder="Describe responsibilities and privilege boundaries..."
                className="mono-input w-full p-3 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreate(false)} className="mono-btn-secondary px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">Create Role</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Apply Permission Matrix Update"
        message={`Save modified permissions for "${draftRole?.name}"? Signed-in users with this role will inherit changes immediately.`}
        confirmLabel="Save Permissions"
        tone="primary"
        onConfirm={executeSaveRole}
        onCancel={() => setConfirmSaveOpen(false)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Role to Default"
        message={`Restore "${draftRole?.name}" permissions back to system defaults?`}
        confirmLabel="Reset Default"
        danger
        onConfirm={handleResetDefault}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Custom Role"
        message={`Delete role "${deleteTarget?.name}"? Roles with assigned users must be reassigned first.`}
        confirmLabel="Delete Role"
        danger
        onConfirm={confirmDeleteRole}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
