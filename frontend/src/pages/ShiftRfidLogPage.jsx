import React, { useEffect, useState } from 'react';
import { QrCode, RefreshCw, X } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import PageHeader from '../components/PageHeader';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DataTable from '../components/DataTable';
import { TableSkeleton } from '../components/Skeletons';

export default function ShiftRfidLogPage() {
  const { workers, zones, refreshAll } = useMine();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [scanWorkerId, setScanWorkerId] = useState('');
  const [scanZoneId, setScanZoneId] = useState('ZONE-A');
  const [scanAction, setScanAction] = useState('ENTRY');
  const [feedback, setFeedback] = useState('');

  const loadHistory = () => {
    setLoading(true);
    const params = new URLSearchParams({ limit: '50' });
    if (zoneFilter !== 'ALL') params.set('zoneId', zoneFilter);
    if (actionFilter !== 'ALL') params.set('action', actionFilter);
    api
      .get(`/rfid/history?${params.toString()}`)
      .then(({ data }) => setEvents(data.events || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadHistory();
  }, [zoneFilter, actionFilter, workers]);

  useEffect(() => {
    if (!scanWorkerId && workers.length > 0) {
      setScanWorkerId(workers[0].workerId);
    }
  }, [workers, scanWorkerId]);

  const handleDispatchScan = async (e) => {
    e.preventDefault();
    if (!scanWorkerId) return;
    setFeedback('');
    try {
      const { data } = await api.post('/rfid/scan', {
        workerId: scanWorkerId,
        zoneId: scanZoneId,
        action: scanAction,
      });
      setFeedback(`Logged RFID ${scanAction} for ${data.worker.name} at ${scanZoneId}.`);
      loadHistory();
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'RFID checkpoint dispatch failed.');
    }
  };

  const filtered = events.filter((ev) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      ev.workerId?.toLowerCase().includes(q) ||
      ev.workerName?.toLowerCase().includes(q) ||
      ev.rfidUid?.toLowerCase().includes(q) ||
      ev.checkpointName?.toLowerCase().includes(q)
    );
  });

  const columns = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (r) => <span className="font-mono text-xs text-[#64748B]">{new Date(r.timestamp).toLocaleString()}</span>,
    },
    {
      key: 'workerId',
      header: 'Crew Member',
      render: (r) => (
        <div>
          <span className="font-mono font-semibold text-[#0F172A] mr-2">{r.workerId}</span>
          <span className="text-xs font-medium text-[#0F172A]">{r.workerName}</span>
        </div>
      ),
    },
    {
      key: 'rfidUid',
      header: 'RFID Tag',
      render: (r) => <span className="font-mono text-xs text-[#475569]">{r.rfidUid}</span>,
    },
    {
      key: 'zoneId',
      header: 'Sector & Portal',
      render: (r) => (
        <div>
          <span className="font-mono font-semibold text-[#2563EB] mr-2">{r.zoneId}</span>
          <span className="text-xs text-[#475569]">{r.checkpointName}</span>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Gate Event',
      align: 'right',
      render: (r) => (
        <span
          className={`px-2 py-0.5 rounded font-mono text-[11px] font-semibold border ${
            r.action === 'ENTRY'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
              : 'bg-[#F8FAFC] border-[#CBD5E1] text-[#475569]'
          }`}
        >
          {r.action}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="RFID Portal Gate Log"
        subtitle="Dispatch underground shift portal check-ins/check-outs and inspect discrete RC522 gate scans"
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border bg-[#18181B] text-white border-[#18181B] text-xs font-mono font-semibold">
            RFID GATE CONTROL
          </span>
        }
        actions={
          <button onClick={loadHistory} className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Gate Log
          </button>
        }
      />

      {feedback && (
        <div className="p-3.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Manual Gate Checkpoint Scan */}
      <form onSubmit={handleDispatchScan} className="mono-card p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
          <QrCode className="h-4 w-4 text-[#09090B]" /> Record Portal RFID Scan
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={scanWorkerId}
            onChange={(e) => setScanWorkerId(e.target.value)}
            className="mono-input px-3 py-2 text-xs"
          >
            {workers.map((w) => (
              <option key={w.workerId} value={w.workerId}>
                {w.workerId} — {w.name} ({w.isInsideMine ? 'Inside' : 'Surface'})
              </option>
            ))}
          </select>
          <select
            value={scanZoneId}
            onChange={(e) => setScanZoneId(e.target.value)}
            className="mono-input px-3 py-2 text-xs font-mono"
          >
            {(zones.length > 0 ? zones : [{ zoneId: 'ZONE-A' }, { zoneId: 'ZONE-B' }, { zoneId: 'ZONE-C' }, { zoneId: 'ZONE-D' }, { zoneId: 'ZONE-E' }]).map((z) => (
              <option key={z.zoneId} value={z.zoneId}>
                {z.zoneId}
              </option>
            ))}
          </select>
          <select
            value={scanAction}
            onChange={(e) => setScanAction(e.target.value)}
            className="mono-input px-3 py-2 text-xs font-mono"
          >
            <option value="ENTRY">ENTRY (Enter Mine)</option>
            <option value="EXIT">EXIT (Leave Mine)</option>
          </select>
          <button type="submit" className="mono-btn-primary px-4 py-2 text-xs font-semibold">
            Dispatch RFID Scan
          </button>
        </div>
      </form>

      <FilterBar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search crew ID, name, RFID tag, or portal..." />
        <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="mono-input px-3 py-2 text-xs font-mono">
          <option value="ALL">All Mine Sectors</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
        <select value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="mono-input px-3 py-2 text-xs font-mono">
          <option value="ALL">All Actions</option>
          <option value="ENTRY">ENTRY Only</option>
          <option value="EXIT">EXIT Only</option>
        </select>
      </FilterBar>

      {loading && events.length === 0 ? (
        <TableSkeleton rows={7} cols={5} />
      ) : (
        <DataTable columns={columns} data={filtered} keyField="eventId" />
      )}
    </div>
  );
}
