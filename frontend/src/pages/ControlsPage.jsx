import React, { useEffect, useState } from 'react';
import { BellRing, Fan, Play, Pause, RotateCcw, Sliders, ShieldAlert, Info } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import DataTable from '../components/DataTable';
import { ChartPanelSkeleton, TableSkeleton } from '../components/Skeletons';

export default function ControlsPage() {
  const { sensors, zones, simStatus, initialLoading, refreshAll } = useMine();
  const [controlEvents, setControlEvents] = useState([]);
  const [settings, setSettings] = useState(null);
  const [manualSensorId, setManualSensorId] = useState('SENSOR-003');
  const [manualValue, setManualValue] = useState('1750');
  const [intervalSec, setIntervalSec] = useState(3);
  const [feedback, setFeedback] = useState('');

  const loadControls = () => {
    api
      .get('/controls?limit=25')
      .then(({ data }) => {
        setControlEvents(data.events || []);
        setSettings(data.settings || null);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadControls();
  }, [simStatus?.scenario]);

  const handleScenario = async (scenario) => {
    try {
      await api.post('/simulation/scenario', { scenario });
      setFeedback(`Simulation scenario switched to ${scenario}.`);
      refreshAll();
      loadControls();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Scenario change failed.');
    }
  };

  const handleStartStop = async (start) => {
    try {
      await api.post(start ? '/simulation/start' : '/simulation/stop', { intervalMs: intervalSec * 1000 });
      setFeedback(start ? `Simulator running (${intervalSec}s interval).` : 'Simulator paused.');
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to update simulator state.');
    }
  };

  const handleReset = async () => {
    try {
      await api.post('/simulation/reset');
      setFeedback('Simulation reset to NORMAL baseline.');
      refreshAll();
      loadControls();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Reset failed.');
    }
  };

  const handleManualOverride = async (e) => {
    e.preventDefault();
    try {
      await api.post('/simulation/scenario', { sensorId: manualSensorId, value: Number(manualValue) });
      setFeedback(`Applied manual simulated value ${manualValue} to ${manualSensorId}.`);
      refreshAll();
      loadControls();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Manual override failed.');
    }
  };

  const handleZoneControl = async (zoneId, targetType, action, value) => {
    try {
      await api.post('/controls/simulate', {
        zoneId,
        targetType,
        action,
        value,
        reason: `Manual ${targetType} ${action} from Safety Controls`,
      });
      setFeedback(`Simulated ${targetType} ${action} on ${zoneId}.`);
      refreshAll();
      loadControls();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Control failed.');
    }
  };

  const toggleAutoSafety = async () => {
    try {
      const next = !(settings?.autoSafetyEnabled ?? true);
      const { data } = await api.post('/controls/settings', { autoSafetyEnabled: next });
      setSettings(data.settings);
      setFeedback(`Automatic Safety Rule Engine ${next ? 'ENABLED' : 'DISABLED'}.`);
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to update settings.');
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Safety Control & Simulation Console"
        subtitle="Configure demonstration scenarios, manual sensor injection, and simulated ventilation outputs"
        actions={
          <button
            onClick={toggleAutoSafety}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border ${
              settings?.autoSafetyEnabled
                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#16A34A]'
                : 'bg-white border-[#E2E8F0] text-[#64748B]'
            }`}
          >
            Auto-Safety Engine: {settings?.autoSafetyEnabled ? 'ENABLED' : 'DISABLED'}
          </button>
        }
      />

      <div className="p-3.5 rounded-lg bg-white border border-[#E2E8F0] text-xs text-[#64748B] flex items-center gap-2">
        <Info className="h-4 w-4 shrink-0 text-[#0F172A]" />
        <span>
          Thresholds are configurable demonstration limits — real hardware relays remain locked while in SIMULATION mode.
        </span>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] text-xs text-[#0F172A]">
          {feedback}
        </div>
      )}

      {initialLoading && zones.length === 0 ? (
        <div className="space-y-5">
          <ChartPanelSkeleton heightClass="h-56" />
          <TableSkeleton rows={5} cols={4} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#0F172A]" /> Backend Sensor Simulator Controls
            </h2>
            <StatusBadge status={simStatus?.running ? 'ONLINE' : 'OFFLINE'} label={simStatus?.running ? `RUNNING (${simStatus.scenario})` : 'PAUSED'} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {['NORMAL', 'METHANE_WARNING', 'CO_WARNING', 'HIGH_TEMP', 'HIGH_DUST', 'VENTILATION_FAILURE', 'MULTI_HAZARD', 'MANUAL'].map((id) => (
              <button
                key={id}
                onClick={() => handleScenario(id)}
                className={`p-2 rounded-lg border text-xs font-medium transition-colors ${
                  simStatus?.scenario === id
                    ? 'bg-[#2563EB] border-[#2563EB] text-white shadow-sm'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] hover:bg-[#EFF6FF]'
                }`}
              >
                {id.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <span>Interval (sec):</span>
              <input type="number" min={1} max={30} value={intervalSec} onChange={(e) => setIntervalSec(Number(e.target.value) || 3)} className="mono-input w-16 px-2 py-1.5 font-mono" />
            </div>
            <button onClick={() => handleStartStop(true)} className="mono-btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <Play className="h-3.5 w-3.5" /> Start
            </button>
            <button onClick={() => handleStartStop(false)} className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
            <button onClick={handleReset} className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <RotateCcw className="h-3.5 w-3.5" /> Reset Baseline
            </button>
          </div>
        </div>

        <form onSubmit={handleManualOverride} className="lg:col-span-5 mono-card p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#D97706]" /> Manual Sensor Value Injection
          </h2>
          <div className="space-y-3">
            <select value={manualSensorId} onChange={(e) => setManualSensorId(e.target.value)} className="mono-input w-full px-3 py-2 text-xs">
              {sensors.map((s) => (
                <option key={s.sensorId} value={s.sensorId}>
                  {s.sensorId} — {s.name} ({s.zoneId}, {s.unit})
                </option>
              ))}
            </select>
            <input type="number" step="0.1" required value={manualValue} onChange={(e) => setManualValue(e.target.value)} className="mono-input w-full px-3 py-2 text-xs font-mono" />
            <button type="submit" className="mono-btn-primary w-full py-2.5 text-xs">
              Inject Simulated Reading &amp; Evaluate Rules
            </button>
          </div>
        </form>
      </div>

      <div className="mono-card p-5">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-4">Zone Ventilation Fans &amp; Alarm Buzzers</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {zones.map((z) => (
            <div key={z.zoneId} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono text-[#2563EB] font-bold">{z.zoneId}</div>
                  <div className="text-sm font-semibold text-[#0F172A]">{z.name}</div>
                </div>
                <StatusBadge status={z.status} size="xs" />
              </div>

              <div className="flex items-center justify-between text-xs text-[#475569]">
                <span className="flex items-center gap-1.5">
                  <Fan className={`h-4 w-4 text-[#0891B2] ${z.ventilationActive ? 'animate-spin' : ''}`} />
                  Fan Speed: <strong className="font-mono text-[#0F172A]">{z.fanSpeedPercent}%</strong>
                </span>
                <span className="flex items-center gap-1.5">
                  <BellRing className={`h-4 w-4 ${z.buzzerActive ? 'text-[#DC2626]' : 'text-[#64748B]'}`} />
                  Buzzer: <strong className="text-[#0F172A]">{z.buzzerActive ? 'ACTIVE' : 'OFF'}</strong>
                </span>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => handleZoneControl(z.zoneId, 'VENTILATION_FAN', z.ventilationActive ? 'DEACTIVATE' : 'ACTIVATE', z.ventilationActive ? 25 : 100)}
                  className="mono-btn-primary flex-1 py-1.5 text-xs"
                >
                  {z.ventilationActive ? 'Fan Idle' : 'Fan 100%'}
                </button>
                <button
                  onClick={() => handleZoneControl(z.zoneId, 'ALARM_BUZZER', z.buzzerActive ? 'DEACTIVATE' : 'ACTIVATE', z.buzzerActive ? 0 : 1)}
                  className="mono-btn-secondary flex-1 py-1.5 text-xs"
                >
                  {z.buzzerActive ? 'Silence Buzzer' : 'Test Buzzer'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <DataTable
        keyField="eventId"
        data={controlEvents}
        columns={[
          { key: 'timestamp', header: 'Time', render: (c) => <span className="font-mono text-[#64748B]">{new Date(c.timestamp).toLocaleString()}</span> },
          { key: 'targetType', header: 'Target', render: (c) => <span className="font-mono font-semibold text-[#0F172A]">{c.targetType}</span> },
          { key: 'zoneId', header: 'Zone' },
          { key: 'action', header: 'Action / Value', render: (c) => <span className="font-mono">{c.action} ({c.value})</span> },
          { key: 'triggeredBy', header: 'Triggered By' },
          { key: 'mode', header: 'Mode / HW', align: 'right', render: (c) => <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#F1F5F9] border border-[#E2E8F0]">{c.mode} • HW:{c.hardwareDispatched ? 'YES' : 'NO'}</span> },
        ]}
      />
      </>
      )}
    </div>
  );
}
