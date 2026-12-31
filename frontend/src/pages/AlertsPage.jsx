import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Info, Plus, ShieldAlert, ShieldCheck, Trash2, X } from 'lucide-react';
import { alertSlideIn, DURATION, EASE, modalOverlay, modalPanel, tapScale } from '../utils/motion';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { getAllowedZones, hasPerm, isZoneRestricted } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DetailDrawer from '../components/DetailDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import EmptyState from '../components/EmptyState';
import { FilterBarSkeleton, MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';

export default function AlertsPage() {
  const { user } = useAuth();
  const { alerts, initialLoading, refreshAll } = useMine();
  const allowCreate = hasPerm(user, 'alerts', 'create');
  const allowAck = hasPerm(user, 'alerts', 'edit');
  const allowResolve = hasPerm(user, 'alerts', 'approve');
  const allowDeleteAlerts = hasPerm(user, 'alerts', 'delete');
  const allowedZones = isZoneRestricted(user) ? getAllowedZones(user) : ['ZONE-A', 'ZONE-B', 'ZONE-C', 'ZONE-D', 'ZONE-E'];
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [selectedAlert, setSelectedAlert] = useState(null);
  const [resolveConfirmId, setResolveConfirmId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportForm, setReportForm] = useState({
    title: '',
    severity: 'WARNING',
    category: 'SAFETY',
    zoneId: allowedZones[0] || 'ZONE-A',
    message: '',
  });
  const [feedback, setFeedback] = useState('');

  const handleSubmitIncident = async (e) => {
    e.preventDefault();
    try {
      await api.post('/alerts/report', reportForm);
      setFeedback(`Submitted incident report in ${reportForm.zoneId}.`);
      setReportForm({
        title: '',
        severity: 'WARNING',
        category: 'SAFETY',
        zoneId: allowedZones[0] || 'ZONE-A',
        message: '',
      });
      setShowReportModal(false);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Could not report incident.');
    }
  };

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
        subtitle="Rule-based hazard detection log with permission-enforced triage and resolution workflow"
        actions={
          allowCreate && (
            <button onClick={() => setShowReportModal(true)} className="mono-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" /> Report Incident / Hazard
            </button>
          )
        }
      />

      {initialLoading && alerts.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <FilterBarSkeleton controls={3} />
          <TableSkeleton rows={6} cols={5} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Active Critical Alerts" value={criticalCount} subtitle="Immediate response" icon={ShieldAlert} tone={criticalCount > 0 ? 'critical' : 'success'} />
        <MetricCard title="Active Warnings" value={warningCount} subtitle="Elevated hazard state" icon={AlertTriangle} tone={warningCount > 0 ? 'warning' : 'neutral'} />
        <MetricCard title="Unacknowledged Active" value={activeCount} subtitle="Awaiting operator ack" icon={Info} tone={activeCount > 0 ? 'warning' : 'info'} />
        <MetricCard title="Resolved Incidents" value={resolvedCount} subtitle="Closed & logged" icon={ShieldCheck} tone="success" />
      </div>

      <AnimatePresence>
        {feedback && (
          <motion.div
            variants={alertSlideIn}
            initial="initial"
            animate="animate"
            exit="exit"
            className="p-3 rounded-lg bg-white border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between shadow-sm"
          >
            <span>{feedback}</span>
            <button onClick={() => setFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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
        <AnimatePresence initial={false}>
          {filtered.map((a, idx) => {
            const isCritUnack = a.severity === 'CRITICAL' && a.status === 'ACTIVE';
            return (
              <motion.div
                key={a.alertId}
                variants={alertSlideIn}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={{ duration: DURATION.normal, delay: Math.min(idx, 8) * 0.02, ease: EASE.standard }}
                onClick={() => setSelectedAlert(a)}
                className={`mono-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:bg-[#FAFAFA] transition-colors border-l-4 ${
                  a.severity === 'CRITICAL' ? 'border-l-[#DC2626]' : 'border-l-[#D97706]'
                } ${isCritUnack ? 'ring-1 ring-[#DC2626]/30' : ''}`}
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono text-[#0F172A] font-semibold">{a.alertId}</span>
                    <StatusBadge status={a.severity} size="xs" />
                    <StatusBadge status={a.status} size="xs" />
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#52525B]">
                      {a.zoneId} • {a.sensorId}
                    </span>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      {new Date(a.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 ${
                        a.severity === 'CRITICAL'
                          ? `text-[#DC2626] ${isCritUnack ? 'sm-pulse-safe' : ''}`
                          : 'text-[#D97706]'
                      }`}
                    />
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
              {a.status === 'ACTIVE' && allowAck && (
                <button
                  onClick={() => handleAck(a.alertId)}
                  className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Acknowledge
                </button>
              )}
              {allowDeleteAlerts && (
                <button
                  onClick={() => setDeleteConfirmId(a.alertId)}
                  className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
                  title="Delete incident record"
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
                ) : allowAck ? (
                  <button
                    onClick={() => handleEscalate(a)}
                    className="mono-btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" /> Escalate
                  </button>
                ) : null
              )}
            </div>
          </motion.div>
            );
          })}
        </AnimatePresence>

        {filtered.length === 0 && (
          <EmptyState
            title="No incidents match current filters"
            description="Adjust severity, status, or zone filters to inspect archived incidents."
          />
        )}
      </div>
      </>
      )}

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
              {selectedAlert.status === 'ACTIVE' && allowAck && (
                <button onClick={() => handleAck(selectedAlert.alertId)} className="mono-btn-secondary flex-1 py-2 text-xs">
                  Acknowledge
                </button>
              )}
              {selectedAlert.status !== 'RESOLVED' && (
                allowResolve ? (
                  <button onClick={() => setResolveConfirmId(selectedAlert.alertId)} className="mono-btn-primary flex-1 py-2 text-xs">
                    Mark Resolved
                  </button>
                ) : allowAck ? (
                  <button onClick={() => handleEscalate(selectedAlert)} className="mono-btn-primary flex-1 py-2 text-xs">
                    Escalate to Safety Officer
                  </button>
                ) : null
              )}
              {allowDeleteAlerts && (
                <button
                  onClick={() => setDeleteConfirmId(selectedAlert.alertId)}
                  className="px-3.5 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-medium"
                >
                  Delete
                </button>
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
        title="Remove Incident Record"
        message={`Purge incident record ${deleteConfirmId} from incident history?`}
        confirmText="Remove Record"
        danger
        onConfirm={confirmDeleteAlert}
        onCancel={() => setDeleteConfirmId(null)}
      />

      <AnimatePresence>
        {showReportModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              variants={modalOverlay}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={() => setShowReportModal(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.form
              variants={modalPanel}
              initial="initial"
              animate="animate"
              exit="exit"
              onSubmit={handleSubmitIncident}
              className="relative z-10 mono-card max-w-md w-full p-6 space-y-4 shadow-xl"
            >
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
              <h3 className="text-base font-semibold text-[#09090B]">Report Safety Hazard / Incident</h3>
              <button type="button" onClick={() => setShowReportModal(false)} className="text-[#71717A] hover:text-[#09090B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#52525B] mb-1">Incident Title</label>
                <input
                  required
                  value={reportForm.title}
                  onChange={(e) => setReportForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Ventilation duct blockage or gas odor"
                  className="mono-input w-full px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[#52525B] mb-1">Zone</label>
                  <select
                    value={reportForm.zoneId}
                    onChange={(e) => setReportForm((f) => ({ ...f, zoneId: e.target.value }))}
                    className="mono-input w-full px-2.5 py-2 font-mono"
                  >
                    {allowedZones.map((z) => (
                      <option key={z} value={z}>{z}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#52525B] mb-1">Severity</label>
                  <select
                    value={reportForm.severity}
                    onChange={(e) => setReportForm((f) => ({ ...f, severity: e.target.value }))}
                    className="mono-input w-full px-2.5 py-2"
                  >
                    <option value="WARNING">WARNING</option>
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="NORMAL">OBSERVATION</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[#52525B] mb-1">Category</label>
                  <select
                    value={reportForm.category}
                    onChange={(e) => setReportForm((f) => ({ ...f, category: e.target.value }))}
                    className="mono-input w-full px-2.5 py-2"
                  >
                    <option value="SAFETY">SAFETY</option>
                    <option value="GAS">GAS</option>
                    <option value="VENTILATION">VENTILATION</option>
                    <option value="EQUIPMENT">EQUIPMENT</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Description</label>
                <textarea
                  rows={3}
                  value={reportForm.message}
                  onChange={(e) => setReportForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Describe observation details and immediate field action..."
                  className="mono-input w-full px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#E4E4E7]">
              <button type="button" onClick={() => setShowReportModal(false)} className="mono-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <motion.button whileTap={tapScale} type="submit" className="mono-btn-primary px-4 py-2 text-xs">
                Submit Incident Report
              </motion.button>
            </div>
          </motion.form>
        </div>
        )}
      </AnimatePresence>
    </div>
  );
}
