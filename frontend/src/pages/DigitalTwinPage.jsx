import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ExternalLink,
  Eye,
  Fan,
  HardHat,
  Info,
  Maximize2,
  Radio,
  RotateCcw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import { hasPerm } from '../utils/roleConfig';
import UnityTwinCanvas from '../digital-twin/UnityTwinCanvas';
import { unityBridge } from '../digital-twin/unityBridge';
import PageHeader from '../components/PageHeader';
import LiveStatusIndicator from '../components/LiveStatusIndicator';
import StatusBadge from '../components/StatusBadge';
import { ChartPanelSkeleton, DigitalTwinSkeleton } from '../components/Skeletons';
import AnimatedNumber from '../components/AnimatedNumber';
import { openExternalSimulator } from '../utils/externalSimulator';
import { EASE, SPRING, staggerContainer, staggerItem, tapScale } from '../utils/motion';

const ZONE_PRESET_MAP = {
  'ZONE-A': 'portal',
  'ZONE-B': 'extraction',
  'ZONE-C': 'conveyor',
  'ZONE-D': 'deep',
  'ZONE-E': 'ventilation',
};

const SCENARIOS = [
  { id: 'NORMAL', label: 'Normal Baseline' },
  { id: 'METHANE_WARNING', label: 'Methane Spike' },
  { id: 'CO_WARNING', label: 'CO Leak' },
  { id: 'HIGH_TEMP', label: 'High Temperature' },
  { id: 'HIGH_DUST', label: 'High Dust' },
  { id: 'VENTILATION_FAILURE', label: 'Ventilation Fault' },
  { id: 'MULTI_HAZARD', label: 'Multi-Hazard' },
];

