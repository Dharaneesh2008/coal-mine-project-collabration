import React, { useState } from 'react';
import { AlertTriangle, ArrowUpRight, CheckCircle2, ShieldAlert, ShieldCheck, Info, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { canDeleteResolvedAlerts, canResolveAlerts } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DetailDrawer from '../components/DetailDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';

export default function AlertsPage() {
  const { user } = useAuth();
  const { alerts, refreshAll } = useMine();
  const allowResolve = canResolveAlerts(user?.role);
  const allowDeleteResolved = canDeleteResolvedAlerts(user?.role);
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [resolveConfirmId, setResolveConfirmId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [feedback, setFeedback] = useState('');

  const filtered = alerts.filter((a) => {
    if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false;
    if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
    if (zoneFilter !== 'ALL' && a.zoneId !== zoneFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        a.alertId.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.message.toLowerCase().includes(q) ||
        a.sensorId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAck = async (alertId) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      setFeedback(`Alert ${alertId} acknowledged.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to acknowledge alert.');
    }
  };

  const handleEscalate = async (alert) => {
    try {
      await api.post('/operations', {
        type: 'ESCALATION',
        title: `Field Escalation: ${alert.title}`,
        notes: `${user?.name || 'Supervisor'} escalated alert ${alert.alertId} in ${alert.zoneId}: ${alert.message}`,
        zoneId: alert.zoneId,
        priority: alert.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        targetRole: 'Safety Officer',
        relatedSensorId: alert.sensorId,
        relatedAlertId: alert.alertId,
      });
      setFeedback(`Escalated ${alert.alertId} to Safety Officer & Mine Administrator.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to escalate alert.');
    }
  };

  const confirmResolve = async () => {
    if (!resolveConfirmId) return;
    try {
      await api.post(`/alerts/${resolveConfirmId}/resolve`);
      setFeedback(`Alert ${resolveConfirmId} marked as resolved.`);
      if (selectedAlert?.alertId === resolveConfirmId) setSelectedAlert(null);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Resolve requires Safety Officer privilege.');
    } finally {
      setResolveConfirmId(null);
    }
  };

  const confirmDeleteAlert = async () => {
    if (!deleteConfirmId) return;
    try {
      await api.delete(`/alerts/${deleteConfirmId}`);
      setFeedback(`Removed resolved incident record ${deleteConfirmId}.`);
      if (selectedAlert?.alertId === deleteConfirmId) setSelectedAlert(null);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Could not remove alert record.');
    } finally {
      setDeleteConfirmId(null);
    }
  };

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL' && a.status !== 'RESOLVED').length;
  const warningCount = alerts.filter((a) => a.severity === 'WARNING' && a.status !== 'RESOLVED').length;
  const activeCount = alerts.filter((a) => a.status === 'ACTIVE').length;
  const resolvedCount = alerts.filter((a) => a.status === 'RESOLVED').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Alerts & Incidents"
        subtitle="Rule-based hazard detection log with acknowledgement workflow and safety response records"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Active Critical Alerts" value={criticalCount} subtitle="Immediate response" icon={ShieldAlert} tone={criticalCount > 0 ? 'critical' : 'success'} />
        <MetricCard title="Active Warnings" value={warningCount} subtitle="Elevated hazard state" icon={AlertTriangle} tone={warningCount > 0 ? 'warning' : 'neutral'} />
        <MetricCard title="Unacknowledged Active" value={activeCount} subtitle="Awaiting operator ack" icon={Info} tone={activeCount > 0 ? 'warning' : 'info'} />
        <MetricCard title="Resolved Incidents" value={resolvedCount} subtitle="Closed & logged" icon={ShieldCheck} tone="success" />
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] text-xs text-[#0F172A] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-[#64748B] hover:text-[#0F172A] ml-4">✕</button>
        </div>
      )}

      <FilterBar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search alert ID, sensor ID, or incident details..." />
        <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Severities</option>
          <option value="CRITICAL">Critical</option>
          <option value="WARNING">Warning</option>
          <option value="NORMAL">Informational / Normal</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="ACKNOWLEDGED">Acknowledged</option>
          <option value="RESOLVED">Resolved</option>
        </select>
        <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Zones</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
      </FilterBar>

      <div className="space-y-3">
        {filtered.map((a) => (
          <div
            key={a.alertId}
            onClick={() => setSelectedAlert(a)}
            className={`mono-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-[#EFF6FF]/40 transition-colors border-l-4 ${
              a.severity === 'CRITICAL' ? 'border-l-[#DC2626]' : 'border-l-[#D97706]'
            }`}
          >
            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono text-[#0F172A] font-semibold">{a.alertId}</span>
                <StatusBadge status={a.severity} size="xs" />
                <StatusBadge status={a.status} size="xs" />
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[#64748B]">
                  {a.zoneId} • {a.sensorId}
                </span>
                <span className="text-[11px] font-mono text-[#64748B]">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <AlertTriangle className={`h-4 w-4 shrink-0 ${a.severity === 'CRITICAL' ? 'text-[#DC2626]' : 'text-[#D97706]'}`} />
                <span className="truncate">{a.title}</span>
              </h3>
              <p className="text-xs text-[#64748B]">{a.message}</p>
              <div className="text-xs text-[#64748B]">
                Auto-Safety Action: <strong className="text-[#0F172A]">{a.autoActionTaken}</strong>
                {a.acknowledgedBy && ` • Ack by ${a.acknowledgedBy}`}
                {a.resolvedBy && ` • Resolved by ${a.resolvedBy}`}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
              {a.status === 'ACTIVE' && (
                <button
                  onClick={() => handleAck(a.alertId)}
                  className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Acknowledge
                </button>
              )}
              {a.status === 'RESOLVED' && allowDeleteResolved && (
                <button
                  onClick={() => setDeleteConfirmId(a.alertId)}
                  className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
                  title="Remove resolved incident"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              {a.status !== 'RESOLVED' && (
                allowResolve ? (
                  <button
                    onClick={() => setResolveConfirmId(a.alertId)}
                    className="mono-btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Resolve
                  </button>
                ) : (
                  <button
                    onClick={() => handleEscalate(a)}
                    className="mono-btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" /> Escalate
                  </button>
                )
              )}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <EmptyState
            title="No incidents match current filters"
            description="Adjust severity, status, or zone filters to inspect archived incidents."
          />
        )}
      </div>

      <DetailDrawer
        open={!!selectedAlert}
        onClose={() => setSelectedAlert(null)}
        title={selectedAlert?.title || ''}
        subtitle={`${selectedAlert?.alertId} • ${selectedAlert?.zoneId}`}
        badge={selectedAlert ? <StatusBadge status={selectedAlert.severity} size="xs" /> : null}
      >
        {selectedAlert && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Status</span>
                <StatusBadge status={selectedAlert.status} size="xs" />
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Sensor Node</span>
                <span className="font-mono text-[#0F172A] font-medium">{selectedAlert.sensorId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Trigger Reading</span>
                <span className="font-mono text-[#0F172A]">
                  {selectedAlert.triggerValue ?? '—'} {selectedAlert.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Timestamp</span>
                <span className="font-mono text-[#64748B]">
                  {new Date(selectedAlert.createdAt).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <div className="text-[11px] font-semibold text-[#64748B] uppercase">Recommended Response</div>
              <p className="text-[#0F172A] leading-relaxed">{selectedAlert.recommendedResponse}</p>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
              <div className="text-[11px] font-semibold text-[#64748B] uppercase">Automated Engine Log</div>
              <p className="text-[#0F172A]">{selectedAlert.autoActionTaken}</p>
            </div>

            <div className="flex gap-2">
              {selectedAlert.status === 'ACTIVE' && (
                <button onClick={() => handleAck(selectedAlert.alertId)} className="mono-btn-secondary flex-1 py-2 text-xs">
                  Acknowledge
                </button>
              )}
              {selectedAlert.status !== 'RESOLVED' && (
                allowResolve ? (
                  <button onClick={() => setResolveConfirmId(selectedAlert.alertId)} className="mono-btn-primary flex-1 py-2 text-xs">
                    Mark Resolved
                  </button>
                ) : (
                  <button onClick={() => handleEscalate(selectedAlert)} className="mono-btn-primary flex-1 py-2 text-xs">
                    Escalate to Safety Officer
                  </button>
                )
              )}
            </div>
          </div>
        )}
      </DetailDrawer>

      <ConfirmDialog
        open={!!resolveConfirmId}
        title="Resolve Incident"
        message={`Confirm resolving alert ${resolveConfirmId}? Make sure zone atmospheric readings have returned to normal levels.`}
        confirmLabel="Confirm Resolve"
        tone="primary"
        onConfirm={confirmResolve}
        onCancel={() => setResolveConfirmId(null)}
      />

      <ConfirmDialog
        open={!!deleteConfirmId}
        title="Remove Resolved Incident"
        message={`Purge closed incident record ${deleteConfirmId} from safety queue?`}
        confirmText="Remove Record"
        danger
        onConfirm={confirmDeleteAlert}
        onCancel={() => setDeleteConfirmId(null)}
      />
    </div>
  );
}
