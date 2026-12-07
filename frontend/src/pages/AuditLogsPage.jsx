import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw, ScrollText, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from '../contexts/AuthContext';
import { hasPerm, MODULES, ROLES } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';

const STATUS_BADGE = {
  SUCCESS: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  FAILURE: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  WARNING: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
};

export default function AuditLogsPage() {
  const { user } = useAuth();
  const canExport = hasPerm(user, 'auditLogs', 'export');

  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 30, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: 30 };
      if (search.trim()) params.search = search.trim();
      if (moduleFilter !== 'ALL') params.module = moduleFilter;
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (roleFilter !== 'ALL') params.role = roleFilter;
      if (fromDate) params.from = fromDate;
      if (toDate) params.to = toDate;

      const { data } = await api.get('/audit-logs', { params });
      setLogs(data.logs || []);
      setPagination(data.pagination || { page: 1, limit: 30, total: (data.logs || []).length, totalPages: 1 });
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [page, search, moduleFilter, statusFilter, roleFilter, fromDate, toDate]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onNewAudit = (entry) => {
      if (!entry || page !== 1) return;
      if (moduleFilter !== 'ALL' && entry.module !== moduleFilter) return;
      if (statusFilter !== 'ALL' && entry.status !== statusFilter) return;
      if (roleFilter !== 'ALL' && entry.role !== roleFilter) return;
      setLogs((prev) => [entry, ...prev.filter((x) => x.auditId !== entry.auditId)].slice(0, 30));
      setPagination((prev) => ({ ...prev, total: (prev.total || 0) + 1 }));
    };
    socket.on('audit:new', onNewAudit);
    return () => socket.off('audit:new', onNewAudit);
  }, [page, moduleFilter, statusFilter, roleFilter]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const token = localStorage.getItem('minetwin_token');
      const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const res = await fetch(`${base}/audit-logs/export`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'minetwin-audit-logs.csv';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const resetFilters = () => {
    setSearch('');
    setModuleFilter('ALL');
    setStatusFilter('ALL');
    setRoleFilter('ALL');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const successCount = logs.filter((l) => l.status === 'SUCCESS').length;
  const failureCount = logs.filter((l) => l.status === 'FAILURE').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Security & Activity Audit Logs"
        subtitle="Immutable compliance ledger tracking logins, RBAC changes, zone operations, exports, and denied requests"
        actions={
          <div className="flex items-center gap-2">
            <button onClick={fetchLogs} className="mono-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            {canExport && (
              <button
                onClick={handleExport}
                disabled={exporting}
                className="mono-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Exporting...' : 'Export CSV'}
              </button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          title="Total Recorded Events"
          value={pagination.total}
          subtitle={`Page ${pagination.page} of ${pagination.totalPages}`}
          icon={ScrollText}
          tone="neutral"
        />
        <MetricCard
          title="Authorized Actions (Page)"
          value={successCount}
          subtitle="Permitted & audited API operations"
          icon={ShieldCheck}
          tone="success"
        />
        <MetricCard
          title="Denied / Failed Events (Page)"
          value={failureCount}
          subtitle="Blocked 403/401 security attempts"
          icon={ShieldAlert}
          tone={failureCount > 0 ? 'critical' : 'neutral'}
        />
      </div>

      <FilterBar>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search username, action, record ID, details..."
            className="mono-input w-full pl-9 pr-3 py-2 text-xs"
          />
        </div>
        <select
          value={moduleFilter}
          onChange={(e) => {
            setModuleFilter(e.target.value);
            setPage(1);
          }}
          className="mono-input px-3 py-2 text-xs"
        >
          <option value="ALL">All Modules</option>
          <option value="auth">auth</option>
          {MODULES.map((m) => (
            <option key={m.key} value={m.key}>
              {m.label} ({m.key})
            </option>
          ))}
        </select>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="mono-input px-3 py-2 text-xs"
        >
          <option value="ALL">All Roles</option>
          {Object.values(ROLES).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="mono-input px-3 py-2 text-xs"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="FAILURE">FAILURE</option>
          <option value="WARNING">WARNING</option>
        </select>
        <input
          type="date"
          value={fromDate}
          onChange={(e) => {
            setFromDate(e.target.value);
            setPage(1);
          }}
          className="mono-input px-2.5 py-2 text-xs"
          title="From Date"
        />
        <input
          type="date"
          value={toDate}
          onChange={(e) => {
            setToDate(e.target.value);
            setPage(1);
          }}
          className="mono-input px-2.5 py-2 text-xs"
          title="To Date"
        />
        <button onClick={resetFilters} className="mono-btn-subtle px-3 py-2 text-xs">
          Reset
        </button>
      </FilterBar>

      <div className="mono-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#FAFAFA] text-[#52525B] border-b border-[#E4E4E7]">
              <tr>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Timestamp</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Actor</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Role</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Action</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Module</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Record</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Details</th>
                <th className="px-4 py-3 font-semibold uppercase tracking-wider text-[11px]">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#71717A]">
                    Loading security audit ledger...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#71717A]">
                    No audit entries match your current filter.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry._id || entry.auditId} className="hover:bg-[#FAFAFA] transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-[#52525B]">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-medium text-[#09090B] whitespace-nowrap">
                      {entry.username}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex px-2 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#18181B] font-medium text-[11px]">
                        {entry.role}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#09090B] whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#52525B] whitespace-nowrap">{entry.module}</td>
                    <td className="px-4 py-3 font-mono text-[#52525B] whitespace-nowrap">
                      {entry.recordId || '—'}
                    </td>
                    <td className="px-4 py-3 text-[#3F3F46] max-w-md truncate" title={entry.details}>
                      {entry.details || '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${
                          STATUS_BADGE[entry.status] || 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]'
                        }`}
                      >
                        {entry.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 bg-[#FAFAFA] border-t border-[#E4E4E7] flex items-center justify-between text-xs text-[#52525B]">
          <span>
            Showing page <strong className="text-[#09090B]">{pagination.page}</strong> of{' '}
            <strong className="text-[#09090B]">{pagination.totalPages}</strong> ({pagination.total} entries)
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="mono-btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="mono-btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
