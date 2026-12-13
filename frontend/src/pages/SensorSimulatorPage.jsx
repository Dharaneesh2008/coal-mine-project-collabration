import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Fan,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Sliders,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSocket } from '../services/socket';
import StatusBadge from '../components/StatusBadge';
import api from '../services/api';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const DEVICE_ID = 'ESP32-WOKWI-01';
const DEVICE_KEY = 'esp32-dev-ingest-key-2026';

const CHANNEL_DEFS = [
  {
    key: 'METHANE',
    payloadField: 'methane',
    label: 'Methane (CH4)',
    model: 'MQ-4 Gas Sensor',
    color: '#4F46E5',
    badgeCls: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
    unit: 'ppm',
    min: 0,
    max: 2050,
    step: 10,
    bigStep: 100,
    warn: 800,
    crit: 1500,
    safeVal: 320,
    warnVal: 950,
    critVal: 1700,
  },
  {
    key: 'CO',
    payloadField: 'carbonMonoxide',
    label: 'Carbon Monoxide (CO)',
    model: 'MQ-7 Gas Sensor',
    color: '#E11D48',
    badgeCls: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    unit: 'ppm',
    min: 0,
    max: 150,
    step: 1,
    bigStep: 10,
    warn: 35,
    crit: 100,
    safeVal: 14,
    warnVal: 48,
    critVal: 118,
  },
  {
    key: 'TEMPERATURE',
    payloadField: 'temperature',
    label: 'Ambient Temperature',
    model: 'DHT22 Thermal',
    color: '#EA580C',
    badgeCls: 'bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]',
    unit: '°C',
    min: 15,
    max: 55,
    step: 0.5,
    bigStep: 2,
    warn: 34,
    crit: 40,
    safeVal: 27.5,
    warnVal: 35.5,
    critVal: 43,
  },
  {
    key: 'HUMIDITY',
    payloadField: 'humidity',
    label: 'Relative Humidity',
    model: 'DHT22 Hygrometer',
    color: '#0891B2',
    badgeCls: 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
    unit: '%',
    min: 20,
    max: 99,
    step: 1,
    bigStep: 5,
    warn: 80,
    crit: 90,
    safeVal: 60,
    warnVal: 82,
    critVal: 92,
  },
  {
    key: 'DUST',
    payloadField: 'dust',
    label: 'Airborne Dust (PM2.5)',
    model: 'PMS5003 Laser',
    color: '#7C3AED',
    badgeCls: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
    unit: 'µg/m³',
    min: 0,
    max: 320,
    step: 5,
    bigStep: 25,
    warn: 120,
    crit: 250,
    safeVal: 40,
    warnVal: 145,
    critVal: 275,
  },
  {
    key: 'AIR_QUALITY',
    payloadField: 'airQuality',
    label: 'Air Quality Index',
    model: 'MQ-135 Multi-Gas',
    color: '#0D9488',
    badgeCls: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]',
    unit: 'AQI',
    min: 0,
    max: 320,
    step: 5,
    bigStep: 25,
    warn: 150,
    crit: 250,
    safeVal: 65,
    warnVal: 175,
    critVal: 280,
  },
];

const CHANNEL_MAP = Object.fromEntries(CHANNEL_DEFS.map((c) => [c.key, c]));

const deviceClient = axios.create({
  baseURL: API_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    'x-device-id': DEVICE_ID,
    'x-device-key': DEVICE_KEY,
  },
});

function clampValue(val, min, max, step) {
  const clamped = Math.max(min, Math.min(max, Number(val) || 0));
  return step < 1 ? Math.round(clamped * 10) / 10 : Math.round(clamped);
}

function getSeverity(val, warn, crit) {
  if (val >= crit) return 'CRITICAL';
  if (val >= warn) return 'WARNING';
  return 'NORMAL';
}

