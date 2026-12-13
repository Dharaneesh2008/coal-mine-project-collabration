import React, { useEffect, useState } from 'react';
import { HardHat, Plus, QrCode, Trash2, Edit2, Info, Users, UserCheck, UserX, AlertTriangle, X } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DataTable from '../components/DataTable';
import DetailDrawer from '../components/DetailDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';

export default function WorkersPage() {
  const { user } = useAuth();
  const { workers, refreshAll } = useMine();
  const allowCreate = hasPerm(user, 'workers', 'create');
  const allowEdit = hasPerm(user, 'workers', 'edit');
  const allowDelete = hasPerm(user, 'workers', 'delete');
  const allowRfid = hasPerm(user, 'workers', 'edit');
  const [search, setSearch] = useState('');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [presenceFilter, setPresenceFilter] = useState('ALL');
  const [rfidHistory, setRfidHistory] = useState([]);
  const [selectedWorker, setSelectedWorker] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [form, setForm] = useState({
    workerId: '',
    name: '',
    rfidUid: '',
    designation: 'Mine Technician',
    assignedZoneId: 'ZONE-A',
    contactPhone: '',
  });
  const [feedback, setFeedback] = useState('');

  const loadRfidHistory = () => {
    api.get('/rfid/history?limit=25').then(({ data }) => setRfidHistory(data.events || [])).catch(() => {});
  };

  useEffect(() => {
    loadRfidHistory();
  }, [workers]);

  const filtered = workers.filter((w) => {
    if (zoneFilter !== 'ALL' && (w.currentZoneId || w.assignedZoneId) !== zoneFilter) return false;
    if (presenceFilter === 'INSIDE' && !w.isInsideMine) return false;
    if (presenceFilter === 'OUTSIDE' && w.isInsideMine) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        w.workerId.toLowerCase().includes(q) ||
        w.name.toLowerCase().includes(q) ||
        w.rfidUid.toLowerCase().includes(q) ||
        w.designation.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSaveWorker = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      if (editingId) {
        await api.put(`/workers/${editingId}`, form);
        setFeedback(`Updated worker ${editingId}.`);
      } else {
        await api.post('/workers', form);
        setFeedback(`Registered worker ${form.workerId}.`);
      }
      setShowForm(false);
      setEditingId(null);
      setForm({ workerId: '', name: '', rfidUid: '', designation: 'Mine Technician', assignedZoneId: 'ZONE-A', contactPhone: '' });
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to save worker.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await api.delete(`/workers/${deleteTargetId}`);
      setFeedback(`Removed worker ${deleteTargetId}.`);
      if (selectedWorker?.workerId === deleteTargetId) setSelectedWorker(null);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Delete requires Super Admin or Mine Administrator.');
    } finally {
      setDeleteTargetId(null);
    }
  };

  const handleRfidScan = async (worker, action) => {
    const targetZone = worker.currentZoneId || worker.assignedZoneId;
    try {
      await api.post('/rfid/scan', { rfidUid: worker.rfidUid, zoneId: targetZone, action });
      setFeedback(`RFID ${action} recorded for ${worker.name} at ${targetZone}.`);
      loadRfidHistory();
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'RFID simulation failed.');
    }
  };

  const insideCount = workers.filter((w) => w.isInsideMine).length;
  const outsideCount = workers.length - insideCount;
  const attentionCount = workers.filter((w) => w.status === 'WARNING' || w.status === 'CRITICAL').length;

  const columns = [
    {
      key: 'workerId',
      header: 'Worker ID',
      render: (w) => <span className="font-mono font-semibold text-[#0F172A]">{w.workerId}</span>,
    },
    {
      key: 'name',
      header: 'Name & Role',
      render: (w) => (
        <div>
          <div className="font-medium text-[#0F172A]">{w.name}</div>
          <div className="text-[11px] text-[#64748B]">{w.designation}</div>
        </div>
      ),
    },
    {
      key: 'currentZoneId',
      header: 'Current Zone',
      render: (w) => (
        <span className="font-mono font-semibold text-[#0F172A]">
          {w.isInsideMine ? w.currentZoneId || w.assignedZoneId : 'OUTSIDE'}
        </span>
      ),
    },
    {
      key: 'assignedZoneId',
      header: 'Assigned (HR)',
      render: (w) => <span className="font-mono text-[#64748B]">{w.assignedZoneId}</span>,
    },
    {
      key: 'lastCheckpoint',
      header: 'RFID Checkpoint',
      render: (w) => (
        <div>
          <div className="text-[#0F172A]">{w.lastCheckpoint || 'Portal Main'}</div>
          <div className="text-[11px] font-mono text-[#64748B]">{w.rfidUid}</div>
        </div>
      ),
    },
    {
      key: 'lastScanTime',
      header: 'Last Seen',
      render: (w) => {
        const ts = w.lastScanTime || w.lastCheckInTime;
        return (
          <span className="font-mono text-xs text-[#64748B]">
            {ts ? new Date(ts).toLocaleTimeString() : '—'}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Safety Status',
      render: (w) => <StatusBadge status={w.status} size="xs" />,
    },
    {
      key: 'actions',
      header: allowRfid ? 'RFID & HR Actions' : 'HR Actions',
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
              onClick={() => {
                setEditingId(w.workerId);
                setForm({
                  workerId: w.workerId,
                  name: w.name,
                  rfidUid: w.rfidUid,
                  designation: w.designation,
                  assignedZoneId: w.assignedZoneId,
                  contactPhone: w.contactPhone,
                });
                setShowForm(true);
              }}
              className="p-1.5 rounded-md bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] text-[#09090B]"
              title="Edit worker"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
          {allowDelete && (
            <button
              onClick={() => setDeleteTargetId(w.workerId)}
              className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
              title="Delete worker"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Worker Monitoring"
        subtitle="Discrete RC522 RFID checkpoint entry/exit logs and personnel safety registry"
        actions={
          allowCreate && (
            <button
              onClick={() => {
                setEditingId(null);
                setShowForm(true);
              }}
              className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" /> Register Worker
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Total Registered Workers" value={workers.length} subtitle="Personnel registry" icon={Users} tone="info" />
        <MetricCard title="Workers Underground" value={insideCount} subtitle="Checked in at portals" icon={UserCheck} tone="success" />
        <MetricCard title="Workers Outside" value={outsideCount} subtitle="Surface / Off-shift" icon={UserX} tone="cyan" />
        <MetricCard title="Requiring Attention" value={attentionCount} subtitle="Located in warning/critical zones" icon={AlertTriangle} tone={attentionCount > 0 ? 'warning' : 'neutral'} />
      </div>

      <div className="px-4 py-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#27272A] flex items-center gap-2">
        <Info className="h-4 w-4 shrink-0 text-[#09090B]" />
        <span>
          RFID checkpoints record discrete portal entry and exit scans per mine sector.
        </span>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-white border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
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
                <label className="block text-xs text-[#64748B] mb-1">Worker ID</label>
                <input required disabled={!!editingId} value={form.workerId} onChange={(e) => setForm({ ...form, workerId: e.target.value })} placeholder="WRK-121" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Full Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full Name" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">RFID Card UID</label>
                <input required value={form.rfidUid} onChange={(e) => setForm({ ...form, rfidUid: e.target.value })} placeholder="RF-1021-X1" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Designation</label>
                <input required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="Mine Technician" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Assigned Zone</label>
                <select value={form.assignedZoneId} onChange={(e) => setForm({ ...form, assignedZoneId: e.target.value })} className="mono-input w-full px-3 py-2 text-xs">
                  <option value="ZONE-A">ZONE-A</option>
                  <option value="ZONE-B">ZONE-B</option>
                  <option value="ZONE-C">ZONE-C</option>
                  <option value="ZONE-D">ZONE-D</option>
                  <option value="ZONE-E">ZONE-E</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Contact Phone</label>
                <input required value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="+91-98..." className="mono-input w-full px-3 py-2 text-xs" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
              <button type="button" onClick={() => setShowForm(false)} className="mono-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">
                {editingId ? 'Save Changes' : 'Create Worker'}
              </button>
            </div>
          </form>
        </div>
      )}

      <FilterBar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search worker ID, name, RFID UID, or role..." />
        <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Zones</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
        <select value={presenceFilter} onChange={(e) => setPresenceFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Presence ({workers.length})</option>
          <option value="INSIDE">Inside Mine ({insideCount})</option>
          <option value="OUTSIDE">Outside ({outsideCount})</option>
        </select>
      </FilterBar>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8">
          <DataTable columns={columns} data={filtered} keyField="workerId" selectedKey={selectedWorker?.workerId} onRowClick={(w) => setSelectedWorker(w)} />
        </div>

        <div className="xl:col-span-4 mono-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            <HardHat className="h-4 w-4 text-[#0891B2]" /> Recent RFID Checkpoint Scans
          </h2>
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {rfidHistory.map((ev) => (
              <div key={ev.eventId} className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[#0F172A] truncate">{ev.workerName}</div>
                  <div className="text-[11px] text-[#64748B] truncate">{ev.checkpointName} • {ev.zoneId}</div>
                </div>
                <div className="text-right shrink-0">
                  <span className="px-2 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] font-mono text-[10px] text-[#09090B] font-medium">
                    {ev.action}
                  </span>
                  <div className="text-[10px] font-mono text-[#64748B] mt-1">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <DetailDrawer
        open={!!selectedWorker}
        onClose={() => setSelectedWorker(null)}
        title={selectedWorker?.name || ''}
        subtitle={`${selectedWorker?.workerId} • ${selectedWorker?.designation}`}
        badge={selectedWorker ? <StatusBadge status={selectedWorker.status} size="xs" /> : null}
      >
        {selectedWorker && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Worker ID</span>
                <span className="font-mono font-semibold text-[#0F172A]">{selectedWorker.workerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">RFID Card UID</span>
                <span className="font-mono text-[#0F172A]">{selectedWorker.rfidUid}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Current Zone</span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {selectedWorker.isInsideMine ? selectedWorker.currentZoneId || selectedWorker.assignedZoneId : 'Surface / Outside'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Assigned Zone (HR)</span>
                <span className="font-mono text-[#0F172A]">{selectedWorker.assignedZoneId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Last Checkpoint</span>
                <span className="text-[#0F172A]">{selectedWorker.lastCheckpoint}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Mine Presence</span>
                <span className={selectedWorker.isInsideMine ? 'text-[#16A34A] font-semibold' : 'text-[#64748B]'}>
                  {selectedWorker.isInsideMine ? 'CHECKED IN (UNDERGROUND)' : 'OUTSIDE'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Contact Phone</span>
                <span className="font-mono text-[#0F172A]">{selectedWorker.contactPhone || '—'}</span>
              </div>
            </div>

            {allowRfid && (
              <button
                onClick={() => handleRfidScan(selectedWorker, selectedWorker.isInsideMine ? 'EXIT' : 'ENTRY')}
                className="mono-btn-primary w-full py-2.5 text-xs"
              >
                Simulate RFID {selectedWorker.isInsideMine ? 'Check Out (Exit)' : 'Check In (Entry)'}
              </button>
            )}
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
