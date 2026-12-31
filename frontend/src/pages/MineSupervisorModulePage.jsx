import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Fan,
  HardHat,
  QrCode,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import { hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import OperationsTaskPanel from '../components/OperationsTaskPanel';
import { MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';

export default function MineSupervisorModulePage() {
  const { user } = useAuth();
  const canRfid = hasPerm(user, 'workers', 'edit');
  const canAck = hasPerm(user, 'alerts', 'edit');
  const canEscalate = hasPerm(user, 'alerts', 'create');
  const canManageFans = hasPerm(user, 'equipment', 'manage');
  const navigate = useNavigate();
  const { workers, zones, alerts, operations, initialLoading, refreshAll } = useMine();
  const [selectedZone, setSelectedZone] = useState('ALL');
  const [escalatingAlert, setEscalatingAlert] = useState(null);
  const [escalationNotes, setEscalationNotes] = useState('');
  const [feedback, setFeedback] = useState('');

  const handleRfidToggle = async (worker) => {
    const action = worker.isInsideMine ? 'EXIT' : 'ENTRY';
    const targetZone = worker.currentZoneId || worker.assignedZoneId;
    try {
      await api.post('/rfid/scan', {
        rfidUid: worker.rfidUid,
        zoneId: targetZone,
        action,
      });
      setFeedback(`RFID ${action} logged for ${worker.name} at ${targetZone}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'RFID checkpoint update failed.');
    }
  };

  const handleAckAlert = async (alertId) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      setFeedback(`Alert ${alertId} acknowledged by shift supervisor.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Acknowledge failed.');
    }
  };

  const submitEscalation = async (e) => {
    e.preventDefault();
    if (!escalatingAlert) return;
    try {
      await api.post('/operations', {
        type: 'ESCALATION',
        title: `Supervisor Escalation: ${escalatingAlert.title}`,
        notes: escalationNotes.trim() || `Shift escalation from ${escalatingAlert.zoneId}: ${escalatingAlert.message}`,
        zoneId: escalatingAlert.zoneId,
        priority: escalatingAlert.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
        targetRole: 'Safety Officer',
        relatedSensorId: escalatingAlert.sensorId,
        relatedAlertId: escalatingAlert.alertId,
      });
      setFeedback(`Escalated ${escalatingAlert.alertId} to Safety Officer.`);
      setEscalatingAlert(null);
      setEscalationNotes('');
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Escalation submission failed.');
    }
  };

  const handleFanToggle = async (zone) => {
    try {
      await api.post('/controls/simulate', {
        zoneId: zone.zoneId,
        targetType: 'VENTILATION_FAN',
        action: zone.ventilationActive ? 'DEACTIVATE' : 'ACTIVATE',
        value: zone.ventilationActive ? 25 : 100,
        reason: 'Shift Supervisor Ventilation Adjustment',
      });
      setFeedback(`Updated fan airflow for ${zone.zoneId}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Fan control failed.');
    }
  };

  const filteredWorkers = useMemo(() => {
    if (selectedZone === 'ALL') return workers;
    return workers.filter((w) => (w.currentZoneId || w.assignedZoneId) === selectedZone);
  }, [workers, selectedZone]);

  const insideCount = workers.filter((w) => w.isInsideMine).length;
  const unresolvedAlerts = alerts.filter((a) => a.status !== 'RESOLVED');
  const openHandovers = operations.filter((t) => t.type === 'SHIFT_HANDOVER' && t.status !== 'COMPLETED').length;
  const activeFans = zones.filter((z) => z.ventilationActive).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mine Supervisor — Underground Shift Operations"
        subtitle="Real-time crew roll-call, 1-click RFID portal check-in/out, zone fans, shift handovers, and hazard escalations"
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] text-xs font-semibold">
            SUPERVISOR MODULE
          </span>
        }
        actions={
          <Link to="/shift-log" className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
            <QrCode className="h-3.5 w-3.5" /> Open RFID Gate Log
          </Link>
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

      {/* Supervisor Shift KPIs (Strictly Shift Operational — zero HR/compliance/hardware links) */}
      {initialLoading && zones.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <TableSkeleton rows={5} cols={4} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Crew Underground Now"
          value={`${insideCount} / ${workers.length}`}
          subtitle="Active RFID underground headcount"
          icon={Users}
          tone="info"
          onClick={() => navigate('/shift-log')}
        />
        <MetricCard
          title="Active Shift Warnings"
          value={unresolvedAlerts.filter((a) => a.status === 'ACTIVE').length}
          subtitle={`${unresolvedAlerts.length} open (escalate to Safety)`}
          icon={AlertTriangle}
          tone={unresolvedAlerts.length > 0 ? 'warning' : 'success'}
        />
        <MetricCard
          title="Active Exhaust Fans"
          value={`${activeFans} / ${zones.length}`}
          subtitle="Underground sector ventilation"
          icon={Fan}
          tone="cyan"
        />
        <MetricCard
          title="Open Shift Handovers"
          value={openHandovers}
          subtitle="Log or remove shift handover notes"
          icon={HardHat}
          tone="neutral"
        />
      </div>

      {/* Crew Roll-Call Board + Shift Alerts Escalation */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Live Zone Crew Roll-Call & RFID Dispatch */}
        <div className="xl:col-span-7 mono-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#2563EB]" />
                <span>Underground Crew Roll-Call &amp; RFID Portal Dispatch</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">Filter by sector and toggle worker RFID portal check-in / check-out (HR fields restricted)</p>
            </div>
            <div className="flex flex-wrap gap-1 bg-[#F4F4F5] p-1 rounded-lg border border-[#E4E4E7] text-[11px]">
              {['ALL', ...zones.map((z) => z.zoneId)].map((zId) => (
                <button
                  key={zId}
                  onClick={() => setSelectedZone(zId)}
                  className={`px-2.5 py-1 rounded-md font-mono font-medium transition-colors ${
                    selectedZone === zId ? 'bg-[#18181B] text-white' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  {zId}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto">
            {filteredWorkers.map((w) => (
              <div
                key={w.workerId}
                className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono font-semibold text-[#2563EB]">{w.workerId}</span>
                    <span className="text-xs font-semibold text-[#0F172A] truncate">{w.name}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                    {w.designation} • Cur: {w.isInsideMine ? w.currentZoneId || w.assignedZoneId : 'OUTSIDE'} (HR: {w.assignedZoneId})
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <StatusBadge status={w.status} size="xs" />
                    <span className="text-[10px] font-mono text-[#64748B] truncate">{w.rfidUid}</span>
                  </div>
                </div>
                {canRfid && (
                  <button
                    onClick={() => handleRfidToggle(w)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium shrink-0 border transition-colors ${
                      w.isInsideMine
                        ? 'bg-white hover:bg-[#FEF2F2] border-[#D4D4D8] text-[#09090B]'
                        : 'bg-[#18181B] hover:bg-[#27272A] border-[#18181B] text-white'
                    }`}
                  >
                    {w.isInsideMine ? 'Check Out' : 'Check In'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Supervisor Acknowledge + Escalate to Safety Officer (Cannot Resolve) */}
        <div className="xl:col-span-5 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-[#D97706]" />
                <span>Active Zone Warnings (Ack &amp; Escalate)</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">Resolution authority is restricted to Safety Officer</p>
            </div>
          </div>

          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {unresolvedAlerts.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] text-center text-xs text-[#15803D]">
                No active shift alerts. Underground sectors clear.
              </div>
            ) : (
              unresolvedAlerts.slice(0, 7).map((a) => (
                <div
                  key={a.alertId}
                  className={`p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] border-l-4 space-y-2 ${
                    a.severity === 'CRITICAL' ? 'border-l-[#DC2626]' : 'border-l-[#D97706]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A] truncate">{a.title}</span>
                    <StatusBadge status={a.severity} size="xs" />
                  </div>
                  <p className="text-[11px] text-[#475569] line-clamp-2">{a.message}</p>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] text-[11px]">
                    <span className="font-mono text-[#64748B]">
                      {a.zoneId} • {a.status}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {canAck && a.status === 'ACTIVE' && (
                        <button
                          onClick={() => handleAckAlert(a.alertId)}
                          className="mono-btn-secondary px-2.5 py-1 text-[11px] flex items-center gap-1"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Acknowledge
                        </button>
                      )}
                      {canEscalate && (
                        <button
                          onClick={() => {
                            setEscalatingAlert(a);
                            setEscalationNotes(`Shift field verification needed in ${a.zoneId}: ${a.message}`);
                          }}
                          className="mono-btn-primary px-2.5 py-1 text-[11px] flex items-center gap-1"
                        >
                          <ArrowUpRight className="h-3 w-3" /> Escalate
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Shift Handovers (Create / Complete / Delete own) & Sector Fan Status */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6">
          <OperationsTaskPanel
            title="Shift Handover &amp; Escalation Logs"
            subtitle="Create or remove shift handover logs and monitor active safety escalations"
            taskType="SHIFT_HANDOVER"
            filterTypes={['SHIFT_HANDOVER', 'ESCALATION']}
            defaultTargetRole="Mine Supervisor"
            placeholder="Shift handover note or underground sector brief..."
            zones={zones}
          />
        </div>

        <div className="xl:col-span-6 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#0891B2]" />
                <span>Sector Ventilation &amp; Readiness</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">Zone safety status and airflow control (siren drills restricted to Safety Officer)</p>
            </div>
            <Link to="/shift-log" className="text-xs font-semibold text-[#09090B] hover:underline">
              RFID History →
            </Link>
          </div>

          <div className="space-y-2.5">
            {zones.map((z) => (
              <div key={z.zoneId} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-[#09090B]">{z.zoneId}</span>
                    <span className="text-xs font-semibold text-[#0F172A]">{z.name}</span>
                    <StatusBadge status={z.status} size="xs" />
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    Checked-In Crew: <strong className="font-mono text-[#0F172A]">{z.activeWorkersCount ?? 0}</strong> • Fan Airflow: <strong className="font-mono text-[#0891B2]">{z.fanSpeedPercent ?? 0}%</strong>
                  </div>
                </div>
                {canManageFans && (
                  <button
                    onClick={() => handleFanToggle(z)}
                    className="mono-btn-secondary px-3 py-1.5 text-xs shrink-0"
                  >
                    {z.ventilationActive ? 'Fan Idle (25%)' : 'Boost Fan (100%)'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      </>
      )}

      {/* Escalation Modal */}
      {escalatingAlert && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form onSubmit={submitEscalation} className="mono-card max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <ArrowUpRight className="h-4 w-4 text-[#2563EB]" />
              Escalate Alert to Safety Officer ({escalatingAlert.alertId})
            </h3>
            <div className="text-xs text-[#64748B]">
              {escalatingAlert.title} ({escalatingAlert.zoneId})
            </div>
            <textarea
              rows={4}
              required
              value={escalationNotes}
              onChange={(e) => setEscalationNotes(e.target.value)}
              className="mono-input w-full p-3 text-xs"
              placeholder="Describe underground conditions or crew evacuation status..."
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEscalatingAlert(null)} className="mono-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">
                Submit Escalation
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