export default function SensorSimulatorPage() {
  const [sensors, setSensors] = useState([]);
  const [zones, setZones] = useState([]);
  const [dataMode, setDataMode] = useState('HARDWARE');
  const [simRunning, setSimRunning] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);

  const [viewMode, setViewMode] = useState('channels'); // 'channels' | 'sensors'
  const [targetScope, setTargetScope] = useState('ALL');
  const [sensorZoneFilter, setSensorZoneFilter] = useState('ALL');
  const [autoSync, setAutoSync] = useState(true);
  const [streaming, setStreaming] = useState(false);

  const [channelValues, setChannelValues] = useState(() =>
    Object.fromEntries(CHANNEL_DEFS.map((c) => [c.key, c.safeVal]))
  );
  const [sensorDrafts, setSensorDrafts] = useState({});
  const [lastControls, setLastControls] = useState(null);
  const [packetLogs, setPacketLogs] = useState([]);
  const [bannerMsg, setBannerMsg] = useState('');
  const [sending, setSending] = useState(false);

  const debounceRef = useRef({});
  const channelValuesRef = useRef(channelValues);
  channelValuesRef.current = channelValues;

  const appendLog = useCallback((entry) => {
    setPacketLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        time: new Date().toLocaleTimeString(),
        ...entry,
      },
      ...prev.slice(0, 14),
    ]);
  }, []);

  const fetchDeviceState = useCallback(async () => {
    try {
      const { data } = await deviceClient.get('/sensors/device-state');
      const list = data.sensors || [];
      setSensors(list);
      setZones(data.zones || []);
      setDataMode(data.dataMode || 'HARDWARE');
      setSimRunning(Boolean(data.simulationRunning));

      const nextDrafts = {};
      const nextChannels = {};
      list.forEach((s) => {
        const meta = CHANNEL_MAP[s.category];
        const liveOrSafe =
          s.status !== 'OFFLINE' && s.deviceId !== 'AWAITING-WOKWI'
            ? s.latestValue
            : meta?.safeVal ?? 0;
        nextDrafts[s.sensorId] = liveOrSafe;
        if (meta && nextChannels[s.category] === undefined && s.status !== 'OFFLINE') {
          nextChannels[s.category] = s.latestValue;
        }
      });
      setSensorDrafts(nextDrafts);
      if (Object.keys(nextChannels).length > 0) {
        setChannelValues((prev) => ({ ...prev, ...nextChannels }));
      }
    } catch (err) {
      setBannerMsg(err.response?.data?.error || 'Could not reach Smart Mine backend API.');
    }
  }, []);

  useEffect(() => {
    document.title = 'External Sensor Simulator — SMART MINE';
    fetchDeviceState();

    const socket = getSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onSensorUpdate = ({ sensor }) => {
      if (!sensor) return;
      setSensors((prev) => prev.map((s) => (s.sensorId === sensor.sensorId ? sensor : s)));
      if (sensor.status !== 'OFFLINE' && sensor.deviceId !== 'AWAITING-WOKWI') {
        setSensorDrafts((prev) => ({ ...prev, [sensor.sensorId]: sensor.latestValue }));
      }
    };

    const onZoneUpdate = (zone) => {
      if (!zone) return;
      setZones((prev) => prev.map((z) => (z.zoneId === zone.zoneId ? zone : z)));
    };

    const onSettingsUpdate = (settings) => {
      if (!settings) return;
      setDataMode(settings.dataMode || 'HARDWARE');
      setSimRunning(Boolean(settings.simulationRunning));
    };

    const onMineReset = () => fetchDeviceState();

    setSocketConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('sensor:update', onSensorUpdate);
    socket.on('zone:update', onZoneUpdate);
    socket.on('settings:update', onSettingsUpdate);
    socket.on('mine:reset', onMineReset);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('sensor:update', onSensorUpdate);
      socket.off('zone:update', onZoneUpdate);
      socket.off('settings:update', onSettingsUpdate);
      socket.off('mine:reset', onMineReset);
    };
  }, [fetchDeviceState]);

  const sendTelemetryPayload = useCallback(
    async (payload, summaryLabel) => {
      setSending(true);
      try {
        const { data } = await deviceClient.post('/sensors/data', {
          deviceId: DEVICE_ID,
          ...payload,
        });
        setLastControls(data.controls || null);
        appendLog({
          ok: true,
          summary: summaryLabel,
          controls: data.controls,
        });
      } catch (err) {
        const msg = err.response?.data?.error || err.message;
        setBannerMsg(msg);
        appendLog({ ok: false, summary: `${summaryLabel} -> ${msg}` });
      } finally {
        setSending(false);
      }
    },
    [appendLog]
  );

  const buildAllChannelsPayload = useCallback(
    (valuesObj) => {
      const body = { zoneId: targetScope };
      CHANNEL_DEFS.forEach((c) => {
        body[c.payloadField] = valuesObj[c.key];
      });
      return body;
    },
    [targetScope]
  );

  const handleChannelChange = (channelKey, rawVal, immediate = false) => {
    if (rawVal === '' || Number.isNaN(Number(rawVal))) return;
    const meta = CHANNEL_MAP[channelKey];
    if (!meta) return;
    const nextVal = clampValue(rawVal, meta.min, meta.max, meta.step);

    setChannelValues((prev) => ({ ...prev, [channelKey]: nextVal }));

    if (!autoSync) return;

    const timerKey = `ch-${channelKey}`;
    clearTimeout(debounceRef.current[timerKey]);
    debounceRef.current[timerKey] = setTimeout(
      () => {
        sendTelemetryPayload(
          {
            zoneId: targetScope,
            [meta.payloadField]: nextVal,
          },
          `${meta.label} (${targetScope}) = ${nextVal} ${meta.unit}`
        );
      },
      immediate ? 0 : 120
    );
  };

  const handleSensorChange = (sensor, rawVal, immediate = false) => {
    if (rawVal === '' || Number.isNaN(Number(rawVal))) return;
    const meta = CHANNEL_MAP[sensor.category] || { min: 0, max: 1000, step: 1 };
    const nextVal = clampValue(rawVal, meta.min, meta.max, meta.step);

    setSensorDrafts((prev) => ({ ...prev, [sensor.sensorId]: nextVal }));

    if (!autoSync) return;

    const timerKey = `s-${sensor.sensorId}`;
    clearTimeout(debounceRef.current[timerKey]);
    debounceRef.current[timerKey] = setTimeout(
      () => {
        sendTelemetryPayload(
          {
            sensorId: sensor.sensorId,
            value: nextVal,
          },
          `${sensor.sensorId} (${sensor.zoneId}) = ${nextVal} ${sensor.unit}`
        );
      },
      immediate ? 0 : 120
    );
  };

  const handleApplyPreset = (presetType) => {
    const next = {};
    CHANNEL_DEFS.forEach((c) => {
      next[c.key] =
        presetType === 'SAFE' ? c.safeVal : presetType === 'WARN' ? c.warnVal : c.critVal;
    });
    setChannelValues(next);
    sendTelemetryPayload(buildAllChannelsPayload(next), `Preset ${presetType} -> ${targetScope}`);
  };

  const handlePushAll = () => {
    sendTelemetryPayload(
      buildAllChannelsPayload(channelValuesRef.current),
      `Manual sync all channels (${targetScope})`
    );
  };

  const handlePauseDemoSim = async () => {
    try {
      const { data } = await api.post('/controls/hardware-mode/activate', { clearDemoValues: true });
      setBannerMsg(data.message || 'Demo simulator stopped; ready for external live inputs.');
      fetchDeviceState();
    } catch (err) {
      setBannerMsg(
        err.response?.data?.error || 'Sign in on the main dashboard first to reset database history.'
      );
    }
  };

  useEffect(() => {
    if (!streaming) return undefined;
    const id = setInterval(() => {
      sendTelemetryPayload(
        buildAllChannelsPayload(channelValuesRef.current),
        `Live stream heartbeat (${targetScope})`
      );
    }, 2000);
    return () => clearInterval(id);
  }, [streaming, buildAllChannelsPayload, sendTelemetryPayload, targetScope]);

  const filteredSensors = useMemo(() => {
    if (sensorZoneFilter === 'ALL') return sensors;
    return sensors.filter((s) => s.zoneId === sensorZoneFilter);
  }, [sensors, sensorZoneFilter]);

  const activeFanCount = zones.filter((z) => z.ventilationActive).length;
  const activeBuzzerCount = zones.filter((z) => z.buzzerActive).length;
  const anyCritical = zones.some((z) => z.status === 'CRITICAL');
  const anyWarning = zones.some((z) => z.status === 'WARNING');
  const overallStatus = anyCritical ? 'CRITICAL' : anyWarning ? 'WARNING' : 'NORMAL';

  return (
    <div className="min-h-screen bg-[#F4F4F5] text-[#09090B]">
      {/* Black Monochrome Command Header */}
      <header className="sticky top-0 z-30 bg-[#09090B] text-white border-b border-[#27272A] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-white text-[#09090B] flex items-center justify-center shrink-0 shadow-sm">
            <Sliders className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight truncate">
                SMART MINE — External Sensor Simulator
              </h1>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#18181B] border border-[#27272A] text-[10px] font-mono text-[#E4E4E7]">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    socketConnected ? 'bg-[#16A34A]' : 'bg-[#D97706]'
                  }`}
                />
                {socketConnected ? 'SYNCED' : 'CONNECTING'}
              </span>
            </div>
            <p className="text-[11px] text-[#94A3B8] truncate">
              Increase or decrease sensor values below to stream live updates directly to the Digital Twin
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setAutoSync((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 ${
              autoSync
                ? 'bg-[#16A34A] border-[#16A34A] text-white shadow-sm'
                : 'bg-[#1E293B] border-[#334155] text-[#CBD5E1]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Auto-Sync: {autoSync ? 'ON' : 'OFF'}</span>
          </button>

          <button
            onClick={() => setStreaming((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 ${
              streaming
                ? 'bg-white text-[#09090B] border-white shadow-sm'
                : 'bg-[#18181B] border-[#27272A] text-white hover:bg-[#27272A]'
            }`}
          >
            {streaming ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{streaming ? 'Stop 2s Stream' : 'Start 2s Stream'}</span>
          </button>

          <Link
            to="/"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] border border-[#27272A] text-xs font-medium text-[#FAFAFA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-5">
        {simRunning && (
          <div className="p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0" />
              <span>
                Built-in background simulator is currently <strong>RUNNING</strong> ({dataMode}). Pause it so your manual slider values are not overwritten by automatic demo ticks.
              </span>
            </div>
            <button onClick={handlePauseDemoSim} className="mono-btn-primary px-3.5 py-2 text-xs shrink-0">
              Pause Background Simulator
            </button>
          </div>
        )}

        {bannerMsg && (
          <div className="p-3 rounded-lg bg-white border border-[#E2E8F0] text-xs text-[#0F172A] flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
              {bannerMsg}
            </span>
            <button onClick={() => setBannerMsg('')} className="text-[#71717A] hover:text-[#09090B]" aria-label="Dismiss">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Quick Actions, Target Selector & Actuator Feedback Bar */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-8 mono-card p-4 flex flex-col justify-between gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 bg-[#F4F4F5] p-1 rounded-lg border border-[#E4E4E7] text-xs">
                <button
                  onClick={() => setViewMode('channels')}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    viewMode === 'channels' ? 'bg-[#18181B] text-white shadow-sm' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  6 Channel Controls (Mine / Zone)
                </button>
                <button
                  onClick={() => setViewMode('sensors')}
                  className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                    viewMode === 'sensors' ? 'bg-[#18181B] text-white shadow-sm' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  Individual Nodes ({sensors.length})
                </button>
              </div>

              {viewMode === 'channels' ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#64748B]">Apply To:</span>
                  <select
                    value={targetScope}
                    onChange={(e) => setTargetScope(e.target.value)}
                    className="mono-input px-3 py-1.5 text-xs font-mono font-medium"
                  >
                    <option value="ALL">ALL ZONES (All 13 Sensors)</option>
                    {zones.map((z) => (
                      <option key={z.zoneId} value={z.zoneId}>
                        {z.zoneId} — {z.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#64748B]">Filter Zone:</span>
                  <select
                    value={sensorZoneFilter}
                    onChange={(e) => setSensorZoneFilter(e.target.value)}
                    className="mono-input px-3 py-1.5 text-xs font-mono font-medium"
                  >
                    <option value="ALL">All Zones ({sensors.length})</option>
                    {zones.map((z) => (
                      <option key={z.zoneId} value={z.zoneId}>
                        {z.zoneId}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#64748B] font-medium mr-1">Quick Presets:</span>
                <button
                  onClick={() => handleApplyPreset('SAFE')}
                  className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" /> Safe Baseline
                </button>
                <button
                  onClick={() => handleApplyPreset('WARN')}
                  className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Warning Thresholds
                </button>
                <button
                  onClick={() => handleApplyPreset('CRIT')}
                  className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <span className="h-2 w-2 rounded-full bg-[#DC2626]" /> Critical Emergency
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handlePushAll}
                  disabled={sending}
                  className="mono-btn-primary px-3.5 py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sending ? 'Sending...' : 'Push All Now'}</span>
                </button>
                <button
                  onClick={handlePauseDemoSim}
                  title="Reset all mine sensors to Awaiting Input and purge readings"
                  className="mono-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Mine Safety Response Summary */}
          <div className="xl:col-span-4 mono-card p-4 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5" /> Live Mine Actuator Response
              </span>
              <StatusBadge status={overallStatus} size="xs" />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[#64748B]">
                  <Fan className="h-3.5 w-3.5 text-[#0F172A]" /> Fans Active
                </span>
                <span className="font-mono font-semibold text-[#0F172A]">
                  {activeFanCount} / {zones.length}
                </span>
              </div>

              <div
                className={`p-2.5 rounded-lg border flex items-center justify-between ${
                  activeBuzzerCount > 0 || lastControls?.buzzerActive
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5" /> Alarm Buzzer
                </span>
                <span className="font-mono font-semibold">
                  {activeBuzzerCount > 0 || lastControls?.buzzerActive ? 'ACTIVE' : 'OFF'}
                </span>
              </div>
            </div>

            <div className="text-[11px] font-mono text-[#64748B] flex items-center justify-between">
              <span>Node: {DEVICE_ID}</span>
              <span>Mode: {dataMode}</span>
            </div>
          </div>
        </div>

        {/* Main Simulation Sliders Grid */}
        {viewMode === 'channels' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {CHANNEL_DEFS.map((ch) => {
              const val = channelValues[ch.key] ?? ch.safeVal;
              const sev = getSeverity(val, ch.warn, ch.crit);
              const pct = Math.max(0, Math.min(100, ((val - ch.min) / (ch.max - ch.min)) * 100));
              const barCls =
                sev === 'CRITICAL' ? 'bg-[#DC2626]' : sev === 'WARNING' ? 'bg-[#D97706]' : 'bg-[#16A34A]';

              return (
                <div key={ch.key} className="mono-card p-5 space-y-4 relative overflow-hidden">
                  <div className="absolute left-0 top-0 bottom-0 w-1" style={{ backgroundColor: ch.color }} />
                  <div className="flex items-start justify-between gap-2 pl-1">
                    <div>
                      <span className={`inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded border ${ch.badgeCls}`}>
                        {ch.model}
                      </span>
                      <h2 className="text-sm font-semibold text-[#0F172A] mt-1.5">{ch.label}</h2>
                    </div>
                    <StatusBadge status={sev} size="xs" />
                  </div>

                  {/* Large Readout + Direct Input */}
                  <div className="flex items-center justify-between gap-3 pl-1">
                    <div className="text-2xl font-mono font-semibold text-[#0F172A]">
                      {val} <span className="text-sm font-normal text-[#64748B]">{ch.unit}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={ch.min}
                        max={ch.max}
                        step={ch.step}
                        value={val}
                        onChange={(e) => handleChannelChange(ch.key, e.target.value, false)}
                        className="mono-input w-24 px-2.5 py-1.5 text-xs font-mono text-right"
                      />
                    </div>
                  </div>

                  {/* Threshold Bar */}
                  <div className="space-y-1 pl-1">
                    <div className="h-2 w-full rounded-full bg-[#F1F5F9] border border-[#E2E8F0] overflow-hidden">
                      <div className={`h-full transition-all duration-150 ${barCls}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-[#64748B]">
                      <span>{ch.min}</span>
                      <span>Warn {ch.warn}</span>
                      <span>Crit {ch.crit}</span>
                      <span>{ch.max}</span>
                    </div>
                  </div>

                  {/* Tactile Slider */}
                  <input
                    type="range"
                    min={ch.min}
                    max={ch.max}
                    step={ch.step}
                    value={val}
                    style={{ accentColor: ch.color }}
                    onChange={(e) => handleChannelChange(ch.key, e.target.value, false)}
                    className="w-full cursor-pointer pl-1"
                  />

                  {/* Increase / Decrease Buttons */}
                  <div className="grid grid-cols-4 gap-2 pt-1">
                    <button
                      onClick={() => handleChannelChange(ch.key, val - ch.bigStep, true)}
                      className="mono-btn-secondary py-2 text-xs font-mono font-semibold flex items-center justify-center gap-0.5"
                    >
                      <Minus className="h-3 w-3" />
                      {ch.bigStep}
                    </button>
                    <button
                      onClick={() => handleChannelChange(ch.key, val - ch.step, true)}
                      className="mono-btn-secondary py-2 text-xs font-mono font-semibold flex items-center justify-center gap-0.5"
                    >
                      <Minus className="h-3 w-3" />
                      {ch.step}
                    </button>
                    <button
                      onClick={() => handleChannelChange(ch.key, val + ch.step, true)}
                      className="mono-btn-primary py-2 text-xs font-mono font-semibold flex items-center justify-center gap-0.5"
                    >
                      <Plus className="h-3 w-3" />
                      {ch.step}
                    </button>
                    <button
                      onClick={() => handleChannelChange(ch.key, val + ch.bigStep, true)}
                      className="mono-btn-primary py-2 text-xs font-mono font-semibold flex items-center justify-center gap-0.5"
                    >
                      <Plus className="h-3 w-3" />
                      {ch.bigStep}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredSensors.map((s) => {
              const meta = CHANNEL_MAP[s.category] || {
                min: 0,
                max: (s.thresholds?.critical || 100) * 1.4,
                step: 1,
                bigStep: 10,
                warn: s.thresholds?.warning || 50,
                crit: s.thresholds?.critical || 100,
              };
              const val = sensorDrafts[s.sensorId] ?? s.latestValue ?? 0;
              const sev = s.status === 'OFFLINE' ? 'OFFLINE' : getSeverity(val, s.thresholds?.warning ?? meta.warn, s.thresholds?.critical ?? meta.crit);
              const pct = Math.max(0, Math.min(100, ((val - meta.min) / (meta.max - meta.min)) * 100));
              const barCls =
                sev === 'CRITICAL'
                  ? 'bg-[#DC2626]'
                  : sev === 'WARNING'
                  ? 'bg-[#D97706]'
                  : sev === 'OFFLINE'
                  ? 'bg-[#94A3B8]'
                  : 'bg-[#16A34A]';

              return (
                <div key={s.sensorId} className="mono-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#64748B]">
                        <span className="font-semibold text-[#0F172A]">{s.sensorId}</span>
                        <span>•</span>
                        <span>{s.zoneId}</span>
                        <span>•</span>
                        <span>{s.hardwareModel}</span>
                      </div>
                      <h3 className="text-sm font-semibold text-[#0F172A] truncate mt-0.5">{s.name}</h3>
                    </div>
                    <StatusBadge status={sev} size="xs" />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xl font-mono font-semibold text-[#0F172A]">
                      {val} <span className="text-xs font-normal text-[#64748B]">{s.unit}</span>
                    </span>
                    <input
                      type="number"
                      min={meta.min}
                      max={meta.max}
                      step={meta.step}
                      value={val}
                      onChange={(e) => handleSensorChange(s, e.target.value, false)}
                      className="mono-input w-20 px-2 py-1 text-xs font-mono text-right"
                    />
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#F1F5F9] border border-[#E2E8F0] overflow-hidden">
                    <div className={`h-full transition-all duration-150 ${barCls}`} style={{ width: `${pct}%` }} />
                  </div>

                  <input
                    type="range"
                    min={meta.min}
                    max={meta.max}
                    step={meta.step}
                    value={val}
                    style={{ accentColor: meta.color || '#2563EB' }}
                    onChange={(e) => handleSensorChange(s, e.target.value, false)}
                    className="w-full cursor-pointer"
                  />

                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      onClick={() => handleSensorChange(s, val - meta.bigStep, true)}
                      className="mono-btn-secondary py-1.5 text-xs font-mono"
                    >
                      -{meta.bigStep}
                    </button>
                    <button
                      onClick={() => handleSensorChange(s, val - meta.step, true)}
                      className="mono-btn-secondary py-1.5 text-xs font-mono"
                    >
                      -{meta.step}
                    </button>
                    <button
                      onClick={() => handleSensorChange(s, val + meta.step, true)}
                      className="mono-btn-primary py-1.5 text-xs font-mono"
                    >
                      +{meta.step}
                    </button>
                    <button
                      onClick={() => handleSensorChange(s, val + meta.bigStep, true)}
                      className="mono-btn-primary py-1.5 text-xs font-mono"
                    >
                      +{meta.bigStep}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Grid: Live Zone Status & Real-Time Transmission Log */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6 mono-card p-4 space-y-3">
            <h2 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 uppercase tracking-wider">
              <ShieldAlert className="h-3.5 w-3.5" /> Live Zone Ventilation &amp; Hazard Status
            </h2>
            <div className="space-y-2">
              {zones.map((z) => (
                <div
                  key={z.zoneId}
                  className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-[#0F172A]">{z.zoneId}</span>
                    <span className="text-[#64748B] ml-2">{z.name}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] text-[#64748B]">
                      Fan: {z.fanSpeedPercent ?? 0}% {z.buzzerActive ? '• BUZZER' : ''}
                    </span>
                    <StatusBadge status={z.status} size="xs" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 mono-card p-4 space-y-3">
            <h2 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5 uppercase tracking-wider">
              <Activity className="h-3.5 w-3.5" /> Real-Time Telemetry Transmission Log
            </h2>
            <div className="space-y-1.5 max-h-56 overflow-y-auto font-mono text-[11px]">
              {packetLogs.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] font-sans text-xs">
                  Move any slider or click +/- above to transmit live sensor values to the main Smart Mine project.
                </div>
              ) : (
                packetLogs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-2 rounded border flex items-center justify-between gap-2 ${
                      log.ok
                        ? 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                    }`}
                  >
                    <span className="truncate">
                      [{log.time}] {log.summary}
                    </span>
                    {log.controls && (
                      <span className="shrink-0 text-[#64748B]">
                        {log.controls.zoneStatus} • Fan {log.controls.fanSpeedPercent}%
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