export default function DigitalTwinPage() {
  const { user } = useAuth();
  const canControlSim = hasPerm(user, 'settings', 'manage');
  const canManageFans = hasPerm(user, 'equipment', 'manage');
  const canViewHardware = hasPerm(user, 'integrations', 'view');
  const [searchParams] = useSearchParams();
  const { mineStatus, sensors, zones, alerts, simStatus, socketConnected, initialLoading, refreshAll } = useMine();
  const pageContainerRef = useRef(null);

  const [selectedSensorId, setSelectedSensorId] = useState('SENSOR-003');
  const [selectedWorkerId, setSelectedWorkerId] = useState('WRK-101');
  const [selectedZoneId, setSelectedZoneId] = useState('ZONE-B');
  const [selectedFanId, setSelectedFanId] = useState('FAN-ZONE-B');
  const [equipment, setEquipment] = useState({ fans: [], machinery: [] });
  const [workers, setWorkers] = useState([]);

  const [isolateZoneId, setIsolateZoneId] = useState('ALL');
  const [cameraPreset, setCameraPreset] = useState('overview');
  const [layers, setLayers] = useState({
    showSensors: true,
    showLabels: true,
    showWorkers: true,
    showVehicles: true,
    showVentilation: true,
    showWarnings: true,
  });

  const [sensorHistory, setSensorHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [inspectorTab, setInspectorTab] = useState('sensor');
  const [wideViewport, setWideViewport] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() => new Date());
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const zParam = searchParams.get('zone');
    if (zParam && ['ZONE-A', 'ZONE-B', 'ZONE-C', 'ZONE-D', 'ZONE-E'].includes(zParam)) {
      setIsolateZoneId(zParam);
      setSelectedZoneId(zParam);
      setSelectedFanId(`FAN-${zParam}`);
      setInspectorTab('zone');
      if (ZONE_PRESET_MAP[zParam]) setCameraPreset(ZONE_PRESET_MAP[zParam]);
    }
  }, [searchParams]);

  const selectedSensor = sensors.find((s) => s.sensorId === selectedSensorId) || sensors[0];
  const selectedWorker = workers.find((w) => w.workerId === selectedWorkerId);
  const selectedZone = zones.find((z) => z.zoneId === selectedZoneId) || zones[0];
  const selectedFan =
    equipment.fans.find((f) => f.equipmentId === selectedFanId) ||
    equipment.fans.find((f) => f.zoneId === selectedZoneId);

  useEffect(() => {
    setLastSyncTime(new Date());
  }, [sensors, zones, workers]);

  useEffect(() => {
    api
      .get('/digital-twin/equipment')
      .then(({ data }) => setEquipment({ fans: data.fans || [], machinery: data.machinery || [] }))
      .catch(() => {});
    api
      .get('/digital-twin/workers')
      .then(({ data }) => setWorkers(data.workers || []))
      .catch(() => {});
  }, [simStatus?.scenario, mineStatus?.dataMode]);

  useEffect(() => {
    if (!selectedSensorId) return;
    setHistoryLoading(true);
    api
      .get(`/sensors/${selectedSensorId}?limit=20`)
      .then(({ data }) => {
        setSensorHistory(
          (data.history || []).map((r) => ({
            time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            value: r.value,
          }))
        );
      })
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [selectedSensorId]);

  useEffect(() => {
    if (!selectedSensor || selectedSensor.sensorId !== selectedSensorId || selectedSensor.latestValue == null) return;
    const timeLabel = new Date(selectedSensor.lastUpdated || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setSensorHistory((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].time === timeLabel && prev[prev.length - 1].value === selectedSensor.latestValue) {
        return prev;
      }
      return [...prev, { time: timeLabel, value: selectedSensor.latestValue }].slice(-20);
    });
  }, [selectedSensorId, selectedSensor?.latestValue, selectedSensor?.lastUpdated]);

  const handleSelectSensor = (id) => {
    setSelectedSensorId(id);
    setInspectorTab('sensor');
    unityBridge.focusSensor(id);
  };

  const handleSelectWorker = (id) => {
    setSelectedWorkerId(id);
    setInspectorTab('worker');
    unityBridge.focusTarget('worker', id);
  };

  const handleSelectFan = (fanId, zoneId) => {
    setSelectedFanId(fanId);
    if (zoneId) setSelectedZoneId(zoneId);
    setInspectorTab('fan');
    if (zoneId) unityBridge.focusZone(zoneId);
  };

  const handleSelectZone = (id) => {
    setSelectedZoneId(id);
    setSelectedFanId(`FAN-${id}`);
    setInspectorTab('zone');
    if (ZONE_PRESET_MAP[id]) setCameraPreset(ZONE_PRESET_MAP[id]);
    unityBridge.focusZone(id);
  };

  const handleFanToggle = async (zone) => {
    try {
      await api.post('/controls/simulate', {
        zoneId: zone.zoneId,
        targetType: 'VENTILATION_FAN',
        action: zone.ventilationActive ? 'DEACTIVATE' : 'ACTIVATE',
        value: zone.ventilationActive ? 25 : 100,
        reason: 'Digital Twin fan control',
      });
      setFeedback(`Updated fan speed for ${zone.zoneId}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Fan control failed');
    }
  };

  const handleScenario = async (scenario) => {
    try {
      await api.post('/simulation/scenario', { scenario });
      setFeedback(`Active simulation scenario: ${scenario.replace('_', ' ')}`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Scenario change failed');
    }
  };

  const toggleLayer = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const onlineSensors = sensors.filter((s) => s.connectionStatus === 'ONLINE').length;
  const onlineWorkers = workers.filter((w) => w.isInsideMine).length;
  const activeWarnings = alerts.filter((a) => a.status !== 'RESOLVED' && a.severity === 'WARNING').length;
  const criticalAlerts = alerts.filter((a) => a.status !== 'RESOLVED' && a.severity === 'CRITICAL').length;
  const operatingFans = equipment.fans.filter((f) => f.isOn).length;

  const sensorCrit = selectedSensor?.thresholds?.critical || 100;
  const sensorIsAwaiting = selectedSensor && (selectedSensor.status === 'OFFLINE' || selectedSensor.deviceId === 'AWAITING-WOKWI');
  const sensorPct = selectedSensor && !sensorIsAwaiting ? Math.max(4, Math.min(100, Math.round(((selectedSensor.latestValue || 0) / sensorCrit) * 100))) : 0;

  if (initialLoading && zones.length === 0) {
    return <DigitalTwinSkeleton />;
  }

  return (
    <div ref={pageContainerRef} className="space-y-4">
      <PageHeader
        title="3D Coal Mine Digital Twin"
        subtitle="Interactive subterranean model synchronized with live sensor, worker, and equipment telemetry"
        badge={<LiveStatusIndicator connected={socketConnected} mode={mineStatus?.dataMode || 'SIMULATION'} />}
        actions={
          <>
            {canControlSim && (
              <button
                type="button"
                onClick={openExternalSimulator}
                className="mono-btn-primary px-3 py-2 text-xs flex items-center gap-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" /> External Sensor Sim
              </button>
            )}
            {mineStatus?.dataMode === 'HARDWARE' ? (
              canViewHardware && (
                <Link to="/hardware" className="mono-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5" /> Wokwi Hardware Link
                </Link>
              )
            ) : canControlSim ? (
              <select
                value={simStatus?.scenario || 'NORMAL'}
                onChange={(e) => handleScenario(e.target.value)}
                className="mono-input px-3 py-2 text-xs font-medium"
              >
                {SCENARIOS.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    Test: {sc.label}
                  </option>
                ))}
              </select>
            ) : null}
            <button
              type="button"
              onClick={() => setWideViewport((v) => !v)}
              className="mono-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
            >
              <Maximize2 className="h-3.5 w-3.5" /> {wideViewport ? 'Split Inspector' : 'Wide 3D View'}
            </button>
            <button
              onClick={() => pageContainerRef.current?.requestFullscreen?.()}
              className="mono-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Fullscreen
            </button>
          </>
        }
      />

      {/* Black Monochrome Control Toolbar (#09090B) for Zone Selection & Visibility Toggles */}
      <div className="mono-dark-panel p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Zone Selection */}
        <div className="flex flex-wrap items-center gap-1.5">
          <motion.button
            whileTap={tapScale}
            onClick={() => {
              setIsolateZoneId('ALL');
              setCameraPreset('overview');
            }}
            className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              isolateZoneId === 'ALL' ? 'text-[#09090B] font-semibold' : 'bg-[#18181B] text-[#A1A1AA] hover:text-white'
            }`}
          >
            {isolateZoneId === 'ALL' && (
              <motion.span
                layoutId="twinZoneChipPill"
                transition={SPRING.macSnappy}
                className="absolute inset-0 rounded-lg bg-white shadow-sm"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10">All Zones</span>
          </motion.button>
          {zones.map((z) => {
            const isSel = isolateZoneId === z.zoneId;
            const dotCls =
              z.status === 'CRITICAL' ? 'bg-[#DC2626]' : z.status === 'WARNING' ? 'bg-[#D97706]' : 'bg-[#16A34A]';
            return (
              <motion.button
                key={z.zoneId}
                whileHover={{ y: -1 }}
                whileTap={tapScale}
                onClick={() => {
                  setIsolateZoneId(z.zoneId);
                  handleSelectZone(z.zoneId);
                }}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 transition-colors ${
                  isSel ? 'text-[#09090B] font-semibold' : 'bg-[#18181B] text-[#A1A1AA] hover:text-white'
                }`}
              >
                {isSel && (
                  <motion.span
                    layoutId="twinZoneChipPill"
                    transition={SPRING.macSnappy}
                    className="absolute inset-0 rounded-lg bg-white shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className={`relative z-10 h-2 w-2 rounded-full ${dotCls}`} />
                <span className="relative z-10">{z.zoneId}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Visibility Toggles: Sensors, Workers, Equipment, Ventilation, Hazards, Labels */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Eye className="h-3.5 w-3.5 text-[#A1A1AA] mr-1 hidden sm:inline" />
          {[
            ['showSensors', 'Sensors'],
            ['showWorkers', 'Workers'],
            ['showVehicles', 'Equipment'],
            ['showVentilation', 'Ventilation'],
            ['showWarnings', 'Hazards'],
            ['showLabels', 'Labels'],
          ].map(([key, label]) => (
            <motion.button
              key={key}
              whileHover={{ scale: 1.04 }}
              whileTap={tapScale}
              transition={SPRING.dock}
              onClick={() => toggleLayer(key)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                layers[key]
                  ? 'bg-white text-[#09090B] font-semibold shadow-sm'
                  : 'bg-[#18181B] text-[#A1A1AA] hover:text-white'
              }`}
            >
              {label}
            </motion.button>
          ))}
          <motion.button
            whileHover={{ rotate: -15 }}
            whileTap={tapScale}
            onClick={() => {
              setIsolateZoneId('ALL');
              setCameraPreset('overview');
              unityBridge.resetCamera();
            }}
            className="px-2.5 py-1.5 rounded-lg bg-[#18181B] hover:bg-[#27272A] text-[#D4D4D8] hover:text-white text-xs font-medium flex items-center gap-1"
          >
            <RotateCcw className="h-3 w-3" /> Reset
          </motion.button>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Larger 4K 3D Viewport (9 or 12 cols) + Selected-Object Inspector Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className={wideViewport ? 'xl:col-span-12' : 'xl:col-span-9'}>
          <UnityTwinCanvas
            sensors={sensors}
            zones={zones}
            workers={workers}
            selectedSensorId={selectedSensorId}
            isolateZoneId={isolateZoneId}
            layers={layers}
            cameraPreset={cameraPreset}
            wideViewport={wideViewport}
            onCameraPresetChange={setCameraPreset}
            onSelectSensor={handleSelectSensor}
            onSelectWorker={handleSelectWorker}
            onSelectFan={handleSelectFan}
            onSelectZone={handleSelectZone}
          />
        </div>

        {/* Selected-Object Inspector Panel */}
        <div className={`${wideViewport ? 'xl:col-span-12' : 'xl:col-span-3'} mono-card p-5 flex flex-col gap-4`}>
          <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#F4F4F5] border border-[#E4E4E7]">
            {[
              { id: 'sensor', label: 'Sensor', icon: Radio },
              { id: 'worker', label: 'Worker', icon: HardHat },
              { id: 'fan', label: 'Fan', icon: Fan },
              { id: 'zone', label: 'Zone', icon: Activity },
            ].map(({ id, label, icon: Icon }) => {
              const active = inspectorTab === id;
              return (
                <motion.button
                  key={id}
                  whileTap={tapScale}
                  onClick={() => setInspectorTab(id)}
                  className={`relative py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    active ? 'text-white' : 'text-[#52525B] hover:text-[#09090B]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="twinInspectorTabPill"
                      transition={SPRING.macSnappy}
                      className="absolute inset-0 rounded-md bg-[#18181B] shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </motion.button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
          {inspectorTab === 'sensor' && selectedSensor && (
            <motion.div
              key="inspector-sensor"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE.mac }}
              className="space-y-4 flex-1"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-mono font-semibold text-[#09090B]">{selectedSensor.sensorId}</div>
                  <h3 className="text-base font-semibold text-[#0F172A] truncate mt-0.5">{selectedSensor.name}</h3>
                  <div className="text-xs text-[#64748B]">
                    {selectedSensor.hardwareModel} • {selectedSensor.zoneId} •{' '}
                    <span className="font-mono">
                      {selectedSensor.lastUpdated ? new Date(selectedSensor.lastUpdated).toLocaleTimeString() : '—'}
                    </span>
                  </div>
                </div>
                <StatusBadge status={selectedSensor.status} />
              </div>

              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-2xl font-semibold font-mono text-[#0F172A]">
                    {sensorIsAwaiting ? (
                      <span className="text-[#64748B]">--</span>
                    ) : (
                      <>
                        {selectedSensor.latestValue} <span className="text-sm text-[#64748B]">{selectedSensor.unit}</span>
                      </>
                    )}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    {sensorIsAwaiting ? 'Awaiting Wokwi' : `Warn: ${selectedSensor.thresholds?.warning} • Crit: ${selectedSensor.thresholds?.critical}`}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      sensorIsAwaiting
                        ? 'bg-[#94A3B8]'
                        : selectedSensor.status === 'CRITICAL'
                        ? 'bg-[#DC2626]'
                        : selectedSensor.status === 'WARNING'
                        ? 'bg-[#D97706]'
                        : 'bg-[#16A34A]'
                    }`}
                    style={{ width: `${sensorPct}%` }}
                  />
                </div>
              </div>

              {historyLoading && sensorHistory.length === 0 ? (
                <ChartPanelSkeleton heightClass="h-44" showHeader={false} />
              ) : (
                <div className="h-44 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={sensorHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="time" stroke="#64748B" fontSize={10} />
                      <YAxis stroke="#64748B" fontSize={10} />
                      <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
                      {selectedSensor.thresholds?.warning && (
                        <ReferenceLine y={selectedSensor.thresholds.warning} stroke="#D97706" strokeDasharray="3 3" />
                      )}
                      <Line type="monotone" dataKey="value" name={selectedSensor.unit} stroke="#2563EB" strokeWidth={2.2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <select
                value={selectedSensor.sensorId}
                onChange={(e) => handleSelectSensor(e.target.value)}
                className="mono-input w-full px-3 py-2 text-xs"
              >
                {sensors.map((s) => (
                  <option key={s.sensorId} value={s.sensorId}>
                    {s.sensorId} — {s.name} ({s.zoneId})
                  </option>
                ))}
              </select>
            </motion.div>
          )}

          {inspectorTab === 'worker' && (
            <motion.div
              key="inspector-worker"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE.mac }}
              className="space-y-4 flex-1 text-xs"
            >
              {selectedWorker ? (
                <>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-mono font-semibold text-[#64748B]">{selectedWorker.workerId}</div>
                      <h3 className="text-base font-semibold text-[#0F172A] mt-0.5">{selectedWorker.name}</h3>
                      <div className="text-xs text-[#64748B]">{selectedWorker.designation}</div>
                    </div>
                    <StatusBadge status={selectedWorker.status} />
                  </div>
                  <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-[13px]">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Current Zone</span>
                      <span className="font-mono font-semibold text-[#0F172A]">
                        {selectedWorker.isInsideMine
                          ? selectedWorker.currentZoneId || selectedWorker.assignedZoneId
                          : 'Surface / Outside'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Assigned Zone (HR)</span>
                      <span className="font-mono text-[#0F172A]">{selectedWorker.assignedZoneId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">RFID Status</span>
                      <span className="font-mono font-medium text-[#0F172A]">
                        {selectedWorker.isInsideMine ? `INSIDE (${selectedWorker.rfidUid})` : 'OUTSIDE'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Last Checkpoint</span>
                      <span className="text-[#0F172A] text-right">{selectedWorker.lastCheckpoint}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Last RFID Scan</span>
                      <span className="font-mono text-[#0F172A]">
                        {selectedWorker.lastScanTime ? new Date(selectedWorker.lastScanTime).toLocaleTimeString() : '—'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-[#64748B]">
                    Note: Discrete RFID portal check-in placement (not continuous GPS tracking).
                  </p>
                </>
              ) : (
                <div className="text-[#64748B] text-sm">Select a worker pin or choose from the list below.</div>
              )}
              <select
                value={selectedWorkerId || ''}
                onChange={(e) => handleSelectWorker(e.target.value)}
                className="mono-input w-full px-3 py-2 text-xs"
              >
                {workers.map((w) => (
                  <option key={w.workerId} value={w.workerId}>
                    {w.workerId} — {w.name}
                  </option>
                ))}
              </select>
            </motion.div>
          )}

          {inspectorTab === 'fan' && (
            <motion.div
              key="inspector-fan"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE.mac }}
              className="space-y-4 flex-1 text-xs"
            >
              {selectedFan ? (
                <>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-mono font-semibold text-[#64748B]">{selectedFan.equipmentId}</div>
                      <h3 className="text-base font-semibold text-[#0F172A] mt-0.5">{selectedFan.name}</h3>
                      <div className="text-xs text-[#64748B]">Zone: {selectedFan.zoneId}</div>
                    </div>
                    <StatusBadge status={selectedFan.fault ? 'CRITICAL' : selectedFan.isOn ? 'ONLINE' : 'OFFLINE'} label={selectedFan.isOn ? 'ON' : 'OFF'} />
                  </div>
                  <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-[13px]">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Operating Mode</span>
                      <span className="font-mono text-[#0F172A]">{selectedFan.operatingMode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Fan Speed</span>
                      <span className="font-mono font-semibold text-[#0F172A]">{selectedFan.fanSpeedPercent}%</span>
                    </div>
                  </div>
                  {mineStatus?.hardwareLocked && (
                    <div className="p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px]">
                      Hardware Command Lock engaged in HARDWARE mode: fan relays are protected until unlocked in System Settings.
                    </div>
                  )}
                  {selectedZone && canManageFans && (
                    <button
                      onClick={() => handleFanToggle(selectedZone)}
                      disabled={mineStatus?.hardwareLocked}
                      className={`mono-btn-primary w-full py-2.5 text-xs ${mineStatus?.hardwareLocked ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      {selectedZone.ventilationActive ? 'Return Fan to Baseline Idle (25%)' : 'Activate Fan Boost (100%)'}
                    </button>
                  )}
                </>
              ) : (
                <div className="text-[#64748B] text-sm">Select any ventilation tower in the 3D scene.</div>
              )}
            </motion.div>
          )}

          {inspectorTab === 'zone' && selectedZone && (
            <motion.div
              key="inspector-zone"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE.mac }}
              className="space-y-4 flex-1 text-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-xs font-mono font-semibold text-[#64748B]">{selectedZone.zoneId}</div>
                  <h3 className="text-base font-semibold text-[#0F172A] mt-0.5">{selectedZone.name}</h3>
                  <div className="text-xs text-[#64748B]">Depth -{selectedZone.depthMeters}m</div>
                </div>
                <StatusBadge status={selectedZone.status} />
              </div>
              <p className="text-[13px] text-[#64748B] leading-relaxed">{selectedZone.description}</p>
              {mineStatus?.hardwareLocked && (
                <div className="p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[11px]">
                  Hardware Command Lock engaged: ventilation commands require SIMULATION mode or explicit unlock in Settings.
                </div>
              )}
              {canManageFans && (
                <button
                  onClick={() => handleFanToggle(selectedZone)}
                  disabled={mineStatus?.hardwareLocked}
                  className={`mono-btn-primary w-full py-2.5 text-xs ${mineStatus?.hardwareLocked ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  {selectedZone.ventilationActive ? 'Return Fan to Baseline Idle' : 'Boost Zone Ventilation (100%)'}
                </button>
              )}
            </motion.div>
          )}
          </AnimatePresence>

          <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
            <div className="text-xs font-semibold text-[#64748B] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" /> Recent Zone Alerts
              </span>
              <span className="font-mono text-[11px]">Sync: {lastSyncTime.toLocaleTimeString()}</span>
            </div>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {alerts.slice(0, 3).map((a) => (
                <div key={a.alertId} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs flex items-start gap-2">
                  <AlertTriangle className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${a.severity === 'CRITICAL' ? 'text-[#DC2626]' : 'text-[#D97706]'}`} />
                  <div className="min-w-0">
                    <div className="font-medium text-[#0F172A] truncate">{a.title}</div>
                    <div className="text-[11px] text-[#64748B]">{a.zoneId} • {a.status}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Live Telemetry Strip */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="mono-card px-5 py-3 grid grid-cols-2 sm:grid-cols-5 gap-3 text-[13px]"
      >
        <motion.div variants={staggerItem} className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[#16A34A]" />
          <span className="text-[#64748B]">Sensors:</span>
          <strong className="font-mono text-[#0F172A]">
            <AnimatedNumber value={onlineSensors} />/{sensors.length}
          </strong>
        </motion.div>
        <motion.div variants={staggerItem} className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#2563EB]" />
          <span className="text-[#64748B]">Workers Inside:</span>
          <strong className="font-mono text-[#0F172A]">
            <AnimatedNumber value={onlineWorkers} />/{workers.length}
          </strong>
        </motion.div>
        <motion.div variants={staggerItem} className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-[#D97706]" />
          <span className="text-[#64748B]">Warnings:</span>
          <strong className="font-mono text-[#D97706]">
            <AnimatedNumber value={activeWarnings} />
          </strong>
        </motion.div>
        <motion.div variants={staggerItem} className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
          <span className="text-[#64748B]">Critical:</span>
          <strong className="font-mono text-[#DC2626]">
            <AnimatedNumber value={criticalAlerts} />
          </strong>
        </motion.div>
        <motion.div variants={staggerItem} className="flex items-center gap-2">
          <Fan className="h-4 w-4 text-[#0891B2]" />
          <span className="text-[#64748B]">Fans Active:</span>
          <strong className="font-mono text-[#0891B2]">
            <AnimatedNumber value={operatingFans} />/{zones.length}
          </strong>
        </motion.div>
      </motion.div>

      <div className="text-xs text-[#71717A] flex items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 text-[#52525B]" />
          3D geometry synchronized with {mineStatus?.dataMode === 'HARDWARE' ? 'ESP32 hardware telemetry' : 'simulation pipeline'}.
        </span>
      </div>
    </div>
  );
}
