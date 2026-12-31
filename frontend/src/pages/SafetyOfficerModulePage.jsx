import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Fan,
  FileSpreadsheet,
  Flame,
  Radio,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import { hasAnyPerm, hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import OperationsTaskPanel from '../components/OperationsTaskPanel';
import { MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';

const COMPLIANCE_LIMITS = [
  { cat: 'METHANE', label: 'Methane (CH4)', unit: 'ppm', warn: 800, crit: 1500, color: '#4F46E5' },
  { cat: 'CO', label: 'Carbon Monoxide (CO)', unit: 'ppm', warn: 35, crit: 100, color: '#E11D48' },
  { cat: 'TEMPERATURE', label: 'Ambient Temp', unit: '°C', warn: 34, crit: 40, color: '#EA580C' },
  { cat: 'HUMIDITY', label: 'Relative Humidity', unit: '%', warn: 80, crit: 90, color: '#0891B2' },
  { cat: 'DUST', label: 'Respirable Dust', unit: 'µg/m³', warn: 120, crit: 250, color: '#7C3AED' },
  { cat: 'AIR_QUALITY', label: 'Air Quality Index', unit: 'AQI', warn: 150, crit: 250, color: '#0D9488' },
];

export default function SafetyOfficerModulePage() {
  const { user } = useAuth();
  const canAck = hasPerm(user, 'alerts', 'edit');
  const canResolve = hasPerm(user, 'alerts', 'approve');
  const canToggleAutoSafety = hasPerm(user, 'settings', 'manage');
  const canEmergencyDrill = hasAnyPerm(user, [['equipment', 'approve'], ['alerts', 'approve']]);
  const navigate = useNavigate();
  const { sensors, zones, workers, alerts, operations, mineStatus, initialLoading, refreshAll } = useMine();
  const [settings, setSettings] = useState(null);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    api.get('/controls?limit=5').then(({ data }) => setSettings(data.settings || null)).catch(() => {});
  }, []);

  const handleAlertAction = async (alertId, action) => {
    try {
      await api.post(`/alerts/${alertId}/${action}`);
      setFeedback(`Incident ${alertId} ${action === 'acknowledge' ? 'acknowledged' : 'resolved'}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || `Failed to ${action} incident.`);
    }
  };

  const handleToggleAutoSafety = async () => {
    try {
      const next = !(settings?.autoSafetyEnabled ?? true);
      const { data } = await api.post('/controls/settings', { autoSafetyEnabled: next });
      setSettings(data.settings);
      setFeedback(`Automatic Safety Engine ${next ? 'ENABLED' : 'DISABLED'}.`);
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to update Auto-Safety rule engine.');
    }
  };

  const handleEmergencyDrill = async (zone) => {
    try {
      const activating = !zone.buzzerActive;
      await api.post('/controls/simulate', {
        zoneId: zone.zoneId,
        targetType: 'ALARM_BUZZER',
        action: activating ? 'ACTIVATE' : 'DEACTIVATE',
        value: activating ? 1 : 0,
        reason: 'Safety Officer Evacuation Drill / Siren Test',
      });
      await api.post('/controls/simulate', {
        zoneId: zone.zoneId,
        targetType: 'VENTILATION_FAN',
        action: activating ? 'ACTIVATE' : 'DEACTIVATE',
        value: activating ? 100 : 25,
        reason: 'Safety Officer Emergency Purge Ventilation',
      });
      setFeedback(`${activating ? 'Activated' : 'Cleared'} evacuation alarm & purge ventilation in ${zone.zoneId}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Emergency drill command failed.');
    }
  };

  const unresolvedAlerts = alerts.filter((a) => a.status !== 'RESOLVED');
  const criticalCount = unresolvedAlerts.filter((a) => a.severity === 'CRITICAL').length;
  const openEscalations = operations.filter((t) => t.type === 'ESCALATION' && t.status !== 'COMPLETED').length;
  const compliantSensors = sensors.filter((s) => s.status === 'NORMAL' || s.status === 'OFFLINE').length;
  const compliancePct = sensors.length > 0 ? Math.round((compliantSensors / sensors.length) * 100) : 100;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Safety Officer — Compliance & Hazard Command"
        subtitle="Monitor gas threshold compliance, resolve critical hazards, inspect safety audits, and dispatch evacuation alarms"
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0] text-xs font-semibold">
            SAFETY OFFICER MODULE
          </span>
        }
        actions={
          <>
            {canToggleAutoSafety && (
              <button
                onClick={handleToggleAutoSafety}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  settings?.autoSafetyEnabled
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                }`}
              >
                Auto-Safety Engine: {settings?.autoSafetyEnabled ? 'ACTIVE' : 'PAUSED'}
              </button>
            )}
            <Link to="/sensors" className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5" /> Live Gas Sensors
            </Link>
            {hasPerm(user, 'reports', 'view') && (
              <Link to="/reports" className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
                <FileSpreadsheet className="h-3.5 w-3.5" /> Compliance Reports
              </Link>
            )}
          </>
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

      {/* Safety KPI Row */}
      {initialLoading && sensors.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <TableSkeleton rows={5} cols={5} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Threshold Compliance"
          value={`${compliancePct}%`}
          subtitle={`${compliantSensors} / ${sensors.length} nodes compliant`}
          icon={ShieldCheck}
          tone={compliancePct === 100 ? 'success' : 'warning'}
          onClick={() => navigate('/sensors')}
        />
        <MetricCard
          title="Critical Incidents"
          value={criticalCount}
          subtitle={`${unresolvedAlerts.length} unresolved hazards total`}
          icon={ShieldAlert}
          tone={criticalCount > 0 ? 'critical' : 'success'}
          onClick={() => navigate('/alerts')}
        />
        <MetricCard
          title="Supervisor Escalations"
          value={openEscalations}
          subtitle="Field issues awaiting review"
          icon={AlertTriangle}
          tone={openEscalations > 0 ? 'warning' : 'neutral'}
        />
        <MetricCard
          title="Safety Status Index"
          value={mineStatus?.mineOperationalStatus || 'NOMINAL'}
          subtitle={`${mineStatus?.dataMode || 'HARDWARE'} pipeline`}
          icon={Flame}
          tone={mineStatus?.mineOperationalStatus === 'CRITICAL' ? 'critical' : mineStatus?.mineOperationalStatus === 'WARNING' ? 'warning' : 'info'}
        />
      </div>

      {/* Statutory Gas Compliance Matrix */}
      <div className="mono-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#E11D48]" />
              <span>Atmospheric Compliance vs Statutory Thresholds</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">Live peak values per hazard category compared against Warning and Critical limits</p>
          </div>
          <Link to="/sensors" className="text-xs font-semibold text-[#2563EB] hover:underline">
            All 13 Sensors →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {COMPLIANCE_LIMITS.map((item) => {
            const catSensors = sensors.filter((s) => s.category === item.cat);
            const activeNodes = catSensors.filter((s) => s.status !== 'OFFLINE' && s.deviceId !== 'AWAITING-WOKWI');
            const peakSensor =
              activeNodes.sort((a, b) => (b.latestValue || 0) - (a.latestValue || 0))[0] || catSensors[0];
            const awaiting = !peakSensor || activeNodes.length === 0;
            const peakVal = awaiting ? 0 : peakSensor.latestValue;
            const status = awaiting ? 'OFFLINE' : peakVal >= item.crit ? 'CRITICAL' : peakVal >= item.warn ? 'WARNING' : 'NORMAL';
            const pct = awaiting ? 0 : Math.min(100, Math.round((peakVal / item.crit) * 100));

            return (
              <div key={item.cat} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A]">{item.label}</div>
                    <div className="text-[11px] font-mono text-[#64748B]">
                      {awaiting ? 'Awaiting hardware feed' : `Peak Node: ${peakSensor.sensorId} (${peakSensor.zoneId})`}
                    </div>
                  </div>
                  <StatusBadge status={status} size="xs" />
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-xl font-mono font-semibold text-[#0F172A]">
                    {awaiting ? '--' : `${peakVal} ${item.unit}`}
                  </span>
                  <span className="text-[11px] font-mono text-[#64748B]">
                    Warn {item.warn} • Crit {item.crit}
                  </span>
                </div>

                <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: status === 'CRITICAL' ? '#DC2626' : status === 'WARNING' ? '#D97706' : item.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Incident Resolution Queue + Safety Inspections / Escalations */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
                <span>Safety Hazard Triage &amp; Resolution Queue</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">Acknowledge or formally resolve threshold alerts</p>
            </div>
            <Link to="/alerts" className="text-xs font-semibold text-[#09090B] hover:underline">
              Full Log →
            </Link>
          </div>

          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {unresolvedAlerts.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] text-center text-xs text-[#15803D]">
                All atmospheric thresholds clear. Zero unresolved incidents.
              </div>
            ) : (
              unresolvedAlerts.slice(0, 8).map((a) => {
                const exposedWorkers = workers.filter(
                  (w) => w.isInsideMine && (w.currentZoneId || w.assignedZoneId) === a.zoneId
                );
                return (
                <div
                  key={a.alertId}
                  className={`p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] border-l-4 space-y-2 ${
                    a.severity === 'CRITICAL' ? 'border-l-[#DC2626]' : 'border-l-[#D97706]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A] truncate">{a.title}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <StatusBadge status={a.severity} size="xs" />
                      <StatusBadge status={a.status} size="xs" />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#475569]">{a.message}</p>
                  <div className="text-[11px] text-[#64748B] flex flex-wrap items-center gap-2">
                    <span className="font-mono">
                      Underground workers in {a.zoneId}: <strong className="text-[#0F172A]">{exposedWorkers.length}</strong>
                    </span>
                    {a.autoActionTaken && (
                      <span>• Mitigation: {a.autoActionTaken}</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-[#E2E8F0] text-[11px]">
                    <span className="font-mono text-[#64748B]">
                      {a.zoneId} • {new Date(a.createdAt).toLocaleTimeString()}
                    </span>
                    <div className="flex items-center gap-2">
                      {canAck && a.status === 'ACTIVE' && (
                        <button
                          onClick={() => handleAlertAction(a.alertId, 'acknowledge')}
                          className="mono-btn-secondary px-2.5 py-1 text-[11px]"
                        >
                          Acknowledge
                        </button>
                      )}
                      {canResolve && (
                        <button
                          onClick={() => handleAlertAction(a.alertId, 'resolve')}
                          className="mono-btn-primary px-2.5 py-1 text-[11px] flex items-center gap-1"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Resolve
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

        <div className="xl:col-span-6">
          <OperationsTaskPanel
            title="Safety Audits &amp; Supervisor Escalations"
            subtitle="Inspect escalated field reports and record statutory compliance checks"
            taskType="INSPECTION"
            filterTypes={['INSPECTION', 'ESCALATION']}
            defaultTargetRole="Safety Officer"
            placeholder="Zone safety compliance inspection item..."
            zones={zones}
          />
        </div>
      </div>

      {/* Emergency Evacuation Drills & Purge Ventilation */}
      <div className="mono-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <BellRing className="h-4 w-4 text-[#D97706]" />
              <span>Zone Evacuation Siren &amp; Emergency Purge Controls</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">Trigger emergency 100% exhaust purge + evacuation alarm buzzer per zone</p>
          </div>
          <Link to="/reports" className="text-xs font-semibold text-[#09090B] hover:underline">
            Compliance Reports →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {zones.map((z) => (
            <div key={z.zoneId} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-[#2563EB]">{z.zoneId}</span>
                <StatusBadge status={z.status} size="xs" />
              </div>
              <div className="text-xs font-semibold text-[#0F172A] truncate">{z.name}</div>
              <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="flex items-center gap-1">
                  <Fan className={`h-3.5 w-3.5 text-[#0891B2] ${z.ventilationActive ? 'animate-spin' : ''}`} />
                  {z.fanSpeedPercent ?? 0}%
                </span>
                <span className={z.buzzerActive ? 'text-[#DC2626] font-semibold' : ''}>
                  {z.buzzerActive ? 'SIREN ON' : 'STANDBY'}
                </span>
              </div>
              {canEmergencyDrill && (
                <button
                  onClick={() => handleEmergencyDrill(z)}
                  className={`w-full py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                    z.buzzerActive
                      ? 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                      : 'mono-btn-secondary'
                  }`}
                >
                  {z.buzzerActive ? 'Clear Alarm & Idle Fan' : 'Trigger Evacuation Drill'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
