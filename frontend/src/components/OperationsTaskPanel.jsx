import React, { useState } from 'react';
import { CheckCircle2, ClipboardList, Clock, Plus, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { hasPerm } from '../utils/roleConfig';
import StatusBadge from './StatusBadge';

export default function OperationsTaskPanel({
  title,
  subtitle,
  taskType,
  filterTypes,
  defaultTargetRole = 'ALL',
  placeholder = 'Task or log description...',
  zones = [],
  allowCreate = true,
}) {
  const { user } = useAuth();
  const { operations, refreshAll } = useMine();
  const canCreateEntry = allowCreate && hasPerm(user, 'alerts', 'create');
  const canEditEntry = hasPerm(user, 'alerts', 'edit');
  const canDeleteEntry = hasPerm(user, 'alerts', 'delete');
  const [newTitle, setNewTitle] = useState('');
  const [newZone, setNewZone] = useState('ZONE-A');
  const [newPriority, setNewPriority] = useState('MEDIUM');
  const [newNotes, setNewNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const visibleTypes = filterTypes || [taskType];
  const filtered = (operations || []).filter((t) => visibleTypes.includes(t.type));

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setSaving(true);
    setError('');
    try {
      await api.post('/operations', {
        type: taskType,
        title: newTitle.trim(),
        notes: newNotes.trim(),
        zoneId: newZone,
        priority: newPriority,
        targetRole: defaultTargetRole,
      });
      setNewTitle('');
      setNewNotes('');
      refreshAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (taskId, nextStatus) => {
    try {
      await api.patch(`/operations/${taskId}`, { status: nextStatus });
      refreshAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Status update failed.');
    }
  };

  const handleDeleteTask = async (taskId) => {
    try {
      await api.delete(`/operations/${taskId}`);
      refreshAll();
    } catch (err) {
      setError(err.response?.data?.error || 'Delete not permitted for this role.');
    }
  };

  return (
    <div className="mono-card p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#09090B]" />
            <span>{title}</span>
          </h2>
          {subtitle && <p className="text-xs text-[#71717A] mt-0.5">{subtitle}</p>}
        </div>
        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B]">
          {filtered.filter((t) => t.status !== 'COMPLETED').length} Open
        </span>
      </div>

      {canCreateEntry && (
        <form onSubmit={handleCreate} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={placeholder}
              className="mono-input sm:col-span-2 px-3 py-2 text-xs"
            />
            <select
              value={newZone}
              onChange={(e) => setNewZone(e.target.value)}
              className="mono-input px-2.5 py-2 text-xs font-mono"
            >
              {(zones.length > 0 ? zones : [{ zoneId: 'ZONE-A' }, { zoneId: 'ZONE-B' }, { zoneId: 'ZONE-C' }, { zoneId: 'ZONE-D' }, { zoneId: 'ZONE-E' }]).map((z) => (
                <option key={z.zoneId} value={z.zoneId}>
                  {z.zoneId}
                </option>
              ))}
            </select>
            <select
              value={newPriority}
              onChange={(e) => setNewPriority(e.target.value)}
              className="mono-input px-2.5 py-2 text-xs"
            >
              <option value="LOW">Low Priority</option>
              <option value="MEDIUM">Medium Priority</option>
              <option value="HIGH">High Priority</option>
              <option value="CRITICAL">Critical</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Field observations / instructions (optional)..."
              className="mono-input flex-1 px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="mono-btn-primary px-3.5 py-1.5 text-xs flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{saving ? 'Adding...' : 'Log Entry'}</span>
            </button>
          </div>
          {error && <div className="text-[11px] text-[#DC2626]">{error}</div>}
        </form>
      )}

      <div className="space-y-2.5 max-h-80 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-center text-xs text-[#64748B]">
            No entries logged yet.
          </div>
        ) : (
          filtered.map((task) => {
            const sevBadge =
              task.priority === 'CRITICAL'
                ? 'CRITICAL'
                : task.priority === 'HIGH'
                ? 'WARNING'
                : task.status === 'COMPLETED'
                ? 'RESOLVED'
                : 'NORMAL';

            return (
              <div
                key={task.taskId}
                className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                      <span className="font-semibold text-[#2563EB]">{task.taskId}</span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569]">
                        {task.zoneId}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#475569]">
                        {task.type}
                      </span>
                    </div>
                    <h3 className="text-xs font-semibold text-[#0F172A] mt-1">{task.title}</h3>
                    {task.notes && <p className="text-[11px] text-[#475569] mt-0.5">{task.notes}</p>}
                  </div>
                  <StatusBadge
                    status={task.status === 'COMPLETED' ? 'RESOLVED' : sevBadge}
                    label={task.status}
                    size="xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2E8F0] text-[11px] text-[#64748B]">
                  <span>
                    By <strong className="text-[#0F172A]">{task.createdBy}</strong> ({task.createdByRole})
                    {task.completedBy && ` • Completed by ${task.completedBy}`}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {canEditEntry && task.status === 'OPEN' && (
                      <button
                        onClick={() => handleUpdateStatus(task.taskId, 'IN_PROGRESS')}
                        className="px-2.5 py-1 rounded bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B] font-medium flex items-center gap-1"
                      >
                        <Clock className="h-3 w-3" /> Start
                      </button>
                    )}
                    {canEditEntry && task.status !== 'COMPLETED' && (
                      <button
                        onClick={() => handleUpdateStatus(task.taskId, 'COMPLETED')}
                        className="px-2.5 py-1 rounded bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#15803D] font-medium flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Mark Done
                      </button>
                    )}
                    {canDeleteEntry && (
                      <button
                        onClick={() => handleDeleteTask(task.taskId)}
                        className="p-1.5 rounded bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
                        title="Remove entry"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
