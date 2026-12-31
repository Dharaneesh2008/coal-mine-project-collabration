import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bell, Cpu, ExternalLink, Play, Pause, Radio, RotateCcw, ShieldAlert, Sliders, User, CheckCircle2, Send, X } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import { SettingsSkeleton } from '../components/Skeletons';
import { openExternalSimulator } from '../utils/externalSimulator';
import { SPRING, tapScale } from '../utils/motion';

const SAMPLE_ESP32_PAYLOAD = `{
  "deviceId": "ESP32-WOKWI-01",
  "zoneId": "ALL",
  "temperature": 29.4,
  "humidity": 61.5,
  "methaneRaw": 1100,
  "carbonMonoxide": 22.5,
  "dust": 48.0,
  "airQuality": 74.0
}`;

export default function SettingsPage() {
  const { user } = useAuth();
  const { sensors, simStatus, mineStatus, refreshAll } = useMine();

  const [activeTab, setActiveTab] = useState('simulation');
  const [settings, setSettings] = useState(null);
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [intervalSec, setIntervalSec] = useState(3);
  const [manualSensorId, setManualSensorId] = useState('SENSOR-003');
  const [manualValue, setManualValue] = useState('1750');
  const [payloadText, setPayloadText] = useState(SAMPLE_ESP32_PAYLOAD);
  const [feedback, setFeedback] = useState('');

  const [uiPrefs, setUiPrefs] = useState(() => ({
    density: localStorage.getItem('smartmine_density') || 'standard',
    desktopToasts: localStorage.getItem('smartmine_toasts') !== 'false',
  }));

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      api.get('/controls?limit=5').then(({ data }) => setSettings(data.settings || null)).catch(() => {}),
      api.get('/devices').then(({ data }) => setDevices(data.devices || [])).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, [simStatus?.scenario]);

  const updatePref = (key, value, storageKey) => {
    localStorage.setItem(storageKey, String(value));
    setUiPrefs((prev) => ({ ...prev, [key]: value }));
    setFeedback('Saved display preference.');
  };

  const handleScenario = async (scenario) => {
    try {
      await api.post('/simulation/scenario', { scenario });
      setFeedback(`Simulation scenario set to ${scenario.replace('_', ' ')}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Scenario change failed.');
    }
  };

  const handleStartStop = async (start) => {
    try {
      await api.post(start ? '/simulation/start' : '/simulation/stop', { intervalMs: intervalSec * 1000 });
      setFeedback(start ? `Simulator active (${intervalSec}s interval).` : 'Simulator paused.');
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Simulator toggle failed.');
    }
  };

  const handleReset = async () => {
    try {
      await api.post('/simulation/reset');
      setFeedback('Simulation reset to NORMAL baseline.');
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Reset failed.');
    }
  };

  const handleManualInject = async (e) => {
    e.preventDefault();
    try {
      await api.post('/simulation/scenario', { sensorId: manualSensorId, value: Number(manualValue) });
      setFeedback(`Injected simulated reading ${manualValue} to ${manualSensorId}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Injection failed.');
    }
  };

  const handleToggleAutoSafety = async () => {
    try {
      const next = !(settings?.autoSafetyEnabled ?? true);
      const { data } = await api.post('/controls/settings', { autoSafetyEnabled: next });
      setSettings(data.settings);
      setFeedback(`Auto-Safety Rule Engine ${next ? 'ENABLED' : 'DISABLED'}.`);
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Role permission required.');
    }
  };

  const handleSwitchMode = async (mode) => {
    try {
      if (mode === 'HARDWARE') {
        const { data } = await api.post('/controls/hardware-mode/activate', { clearSimulatedData: true });
        setSettings(data.settings);
        setFeedback(data.message || 'Switched to Wokwi Hardware mode and cleared simulated demo values.');
      } else {
        const { data } = await api.post('/controls/settings', { dataMode: mode });
        setSettings(data.settings);
        setFeedback(`System data mode switched to ${mode}.`);
      }
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to update data mode.');
    }
  };

  const handleTestIngest = async () => {
    try {
      const parsed = JSON.parse(payloadText);
      const { data } = await api.post('/sensors/data', parsed);
      setFeedback(`Ingested test ESP32 payload: ${data.message}`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || err.message);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <PageHeader
        title="Settings"
        subtitle="Manage simulation scenarios, safety thresholds, ESP32 mode, and operator preferences"
        actions={
          <button
            type="button"
            onClick={openExternalSimulator}
            className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open External Sensor Simulator</span>
          </button>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
        {[
          { id: 'simulation', label: 'Simulation & Thresholds', icon: Sliders },
          { id: 'hardware', label: 'Hardware & System Mode', icon: Cpu },
          { id: 'profile', label: 'Profile & Preferences', icon: User },
        ].map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <motion.button
              key={id}
              whileTap={tapScale}
              onClick={() => setActiveTab(id)}
              className={`relative px-4 py-2 rounded-lg text-xs font-medium flex items-center gap-2 border transition-colors ${
                active
                  ? 'border-[#18181B] text-white shadow-sm'
                  : 'bg-white border-[#E4E4E7] text-[#52525B] hover:text-[#09090B] hover:bg-[#FAFAFA]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="settingsTabPill"
                  transition={SPRING.macSnappy}
                  className="absolute inset-0 rounded-lg bg-[#18181B]"
                  aria-hidden="true"
                />
              )}
              <Icon className="relative z-10 h-4 w-4" />
              <span className="relative z-10">{label}</span>
            </motion.button>
          );
        })}
      </div>

      {loading && !settings ? (
        <SettingsSkeleton />
      ) : (
        <>
      {activeTab === 'simulation' && (
        <div className="space-y-5">
          <div className="mono-card p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">Simulation Scenario Controls</h2>
                <p className="text-xs text-[#64748B] mt-0.5">Trigger live synthetic safety scenarios across all charts and the 3D twin</p>
              </div>
              <StatusBadge status={simStatus?.running ? 'ONLINE' : 'OFFLINE'} label={simStatus?.running ? `RUNNING (${simStatus.scenario})` : 'PAUSED'} />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {['NORMAL', 'METHANE_WARNING', 'CO_WARNING', 'HIGH_TEMP', 'HIGH_DUST', 'VENTILATION_FAILURE', 'MULTI_HAZARD', 'MANUAL'].map((sc) => (
                <button
                  key={sc}
                  onClick={() => handleScenario(sc)}
                  className={`p-2.5 rounded-lg border text-xs font-medium transition-colors ${
                    simStatus?.scenario === sc
                      ? 'bg-[#18181B] border-[#18181B] text-white shadow-sm'
                      : 'bg-[#FAFAFA] border-[#E4E4E7] text-[#09090B] hover:bg-[#F4F4F5]'
                  }`}
                >
                  {sc.replace('_', ' ')}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E2E8F0] text-xs">
              <span className="text-[#64748B]">Tick Interval (sec):</span>
              <input
                type="number"
                min={1}
                max={30}
                value={intervalSec}
                onChange={(e) => setIntervalSec(Number(e.target.value) || 3)}
                className="mono-input w-20 px-3 py-1.5 font-mono"
              />
              <button onClick={() => handleStartStop(true)} className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
                <Play className="h-3.5 w-3.5" /> Start
              </button>
              <button onClick={() => handleStartStop(false)} className="mono-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5">
                <Pause className="h-3.5 w-3.5" /> Pause
              </button>
              <button onClick={handleReset} className="mono-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" /> Reset Baseline
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleManualInject} className="mono-card p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#0F172A]">Inject Single Sensor Reading</h3>
              <select value={manualSensorId} onChange={(e) => setManualSensorId(e.target.value)} className="mono-input w-full px-3 py-2 text-xs">
                {sensors.map((s) => (
                  <option key={s.sensorId} value={s.sensorId}>
                    {s.sensorId} — {s.name} ({s.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.1"
                required
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                className="mono-input w-full px-3 py-2 text-xs font-mono"
              />
              <button type="submit" className="mono-btn-primary w-full py-2.5 text-xs">
                Inject Value &amp; Evaluate Rules
              </button>
            </form>

            <div className="mono-card p-6 space-y-3">
              <h3 className="text-sm font-semibold text-[#0F172A]">Demo Warning &amp; Critical Thresholds</h3>
              <div className="space-y-2 text-xs">
                {sensors.slice(0, 5).map((s) => (
                  <div key={s.sensorId} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex justify-between">
                    <span className="text-[#64748B]">{s.category} ({s.hardwareModel})</span>
                    <span className="font-mono font-medium text-[#0F172A]">
                      {s.thresholds?.warning} / {s.thresholds?.critical} {s.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'hardware' && (
        <div className="space-y-5">
          <div className="mono-card p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#0F172A]" /> System Connection &amp; Safety Rules
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="flex items-center justify-between p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="font-semibold text-[#0F172A]">Data Ingestion Mode</div>
                  <div className="text-[#64748B] mt-0.5">Active: {mineStatus?.dataMode || 'SIMULATION'}</div>
                </div>
                <div className="flex gap-1.5">
                  {['SIMULATION', 'HARDWARE'].map((m) => (
                    <button
                      key={m}
                      onClick={() => handleSwitchMode(m)}
                      className={`px-3 py-1.5 rounded-md font-mono font-semibold border transition-colors ${
                        (settings?.dataMode || mineStatus?.dataMode) === m
                          ? 'bg-[#18181B] border-[#18181B] text-white shadow-sm'
                          : 'bg-white border-[#E4E4E7] text-[#52525B] hover:bg-[#FAFAFA]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="font-semibold text-[#0F172A]">Auto-Safety Rule Engine</div>
                  <div className="text-[#64748B] mt-0.5">Auto-boost fans on threshold breach</div>
                </div>
                <button
                  onClick={handleToggleAutoSafety}
                  className={`px-3 py-1.5 rounded-md font-semibold border ${
                    settings?.autoSafetyEnabled
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#16A34A]'
                      : 'bg-white border-[#E2E8F0] text-[#64748B]'
                  }`}
                >
                  {settings?.autoSafetyEnabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>
            </div>
          </div>

          <div className="mono-card p-6 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">Wokwi / ESP32 Ingestion Endpoint ({devices.length} nodes provisioned)</h3>
                <span className="text-xs font-mono text-[#64748B]">POST /api/sensors/data</span>
              </div>
              <Link to="/hardware" className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5" /> Open Full Wokwi Console
              </Link>
            </div>
            <textarea
              rows={7}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="mono-input w-full p-3 text-xs font-mono"
            />
            <button onClick={handleTestIngest} className="mono-btn-primary px-4 py-2.5 text-xs flex items-center gap-2">
              <Send className="h-3.5 w-3.5" /> Dispatch Sample ESP32 Payload
            </button>
          </div>
        </div>
      )}

      {activeTab === 'profile' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="mono-card p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <User className="h-4 w-4 text-[#0F172A]" /> Operator Account
            </h2>
            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Name</span>
                <span className="font-semibold text-[#0F172A]">{user?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Email</span>
                <span className="font-mono text-[#0F172A]">{user?.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Role</span>
                <span className="font-mono text-[#16A34A] font-medium">{user?.role}</span>
              </div>
            </div>
          </div>

          <div className="mono-card p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#0F172A]" /> Display &amp; Notification Preferences
            </h2>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div>
                  <div className="font-medium text-[#0F172A]">Table Spacing</div>
                  <div className="text-[#64748B]">Standard or compact row density</div>
                </div>
                <select
                  value={uiPrefs.density}
                  onChange={(e) => updatePref('density', e.target.value, 'smartmine_density')}
                  className="mono-input px-3 py-1.5 text-xs"
                >
                  <option value="standard">Standard</option>
                  <option value="compact">Compact</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <div>
                  <div className="font-medium text-[#0F172A]">Unread Alert Badges</div>
                  <div className="text-[#64748B]">Highlight unresolved incidents in navigation</div>
                </div>
                <input
                  type="checkbox"
                  checked={uiPrefs.desktopToasts}
                  onChange={(e) => updatePref('desktopToasts', e.target.checked, 'smartmine_toasts')}
                  className="accent-[#0F172A] h-4 w-4"
                />
              </label>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
}
