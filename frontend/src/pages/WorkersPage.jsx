import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  Fan,
  HardHat,
  MapPin,
  Phone,
  Plus,
  QrCode,
  ShieldAlert,
  Siren,
  Trash2,
  UserCheck,
  Users,
  UserX,
  X,
} from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { getAllowedZones, hasPerm, isZoneRestricted } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DataTable from '../components/DataTable';
import DetailDrawer from '../components/DetailDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import { DetailDrawerSkeleton, FilterBarSkeleton, MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';

const DEFAULT_ZONES = ['ZONE-A', 'ZONE-B', 'ZONE-C', 'ZONE-D', 'ZONE-E'];
const EXTENDED_SHIFT_MS = 8 * 60 * 60 * 1000;

const EMPTY_FORM = {
  workerId: '',
  name: '',
  rfidUid: '',
  designation: 'Mine Technician',
  assignedZoneId: 'ZONE-A',
  contactPhone: '',
  emergencyContact: '',
  status: 'OUTSIDE',
};

function escapeCsvCell(val) {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

function getUndergroundDuration(worker, nowMs) {
  if (!worker?.isInsideMine || !worker?.lastScanTime) {
    return { text: '—', elapsedMs: 0, extended: false };
  }
  const start = new Date(worker.lastScanTime).getTime();
  if (Number.isNaN(start)) return { text: '—', elapsedMs: 0, extended: false };
  const elapsedMs = Math.max(0, nowMs - start);
  const totalMinutes = Math.floor(elapsedMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return {
    text: hours > 0 ? `${hours}h ${mins}m` : `${mins}m`,
    elapsedMs,
    extended: elapsedMs >= EXTENDED_SHIFT_MS,
  };
}

function getCertCompliance(worker) {
  const recs = worker?.trainingRecords || [];
  if (recs.some((r) => r.status === 'EXPIRED')) return { state: 'EXPIRED', label: 'Expired' };
  if (recs.some((r) => r.status === 'DUE_SOON')) return { state: 'DUE_SOON', label: 'Due Soon' };
  return { state: 'VALID', label: 'Valid' };
}

export default function WorkersPage() {
  const { user } = useAuth();
  const { workers, zones, sensors, alerts, initialLoading, refreshAll } = useMine();
  const allowCreate = hasPerm(user, 'workers', 'create');
  const allowEdit = hasPerm(user, 'workers', 'edit');
  const allowDelete = hasPerm(user, 'workers', 'delete');
  const allowExport = hasPerm(user, 'workers', 'export');
  const allowRfid = hasPerm(user, 'workers', 'edit');

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const zoneRestricted = isZoneRestricted(user);
  const allowedZoneIds = useMemo(() => {
    const base = zones.length > 0 ? zones.map((z) => z.zoneId) : DEFAULT_ZONES;
    if (!zoneRestricted) return base;
    const allowed = getAllowedZones(user);
    const filteredZones = base.filter((id) => allowed.includes(id));
    return filteredZones.length > 0 ? filteredZones : allowed;
  }, [zones, zoneRestricted, user]);

  const zoneStatusMap = useMemo(() => {
    const map = {};
    for (const z of zones) map[z.zoneId] = z;
    return map;
  }, [zones]);

  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [presenceFilter, setPresenceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [safetyView, setSafetyView] = useState('ALL');
  const [musterMode, setMusterMode] = useState(false);
  const [rfidHistory, setRfidHistory] = useState([]);

  const [selectedWorkerId, setSelectedWorkerId] = useState(null);
  const [workerDetail, setWorkerDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [transferZone, setTransferZone] = useState('ZONE-A');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [savingForm, setSavingForm] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, assignedZoneId: allowedZoneIds[0] || 'ZONE-A' });
  const [feedback, setFeedback] = useState(null);

  const selectedWorker = useMemo(
    () => (selectedWorkerId ? workers.find((w) => w.workerId === selectedWorkerId) || workerDetail?.worker || null : null),
    [selectedWorkerId, workers, workerDetail]
  );

  const loadRfidHistory = useCallback(() => {
    api
      .get('/rfid/history?limit=30')
      .then(({ data }) => setRfidHistory(data.events || []))
      .catch(() => {});
  }, []);

  const loadWorkerDetail = useCallback(async (workerId) => {
    if (!workerId) {
      setWorkerDetail(null);
      return;
    }
    setLoadingDetail(true);
    try {
      const { data } = await api.get(`/workers/${workerId}`);
      setWorkerDetail(data);
    } catch {
      setWorkerDetail(null);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadRfidHistory();
  }, [workers, loadRfidHistory]);

  useEffect(() => {
    if (selectedWorkerId) {
      loadWorkerDetail(selectedWorkerId);
    } else {
      setWorkerDetail(null);
    }
  }, [selectedWorkerId, loadWorkerDetail]);

  useEffect(() => {
    if (selectedWorker) {
      const current = selectedWorker.currentZoneId || selectedWorker.assignedZoneId;
      setTransferZone(allowedZoneIds.includes(current) ? current : allowedZoneIds[0] || 'ZONE-A');
    }
  }, [selectedWorker, allowedZoneIds]);

  const isWorkerAtRisk = useCallback(
    (w) => {
      if (w.status === 'EMERGENCY_EVAC') return true;
      if (!w.isInsideMine) return false;
      const z = zoneStatusMap[w.currentZoneId || w.assignedZoneId];
      return Boolean(z && (z.status === 'WARNING' || z.status === 'CRITICAL'));
    },
    [zoneStatusMap]
  );

  const atRiskWorkers = useMemo(() => workers.filter(isWorkerAtRisk), [workers, isWorkerAtRisk]);
  const overstayWorkers = useMemo(
    () => workers.filter((w) => getUndergroundDuration(w, nowMs).extended),
    [workers, nowMs]
  );
  const certIssueWorkers = useMemo(
    () => workers.filter((w) => getCertCompliance(w).state !== 'VALID'),
    [workers]
  );

  const filtered = useMemo(() => {
    return workers.filter((w) => {
      const effectiveZone = w.isInsideMine ? w.currentZoneId || w.assignedZoneId : w.assignedZoneId;
      if (zoneFilter !== 'ALL' && effectiveZone !== zoneFilter) return false;
      if (presenceFilter === 'INSIDE' && !w.isInsideMine) return false;
      if (presenceFilter === 'OUTSIDE' && w.isInsideMine) return false;
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      if (safetyView === 'AT_RISK' && !isWorkerAtRisk(w)) return false;
      if (safetyView === 'OVERSTAY' && !getUndergroundDuration(w, nowMs).extended) return false;
      if (safetyView === 'CERT_ISSUE' && getCertCompliance(w).state === 'VALID') return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          w.workerId.toLowerCase().includes(q) ||
          w.name.toLowerCase().includes(q) ||
          w.rfidUid.toLowerCase().includes(q) ||
          w.designation.toLowerCase().includes(q) ||
          (w.lastCheckpoint || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [workers, zoneFilter, presenceFilter, statusFilter, safetyView, search, isWorkerAtRisk, nowMs]);

  const insideCount = workers.filter((w) => w.isInsideMine).length;
  const outsideCount = workers.length - insideCount;
  const attentionCount = atRiskWorkers.length;

  const zoneRosterCounts = useMemo(() => {
    return allowedZoneIds.map((id) => {
      const zoneObj = zoneStatusMap[id];
      const activeHere = workers.filter((w) => w.isInsideMine && (w.currentZoneId || w.assignedZoneId) === id).length;
      const hrAssigned = workers.filter((w) => w.assignedZoneId === id).length;
      return {
        zoneId: id,
        name: zoneObj?.name || id,
        status: zoneObj?.status || 'NORMAL',
        activeHere,
        hrAssigned,
      };
    });
  }, [allowedZoneIds, zoneStatusMap, workers]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, assignedZoneId: allowedZoneIds[0] || 'ZONE-A' });
    setShowForm(true);
  };

  const openEditModal = (w) => {
    setEditingId(w.workerId);
    setForm({
      workerId: w.workerId,
      name: w.name,
      rfidUid: w.rfidUid,
      designation: w.designation,
      assignedZoneId: w.assignedZoneId,
      contactPhone: w.contactPhone || '',
      emergencyContact: w.emergencyContact || '',
      status: w.status || 'OUTSIDE',
    });
    setShowForm(true);
  };

  const handleSaveWorker = async (e) => {
    e.preventDefault();
    setFeedback(null);
    setSavingForm(true);
    try {
      if (editingId) {
        const payload = {
          name: form.name,
          rfidUid: form.rfidUid,
          designation: form.designation,
          assignedZoneId: form.assignedZoneId,
          contactPhone: form.contactPhone,
          emergencyContact: form.emergencyContact,
          status: form.status,
        };
        await api.put(`/workers/${editingId}`, payload);
        setFeedback({ type: 'success', text: `Updated worker dossier for ${editingId}.` });
      } else {
        await api.post('/workers', form);
        setFeedback({ type: 'success', text: `Registered new worker ${form.workerId.toUpperCase()}.` });
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ ...EMPTY_FORM, assignedZoneId: allowedZoneIds[0] || 'ZONE-A' });
      await refreshAll();
      if (selectedWorkerId === editingId) await loadWorkerDetail(editingId);
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || 'Failed to save worker.' });
    } finally {
      setSavingForm(false);
    }
  };

  const handleQuickStatusUpdate = async (worker, nextStatus) => {
    setFeedback(null);
    try {
      await api.put(`/workers/${worker.workerId}`, { status: nextStatus });
      setFeedback({ type: 'success', text: `Updated ${worker.workerId} (${worker.name}) status to ${nextStatus}.` });
      await refreshAll();
      if (selectedWorkerId === worker.workerId) await loadWorkerDetail(worker.workerId);
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || 'Failed to update worker status.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await api.delete(`/workers/${deleteTargetId}`);
      setFeedback({ type: 'success', text: `Removed worker ${deleteTargetId} from registry.` });
      if (selectedWorkerId === deleteTargetId) setSelectedWorkerId(null);
      await refreshAll();
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || 'Delete requires worker delete permission.' });
    } finally {
      setDeleteTargetId(null);
    }
  };

  const handleRfidScan = async (worker, action, zoneOverride) => {
    const targetZone = zoneOverride || worker.currentZoneId || worker.assignedZoneId;
    try {
      await api.post('/rfid/scan', { rfidUid: worker.rfidUid, zoneId: targetZone, action });
      setFeedback({ type: 'success', text: `RFID ${action} recorded for ${worker.name} at ${targetZone}.` });
      loadRfidHistory();
      await refreshAll();
      if (selectedWorkerId === worker.workerId) await loadWorkerDetail(worker.workerId);
    } catch (err) {
      setFeedback({ type: 'error', text: err.response?.data?.error || 'RFID checkpoint dispatch failed.' });
    }
  };

  const exportWorkerListCsv = (rowsToExport, filenamePrefix) => {
    const headers = [
      'Worker ID',
      'Name',
      'Designation',
      'RFID UID',
      'Status',
      'Inside Mine',
      'Current Zone',
      'Assigned Zone (HR)',
      'Underground Duration',
      'Certifications',
      'Last Checkpoint',
      'Last Scan Time',
      'Contact Phone',
      'Emergency Contact',
    ];
    const rows = rowsToExport.map((w) => {
      const dur = getUndergroundDuration(w, nowMs);
      const cert = getCertCompliance(w);
      return [
        w.workerId,
        w.name,
        w.designation,
        w.rfidUid,
        w.status,
        w.isInsideMine ? 'YES' : 'NO',
        w.isInsideMine ? w.currentZoneId || w.assignedZoneId : 'OUTSIDE',
        w.assignedZoneId,
        dur.text,
        cert.label,
        w.lastCheckpoint || 'Surface Portal',
        w.lastScanTime ? new Date(w.lastScanTime).toISOString() : '',
        w.contactPhone || 'Redacted',
        w.emergencyContact || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const selectedZoneId = selectedWorker ? selectedWorker.currentZoneId || selectedWorker.assignedZoneId : null;
  const selectedZoneInfo = selectedZoneId ? zoneStatusMap[selectedZoneId] : null;
  const selectedZoneSensors = useMemo(
    () => (selectedZoneId ? sensors.filter((s) => s.zoneId === selectedZoneId) : []),
    [sensors, selectedZoneId]
  );
  const selectedZoneAlerts = useMemo(
    () => (selectedZoneId ? alerts.filter((a) => a.zoneId === selectedZoneId && a.status !== 'RESOLVED') : []),
    [alerts, selectedZoneId]
  );

  const columns = [
    {
      key: 'workerId',
      header: 'Worker ID',
      render: (w) => <span className="font-mono font-semibold text-[#09090B]">{w.workerId}</span>,
    },
    {
      key: 'name',
      header: 'Name & Role',
      render: (w) => (
        <div>
          <div className="font-medium text-[#09090B]">{w.name}</div>
          <div className="text-[11px] text-[#71717A]">{w.designation}</div>
        </div>
      ),
    },
    {
      key: 'currentZoneId',
      header: 'Live Sector',
      render: (w) => {
        const liveZone = w.isInsideMine ? w.currentZoneId || w.assignedZoneId : 'OUTSIDE';
        const zInfo = w.isInsideMine ? zoneStatusMap[liveZone] : null;
        return (
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-semibold text-[#09090B]">{liveZone}</span>
            {zInfo && (zInfo.status === 'WARNING' || zInfo.status === 'CRITICAL') && (
              <span
                className={`h-2 w-2 rounded-full ${zInfo.status === 'CRITICAL' ? 'bg-[#DC2626]' : 'bg-[#D97706]'}`}
                title={`${liveZone} hazard status: ${zInfo.status}`}
              />
            )}
          </div>
        );
      },
    },
    {
      key: 'assignedZoneId',
      header: 'HR Zone',
      render: (w) => <span className="font-mono text-[#71717A]">{w.assignedZoneId}</span>,
    },
    {
      key: 'duration',
      header: 'Underground Time',
      render: (w) => {
        const dur = getUndergroundDuration(w, nowMs);
        return (
          <div className="flex items-center gap-1.5">
            <span className={`font-mono text-xs ${dur.extended ? 'text-[#B45309] font-semibold' : 'text-[#52525B]'}`}>
              {dur.text}
            </span>
            {dur.extended && (
              <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[10px] font-mono text-[#B45309]">
                8h+
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'certs',
      header: 'Certs',
      render: (w) => {
        const cert = getCertCompliance(w);
        return <StatusBadge status={cert.state} label={cert.label} size="xs" />;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (w) => <StatusBadge status={w.status} size="xs" />,
    },
    {
      key: 'actions',
      header: allowRfid || allowEdit || allowDelete ? 'RFID & HR Actions' : 'Inspect',
      align: 'right',
      render: (w) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {allowRfid && (
            <button
              onClick={() => handleRfidScan(w, w.isInsideMine ? 'EXIT' : 'ENTRY')}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-[#FAFAFA] hover:bg-[#18181B] hover:text-white border border-[#E4E4E7] text-[#09090B] transition-colors"
            >
              <QrCode className="h-3 w-3 inline mr-1" />
              {w.isInsideMine ? 'Check Out' : 'Check In'}
            </button>
          )}
          {allowEdit && (
            <button
              onClick={() => openEditModal(w)}
              className="p-1.5 rounded-md bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B]"
              title="Edit worker"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {allowDelete && (
            <button
              onClick={() => setDeleteTargetId(w.workerId)}
              className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E4E4E7] text-[#DC2626]"
              title="Delete worker"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const hasActiveFilters =
    zoneFilter !== 'ALL' || presenceFilter !== 'ALL' || statusFilter !== 'ALL' || safetyView !== 'ALL' || search.trim() !== '';

  const musterRows = atRiskWorkers.length > 0 ? atRiskWorkers : workers.filter((w) => w.isInsideMine);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Worker Monitoring & RFID Roster"
        subtitle="Underground headcount, live shift duration tracking, emergency muster roll-call, and RC522 checkpoint logs"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMusterMode((v) => !v)}
              className={`px-3.5 py-2 text-xs flex items-center gap-1.5 rounded-lg border font-medium transition-colors ${
                musterMode || atRiskWorkers.length > 0
                  ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                  : 'mono-btn-secondary'
              }`}
            >
              <Siren className="h-3.5 w-3.5" />
              {musterMode ? 'Hide Muster Panel' : `Muster Roll-Call (${atRiskWorkers.length} at-risk)`}
            </button>
            {allowExport && (
              <button
                onClick={() => exportWorkerListCsv(filtered, 'smart-mine-workers')}
                className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Export Roster CSV
              </button>
            )}
            {allowCreate && (
              <button
                onClick={openCreateModal}
                className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" /> Register Worker
              </button>
            )}
          </div>
        }
      />

      {initialLoading && workers.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <FilterBarSkeleton controls={3} />
          <TableSkeleton rows={7} cols={6} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Registered Crew"
          value={workers.length}
          subtitle={`${allowedZoneIds.length} active mine sector(s)`}
          icon={Users}
          tone="info"
        />
        <MetricCard
          title="Workers Underground"
          value={insideCount}
          subtitle={workers.length > 0 ? `${Math.round((insideCount / workers.length) * 100)}% underground · ${overstayWorkers.length} over 8h` : 'No crew'}
          icon={UserCheck}
          tone="success"
        />
        <MetricCard
          title="Surface / Off-Shift"
          value={outsideCount}
          subtitle="Checked out or on break"
          icon={UserX}
          tone="cyan"
        />
        <MetricCard
          title="Requiring Attention"
          value={attentionCount}
          subtitle="Inside WARNING/CRITICAL sectors or EVAC"
          icon={AlertTriangle}
          tone={attentionCount > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Emergency Underground Muster Roll-Call Panel */}
      {(atRiskWorkers.length > 0 || musterMode) && (
        <div
          className={`mono-card p-5 space-y-3 border ${
            atRiskWorkers.length > 0 ? 'border-[#FECACA] bg-[#FEF2F2]/50' : 'border-[#E4E4E7]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
                <Siren className={`h-4 w-4 ${atRiskWorkers.length > 0 ? 'text-[#DC2626]' : 'text-[#09090B]'}`} />
                {atRiskWorkers.length > 0
                  ? `Active Hazard Zone Muster List (${atRiskWorkers.length} crew inside WARNING/CRITICAL sectors)`
                  : `Underground Shift Muster Roll-Call (${musterRows.length} crew currently underground)`}
              </h2>
              <p className="text-xs text-[#71717A]">
                Verify underground accountability, contact personnel immediately, or confirm portal exits.
              </p>
            </div>
            {allowExport && musterRows.length > 0 && (
              <button
                type="button"
                onClick={() => exportWorkerListCsv(musterRows, 'smart-mine-emergency-muster')}
                className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Export Muster Sheet
              </button>
            )}
          </div>

          {musterRows.length === 0 ? (
            <div className="text-xs text-[#71717A] py-3">All mine personnel are currently verified on the surface.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {musterRows.map((w) => {
                const liveZ = w.currentZoneId || w.assignedZoneId;
                const zStat = zoneStatusMap[liveZ]?.status || 'NORMAL';
                const dur = getUndergroundDuration(w, nowMs);
                return (
                  <div
                    key={w.workerId}
                    className="p-3.5 rounded-xl bg-white border border-[#E4E4E7] flex flex-col justify-between gap-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[#09090B]">
                          {w.name} <span className="font-mono text-[#71717A]">({w.workerId})</span>
                        </div>
                        <div className="text-[11px] text-[#71717A]">
                          {liveZ} ({zStat}) · {w.lastCheckpoint || 'Underground'} · {dur.text}
                        </div>
                      </div>
                      <StatusBadge status={w.status} size="xs" />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#52525B]">
                      <span>Tel: {w.contactPhone || 'Redacted'}</span>
                      <span>ICE: {w.emergencyContact || '—'}</span>
                    </div>
                    {(allowEdit || allowRfid) && (
                      <div className="flex items-center gap-1.5 pt-1 border-t border-[#E4E4E7]">
                        {allowEdit && w.status !== 'EMERGENCY_EVAC' && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatusUpdate(w, 'EMERGENCY_EVAC')}
                            className="flex-1 py-1.5 rounded-md bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] font-medium hover:bg-[#FEE2E2]"
                          >
                            Mark EVAC
                          </button>
                        )}
                        {allowRfid && (
                          <button
                            type="button"
                            onClick={() => handleRfidScan(w, 'EXIT', liveZ)}
                            className="flex-1 py-1.5 rounded-md bg-[#18181B] text-white font-medium hover:bg-[#27272A]"
                          >
                            Confirm Portal Exit
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Clickable Sector Occupancy Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {zoneRosterCounts.map((zr) => {
          const isSelected = zoneFilter === zr.zoneId;
          const isCrit = zr.status === 'CRITICAL';
          const isWarn = zr.status === 'WARNING';
          return (
            <button
              key={zr.zoneId}
              type="button"
              onClick={() => setZoneFilter(isSelected ? 'ALL' : zr.zoneId)}
              className={`mono-card p-3.5 text-left transition-all ${
                isSelected ? 'ring-2 ring-[#18181B] border-[#18181B]' : 'hover:border-[#A1A1AA]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-xs font-semibold text-[#09090B]">{zr.zoneId}</span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    isCrit ? 'bg-[#DC2626]' : isWarn ? 'bg-[#D97706]' : 'bg-[#16A34A]'
                  }`}
                />
              </div>
              <div className="text-lg font-semibold text-[#09090B] leading-tight">
                {zr.activeHere} <span className="text-xs font-normal text-[#71717A]">underground</span>
              </div>
              <div className="text-[11px] text-[#71717A] truncate mt-0.5">
                {zr.hrAssigned} HR assigned · {zr.status}
              </div>
            </button>
          );
        })}
      </div>

      {/* Quick Operational Safety Views */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'ALL', label: `All Crew (${workers.length})` },
          { key: 'AT_RISK', label: `At-Risk / Hazard Zones (${atRiskWorkers.length})` },
          { key: 'OVERSTAY', label: `Extended Shift 8h+ (${overstayWorkers.length})` },
          { key: 'CERT_ISSUE', label: `Certs Due / Expired (${certIssueWorkers.length})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setSafetyView(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              safetyView === tab.key
                ? 'bg-[#18181B] text-white border-[#18181B]'
                : 'bg-white text-[#52525B] border-[#E4E4E7] hover:text-[#09090B]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
            feedback.type === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-white border-[#E4E4E7] text-[#09090B]'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <form onSubmit={handleSaveWorker} className="mono-card w-full max-w-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <h3 className="text-base font-semibold text-[#09090B]">
                {editingId ? `Edit Worker (${editingId})` : 'Register New Worker'}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="text-[#71717A] hover:text-[#09090B]" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs text-[#71717A] mb-1">Worker ID</label>
                <input
                  required
                  disabled={!!editingId}
                  value={form.workerId}
                  onChange={(e) => setForm({ ...form, workerId: e.target.value })}
                  placeholder="WRK-121"
                  className="mono-input w-full px-3 py-2 text-xs disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs text-[#71717A] mb-1">Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Full Name"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#71717A] mb-1">RFID Card UID</label>
                <input
                  required
                  value={form.rfidUid}
                  onChange={(e) => setForm({ ...form, rfidUid: e.target.value })}
                  placeholder="RF-1021-X1"
                  className="mono-input w-full px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs text-[#71717A] mb-1">Designation</label>
                <input
                  required
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="Mine Technician"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#71717A] mb-1">Assigned Zone (HR)</label>
                <select
                  value={form.assignedZoneId}
                  onChange={(e) => setForm({ ...form, assignedZoneId: e.target.value })}
                  className="mono-input w-full px-3 py-2 text-xs"
                >
                  {allowedZoneIds.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#71717A] mb-1">Contact Phone</label>
                <input
                  required
                  value={form.contactPhone}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  placeholder="+91-98..."
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs text-[#71717A] mb-1">Emergency Contact</label>
                <input
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                  placeholder="Next of kin / Helpline"
                  className="mono-input w-full px-3 py-2 text-xs"
                />
              </div>
              {editingId && (
                <div>
                  <label className="block text-xs text-[#71717A] mb-1">Roster Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="mono-input w-full px-3 py-2 text-xs"
                  >
                    <option value="INSIDE_MINE">INSIDE_MINE</option>
                    <option value="OUTSIDE">OUTSIDE</option>
                    <option value="ON_BREAK">ON_BREAK</option>
                    <option value="EMERGENCY_EVAC">EMERGENCY_EVAC</option>
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E4E7]">
              <button type="button" onClick={() => setShowForm(false)} className="mono-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={savingForm} className="mono-btn-primary px-4 py-2 text-xs disabled:opacity-60">
                {savingForm ? 'Saving...' : editingId ? 'Save Changes' : 'Create Worker'}
              </button>
            </div>
          </form>
        </div>
      )}

      <FilterBar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search worker ID, name, RFID UID, role, checkpoint..." />
        <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Permitted Sectors</option>
          {allowedZoneIds.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
        <select value={presenceFilter} onChange={(e) => setPresenceFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Presence ({workers.length})</option>
          <option value="INSIDE">Inside Mine ({insideCount})</option>
          <option value="OUTSIDE">Outside ({outsideCount})</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Statuses</option>
          <option value="INSIDE_MINE">INSIDE_MINE</option>
          <option value="OUTSIDE">OUTSIDE</option>
          <option value="ON_BREAK">ON_BREAK</option>
          <option value="EMERGENCY_EVAC">EMERGENCY_EVAC</option>
        </select>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setZoneFilter('ALL');
              setPresenceFilter('ALL');
              setStatusFilter('ALL');
              setSafetyView('ALL');
            }}
            className="text-xs font-medium text-[#71717A] hover:text-[#09090B] underline px-2"
          >
            Reset
          </button>
        )}
      </FilterBar>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8">
          <DataTable
            columns={columns}
            data={filtered}
            keyField="workerId"
            selectedKey={selectedWorker?.workerId}
            onRowClick={(w) => setSelectedWorkerId(w.workerId)}
          />
        </div>

        <div className="xl:col-span-4 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
            <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
              <HardHat className="h-4 w-4 text-[#09090B]" /> Recent RFID Checkpoint Scans
            </h2>
            <span className="text-[11px] font-mono text-[#71717A]">{rfidHistory.length} logs</span>
          </div>
          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {rfidHistory.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#71717A]">No RFID checkpoint events recorded yet.</div>
            ) : (
              rfidHistory.map((ev) => (
                <div
                  key={ev.eventId}
                  className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-[#09090B] truncate">{ev.workerName}</div>
                    <div className="text-[11px] text-[#71717A] truncate">
                      {ev.checkpointName} • <span className="font-mono">{ev.zoneId}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <div className="flex items-center justify-end gap-1">
                      <StatusBadge
                        status={ev.action === 'ENTRY' ? 'INSIDE_MINE' : ev.action === 'CHECKPOINT' ? 'CHECKPOINT' : 'OUTSIDE'}
                        label={ev.action}
                        size="xs"
                      />
                    </div>
                    <div className="text-[10px] font-mono text-[#71717A]">
                      {new Date(ev.timestamp).toLocaleTimeString()} · {ev.sourceType || 'SIMULATION'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      </>
      )}

      <DetailDrawer
        open={!!selectedWorker}
        onClose={() => setSelectedWorkerId(null)}
        title={selectedWorker?.name || ''}
        subtitle={`${selectedWorker?.workerId || ''} • ${selectedWorker?.designation || ''}`}
        badge={selectedWorker ? <StatusBadge status={selectedWorker.status} size="xs" /> : null}
      >
        {selectedWorker && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] space-y-2.5">
              <div className="flex justify-between">
                <span className="text-[#71717A]">Worker ID</span>
                <span className="font-mono font-semibold text-[#09090B]">{selectedWorker.workerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">RFID Card UID</span>
                <span className="font-mono text-[#09090B]">{selectedWorker.rfidUid}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Live Sector</span>
                <span className="font-mono font-semibold text-[#09090B]">
                  {selectedWorker.isInsideMine ? selectedWorker.currentZoneId || selectedWorker.assignedZoneId : 'Surface / Outside'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Assigned Zone (HR)</span>
                <span className="font-mono text-[#09090B]">{selectedWorker.assignedZoneId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Underground Shift Duration</span>
                <span className="font-mono text-[#09090B]">{getUndergroundDuration(selectedWorker, nowMs).text}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Last Checkpoint</span>
                <span className="text-[#09090B]">{selectedWorker.lastCheckpoint || 'Surface Portal'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A]">Last RFID Timestamp</span>
                <span className="font-mono text-[#09090B]">
                  {selectedWorker.lastScanTime ? new Date(selectedWorker.lastScanTime).toLocaleString() : '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A] flex items-center gap-1">
                  <Phone className="h-3 w-3" /> Contact Phone
                </span>
                <span className="font-mono text-[#09090B]">{selectedWorker.contactPhone || 'Redacted'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#71717A] flex items-center gap-1">
                  <ShieldAlert className="h-3 w-3" /> Emergency Contact
                </span>
                <span className="text-[#09090B]">{selectedWorker.emergencyContact || '—'}</span>
              </div>
            </div>

            {/* Live Environment in Worker's Sector */}
            {selectedZoneId && (
              <div className="p-4 rounded-lg border border-[#E4E4E7] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#09090B] flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5" /> Environment in {selectedZoneId}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-[#71717A] flex items-center gap-1">
                      <Fan className="h-3 w-3" /> {selectedZoneInfo?.fanSpeedPercent ?? 0}%
                    </span>
                    <StatusBadge status={selectedZoneInfo?.status || 'NORMAL'} size="xs" />
                  </div>
                </div>

                {selectedZoneAlerts.length > 0 && (
                  <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[11px]">
                    <strong>{selectedZoneAlerts.length} Open Alert(s):</strong> {selectedZoneAlerts[0].title}
                  </div>
                )}

                {selectedZoneSensors.length === 0 ? (
                  <div className="text-[11px] text-[#71717A]">No live telemetry probes mapped to {selectedZoneId}.</div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {selectedZoneSensors.map((s) => (
                      <div key={s.sensorId} className="p-2 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-[10px] text-[#71717A]">{s.category}</span>
                          <StatusBadge status={s.status} size="xs" />
                        </div>
                        <div className="font-mono font-semibold text-[#09090B]">
                          {s.latestValue} <span className="text-[10px] font-normal text-[#71717A]">{s.unit}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {allowRfid && (
              <div className="p-4 rounded-lg border border-[#E4E4E7] space-y-3">
                <div className="font-semibold text-[#09090B] flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> RFID Portal & Sector Checkpoint
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={transferZone}
                    onChange={(e) => setTransferZone(e.target.value)}
                    className="mono-input flex-1 px-2.5 py-2 text-xs"
                  >
                    {allowedZoneIds.map((id) => (
                      <option key={id} value={id}>
                        {id} ({zoneStatusMap[id]?.status || 'NORMAL'})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRfidScan(selectedWorker, 'CHECKPOINT', transferZone)}
                    className="mono-btn-secondary px-3 py-2 text-xs whitespace-nowrap"
                  >
                    Scan Checkpoint
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleRfidScan(selectedWorker, selectedWorker.isInsideMine ? 'EXIT' : 'ENTRY', transferZone)}
                  className="mono-btn-primary w-full py-2.5 text-xs"
                >
                  {selectedWorker.isInsideMine
                    ? `Record Portal Exit (${selectedWorker.currentZoneId || transferZone})`
                    : `Record Portal Entry (${transferZone})`}
                </button>
              </div>
            )}

            {allowEdit && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickStatusUpdate(selectedWorker, 'ON_BREAK')}
                  className="py-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] font-medium hover:bg-[#FEF3C7]"
                >
                  Mark On Break
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickStatusUpdate(selectedWorker, 'EMERGENCY_EVAC')}
                  className="py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] font-medium hover:bg-[#FEE2E2]"
                >
                  Flag EVAC
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleQuickStatusUpdate(selectedWorker, selectedWorker.isInsideMine ? 'INSIDE_MINE' : 'OUTSIDE')
                  }
                  className="py-2 rounded-lg border border-[#E4E4E7] bg-[#FAFAFA] text-[#09090B] font-medium hover:bg-[#F4F4F5]"
                >
                  Clear Flag
                </button>
              </div>
            )}

            {(workerDetail?.worker?.trainingRecords || selectedWorker.trainingRecords || []).length > 0 && (
              <div className="space-y-2">
                <div className="font-semibold text-[#09090B] flex items-center gap-1.5">
                  <Award className="h-3.5 w-3.5" /> Safety Certifications
                </div>
                <div className="space-y-1.5">
                  {(workerDetail?.worker?.trainingRecords || selectedWorker.trainingRecords || []).map((rec, i) => (
                    <div key={i} className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-[#09090B] flex items-center gap-1.5">
                          <CheckCircle2 className="h-3 w-3 text-[#15803D]" /> {rec.title}
                        </div>
                        <div className="text-[11px] text-[#71717A]">
                          Completed {rec.completedDate || '—'} · Expires {rec.expiresDate || '—'}
                        </div>
                      </div>
                      <StatusBadge status={rec.status || 'VALID'} size="xs" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="font-semibold text-[#09090B] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" /> Worker RFID Timeline
              </div>
              {loadingDetail ? (
                <DetailDrawerSkeleton />
              ) : (workerDetail?.rfidHistory || []).length === 0 ? (
                <div className="text-[#71717A] py-3">No checkpoint scans recorded for {selectedWorker.workerId}.</div>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {workerDetail.rfidHistory.map((ev) => (
                    <div key={ev.eventId || ev._id} className="p-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between">
                      <div>
                        <div className="font-medium text-[#09090B]">{ev.checkpointName}</div>
                        <div className="text-[11px] text-[#71717A]">
                          {ev.zoneId} · {new Date(ev.timestamp).toLocaleString()}
                        </div>
                      </div>
                      <StatusBadge
                        status={ev.action === 'ENTRY' ? 'INSIDE_MINE' : ev.action === 'CHECKPOINT' ? 'CHECKPOINT' : 'OUTSIDE'}
                        label={ev.action}
                        size="xs"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={!!deleteTargetId}
        title="Remove Worker Record"
        message={`Are you sure you want to remove worker ${deleteTargetId} from the registry?`}
        confirmLabel="Remove Worker"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
