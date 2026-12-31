import React, { useEffect, useState } from 'react';
import { Database, Download } from 'lucide-react';
import api from '../services/api';
import PageHeader from '../components/PageHeader';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import { TableSkeleton } from '../components/Skeletons';

export default function HistoryPage() {
  const [readings, setReadings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [zoneId, setZoneId] = useState('ALL');
  const [sort, setSort] = useState('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: '25', sort, category, zoneId, search });
    api
      .get(`/sensors/history?${params.toString()}`)
      .then(({ data }) => {
        setReadings(data.readings || []);
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, sort, category, zoneId, search]);

  const exportCsv = async () => {
    const token = localStorage.getItem('minetwin_token');
    const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const res = await fetch(`${base}/reports/export?type=readings&zoneId=${zoneId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'minetwin-sensor-history.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (r) => <span className="font-mono text-xs text-[#64748B]">{new Date(r.timestamp).toLocaleString()}</span>,
    },
    {
      key: 'sensorId',
      header: 'Sensor ID',
      render: (r) => <span className="font-mono font-semibold text-[#0F172A]">{r.sensorId}</span>,
    },
    { key: 'zoneId', header: 'Zone', render: (r) => <span className="font-mono">{r.zoneId}</span> },
    { key: 'category', header: 'Category' },
    {
      key: 'value',
      header: 'Calibrated Value',
      render: (r) => (
        <span className="font-mono font-semibold text-[#0F172A]">
          {r.value} {r.unit}
        </span>
      ),
    },
    { key: 'rawAdc', header: 'Raw ADC', render: (r) => <span className="font-mono text-[#64748B]">{r.rawAdc}</span> },
    {
      key: 'sourceType',
      header: 'Source / Device',
      render: (r) => (
        <span className="font-mono text-xs text-[#64748B]">
          {r.sourceType} ({r.deviceId})
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (r) => <StatusBadge status={r.status} size="xs" />,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Historical Data"
        subtitle={`Time-indexed MongoDB sensor logs (${pagination.total} stored demonstration records)`}
        actions={
          <button onClick={exportCsv} className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        }
      />

      <FilterBar>
        <SearchBar
          value={search}
          onChange={(v) => {
            setPage(1);
            setSearch(v);
          }}
          placeholder="Filter by sensor ID, zone, or device ID..."
        />
        <select
          value={category}
          onChange={(e) => {
            setPage(1);
            setCategory(e.target.value);
          }}
          className="mono-input px-3 py-2 text-xs"
        >
          <option value="ALL">All Categories</option>
          <option value="METHANE">Methane</option>
          <option value="CO">Carbon Monoxide</option>
          <option value="TEMPERATURE">Temperature</option>
          <option value="HUMIDITY">Humidity</option>
          <option value="DUST">Dust</option>
        </select>
        <select
          value={zoneId}
          onChange={(e) => {
            setPage(1);
            setZoneId(e.target.value);
          }}
          className="mono-input px-3 py-2 text-xs"
        >
          <option value="ALL">All Zones</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="desc">Newest First</option>
          <option value="asc">Oldest First</option>
        </select>
      </FilterBar>

      {loading && readings.length === 0 ? (
        <TableSkeleton rows={8} cols={7} />
      ) : (
        <DataTable columns={columns} data={readings} keyField="_id" />
      )}

      <div className="mono-card px-4 py-3 flex items-center justify-between text-xs text-[#64748B]">
        <span className="flex items-center gap-2">
          <Database className="h-3.5 w-3.5 text-[#2563EB]" />
          Page <strong className="text-[#0F172A] font-mono">{pagination.page}</strong> of{' '}
          <strong className="text-[#0F172A] font-mono">{pagination.totalPages || 1}</strong>
        </span>
        <div className="flex gap-2">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="mono-btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
          >
            Previous
          </button>
          <button
            disabled={page >= (pagination.totalPages || 1)}
            onClick={() => setPage((p) => p + 1)}
            className="mono-btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
