import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Edit3, Fan, MapPin, Plus, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from '../contexts/AuthContext';
import { hasAnyPerm, hasPerm, isZoneRestricted } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, MetricGridSkeleton } from '../components/Skeletons';
import { hoverLift, staggerContainer, staggerItem } from '../utils/motion';

export default function ZonesPage() {
  const { user } = useAuth();
  const canCreate = hasPerm(user, 'mineZones', 'create');
  const canEdit = hasAnyPerm(user, [['mineZones', 'edit'], ['mineZones', 'manage']]);
  const canDelete = hasPerm(user, 'mineZones', 'delete');
  const zoneRestricted = isZoneRestricted(user);

  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editingZone, setEditingZone] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    zoneId: '',
    name: '',
    sector: '',
    depthMeters: 150,
    description: '',
    fanSpeedPercent: 35,
    ventilationActive: false,
  });

  const loadZones = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/zones');
      setZones(data.zones || []);
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to load mine zones' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadZones();
  }, [loadZones]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onZoneUpdate = (updatedZone) => {
      if (!updatedZone?.zoneId) return;
      setZones((prev) => prev.map((z) => (z.zoneId === updatedZone.zoneId ? updatedZone : z)));
    };
    socket.on('zone:update', onZoneUpdate);
    return () => socket.off('zone:update', onZoneUpdate);
  }, []);

  const openCreateModal = () => {
    setEditingZone(null);
    setForm({
      zoneId: '',
      name: '',
      sector: '',
      depthMeters: 200,
      description: '',
      fanSpeedPercent: 30,
      ventilationActive: false,
    });
    setShowModal(true);
  };

  const openEditModal = (z) => {
    setEditingZone(z);
    setForm({
      zoneId: z.zoneId,
      name: z.name || '',
      sector: z.sector || '',
      depthMeters: z.depthMeters ?? 150,
      description: z.description || '',
      fanSpeedPercent: z.fanSpeedPercent ?? 30,
      ventilationActive: Boolean(z.ventilationActive),
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      if (editingZone) {
        await api.put(`/zones/${editingZone.zoneId}`, {
          name: form.name,
          sector: form.sector,
          depthMeters: Number(form.depthMeters),
          description: form.description,
          fanSpeedPercent: Number(form.fanSpeedPercent),
          ventilationActive: Boolean(form.ventilationActive),
        });
        setMessage({ type: 'success', text: `Zone ${editingZone.zoneId} updated cleanly.` });
      } else {
        await api.post('/zones', {
          zoneId: form.zoneId,
          name: form.name,
          sector: form.sector,
          depthMeters: Number(form.depthMeters),
          description: form.description,
          fanSpeedPercent: Number(form.fanSpeedPercent),
        });
        setMessage({ type: 'success', text: `Zone ${form.zoneId.toUpperCase()} created cleanly.` });
      }
      setShowModal(false);
      await loadZones();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to save mine zone' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.delete(`/zones/${deleteTarget.zoneId}`);
      setMessage({ type: 'success', text: `Zone ${deleteTarget.zoneId} removed.` });
      setDeleteTarget(null);
      await loadZones();
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to delete mine zone' });
    } finally {
      setSaving(false);
    }
  };

  const totalOnlineSensors = zones.reduce((acc, z) => acc + (z.onlineSensors || 0), 0);
  const totalActiveCrew = zones.reduce((acc, z) => acc + (z.activeWorkersCount || 0), 0);
  const activeFans = zones.filter((z) => z.ventilationActive).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mine Zone Management"
        subtitle={
          zoneRestricted
            ? `Showing operational details strictly for your assigned mine sectors`
            : 'Underground sectors, depth allocation, ventilation speed, sensor counts & supervisor assignments'
        }
        badge={
          zoneRestricted && (
            <span className="px-2.5 py-1 rounded-md bg-[#18181B] text-white text-xs font-medium">
              Assigned Zones Only
            </span>
          )
        }
        actions={
          canCreate && (
            <button onClick={openCreateModal} className="mono-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              Add Mine Zone
            </button>
          )
        }
      />

      {message && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between ${
            message.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
          }`}
        >
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {loading && zones.length === 0 ? (
        <div className="space-y-4">
          <MetricGridSkeleton count={4} />
          <CardGridSkeleton count={6} />
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard title="Accessible Zones" value={zones.length} subtitle="Registered underground sectors" icon={MapPin} tone="neutral" />
          <MetricCard title="Active Ventilation" value={activeFans} subtitle={`Out of ${zones.length} sectors`} icon={Fan} tone={activeFans > 0 ? 'info' : 'neutral'} />
          <MetricCard title="Online Sensors" value={totalOnlineSensors} subtitle="Live IoT telemetry nodes" icon={Activity} tone="success" />
          <MetricCard title="Underground Crew" value={totalActiveCrew} subtitle="Checked in via RFID gates" icon={Users} tone="neutral" />
        </div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {zones.map((z) => (
            <motion.div key={z.zoneId} variants={staggerItem} whileHover={hoverLift} className="mono-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#09090B] text-white">
                        {z.zoneId}
                      </span>
                      <StatusBadge status={z.status || 'NORMAL'} size="xs" />
                    </div>
                    <h3 className="text-base font-semibold text-[#09090B] mt-2">{z.name}</h3>
                    <p className="text-xs text-[#52525B] mt-0.5">
                      {z.sector} · Depth {z.depthMeters}m
                    </p>
                  </div>

                  {(canEdit || canDelete) && (
                    <div className="flex items-center gap-1">
                      {canEdit && (
                        <button
                          onClick={() => openEditModal(z)}
                          className="p-1.5 rounded-lg border border-[#E4E4E7] hover:bg-[#F4F4F5] text-[#18181B]"
                          title="Edit Zone"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setDeleteTarget(z)}
                          className="p-1.5 rounded-lg border border-[#FECACA] hover:bg-[#FEF2F2] text-[#B91C1C]"
                          title="Delete Zone"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {z.description && <p className="text-xs text-[#71717A] mt-3 leading-relaxed">{z.description}</p>}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E4E4E7] text-center">
                <div className="bg-[#FAFAFA] rounded-lg p-2 border border-[#E4E4E7]">
                  <div className="text-[10px] uppercase tracking-wider text-[#71717A]">Sensors</div>
                  <div className="text-sm font-mono font-semibold text-[#09090B]">
                    {z.onlineSensors || 0}/{z.sensorCount || 0}
                  </div>
                </div>
                <div className="bg-[#FAFAFA] rounded-lg p-2 border border-[#E4E4E7]">
                  <div className="text-[10px] uppercase tracking-wider text-[#71717A]">Workers</div>
                  <div className="text-sm font-mono font-semibold text-[#09090B]">
                    {z.activeWorkersCount || 0}/{z.assignedWorkersTotal || 0}
                  </div>
                </div>
                <div className="bg-[#FAFAFA] rounded-lg p-2 border border-[#E4E4E7]">
                  <div className="text-[10px] uppercase tracking-wider text-[#71717A]">Fan Speed</div>
                  <div className="text-sm font-mono font-semibold text-[#09090B]">
                    {z.fanSpeedPercent || 0}%
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#F4F4F5] flex items-center justify-between text-xs text-[#52525B]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#18181B]" />
                  Supervisors:
                </span>
                <span className="font-medium text-[#09090B] truncate max-w-[180px]">
                  {z.assignedSupervisors?.length > 0
                    ? z.assignedSupervisors.map((s) => s.name).join(', ')
                    : 'Mine Operations'}
                </span>
              </div>
          </motion.div>
        ))}
        </motion.div>
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E4E4E7] max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
              <h3 className="text-base font-semibold text-[#09090B]">
                {editingZone ? `Configure ${editingZone.zoneId}` : 'Register New Mine Zone'}
              </h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-[#71717A] hover:text-[#09090B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4 mt-4">
              {!editingZone && (
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1">Zone ID</label>
                  <input
                    required
                    value={form.zoneId}
                    onChange={(e) => setForm((f) => ({ ...f, zoneId: e.target.value }))}
                    placeholder="e.g. ZONE-F"
                    className="mono-input w-full px-3 py-2 text-xs font-mono uppercase"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Zone Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="North Haulage Extension"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1">Sector</label>
                  <input
                    required
                    value={form.sector}
                    onChange={(e) => setForm((f) => ({ ...f, sector: e.target.value }))}
                    placeholder="North Drift"
                    className="mono-input w-full px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#52525B] mb-1">Depth (meters)</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={form.depthMeters}
                    onChange={(e) => setForm((f) => ({ ...f, depthMeters: e.target.value }))}
                    className="mono-input w-full px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">
                  Fan Speed Baseline ({form.fanSpeedPercent}%)
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={form.fanSpeedPercent}
                  onChange={(e) => setForm((f) => ({ ...f, fanSpeedPercent: e.target.value }))}
                  className="w-full accent-[#18181B]"
                />
              </div>
              {editingZone && (
                <label className="flex items-center gap-2 text-xs text-[#09090B]">
                  <input
                    type="checkbox"
                    checked={form.ventilationActive}
                    onChange={(e) => setForm((f) => ({ ...f, ventilationActive: e.target.checked }))}
                    className="rounded border-[#D4D4D8] accent-[#18181B]"
                  />
                  Ventilation Boost Active
                </label>
              )}
              <div>
                <label className="block text-xs font-medium text-[#52525B] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="mono-btn-secondary px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="mono-btn-primary px-4 py-2 text-xs disabled:opacity-50">
                  {saving ? 'Saving...' : editingZone ? 'Save Changes' : 'Create Zone'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E4E4E7] max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-[#09090B]">Delete Mine Zone?</h3>
            <p className="text-xs text-[#52525B]">
              Confirm removal of <strong className="text-[#09090B]">{deleteTarget.zoneId} ({deleteTarget.name})</strong>.
              This action is recorded in the security audit log.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="mono-btn-secondary px-3.5 py-2 text-xs">
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={saving}
                className="px-3.5 py-2 rounded-lg bg-[#DC2626] text-white text-xs font-medium hover:bg-[#B91C1C]"
              >
                {saving ? 'Removing...' : 'Delete Zone'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
