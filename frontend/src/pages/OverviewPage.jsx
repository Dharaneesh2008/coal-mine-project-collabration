import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  Radio,
  AlertTriangle,
  ShieldAlert,
  Fan,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Wrench,
  Activity,
  Box,
  MapPin,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useMine } from '../contexts/MineContext';
import { hasPerm } from '../utils/roleConfig';
import { DURATION, EASE, hoverLift, hoverSlideRight, sectionReveal, SPRING, staggerContainer, staggerItem, tapScale } from '../utils/motion';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import ErrorState from '../components/ErrorState';
import TiltSurface from '../components/TiltSurface';
import { ChartPanelSkeleton, OverviewSkeleton } from '../components/Skeletons';
import { openExternalSimulator } from '../utils/externalSimulator';

const METRIC_TABS = [
  { id: 'methane', label: 'Methane (CH4)', unit: 'ppm', warn: 800, color: '#4F46E5' },
  { id: 'co', label: 'CO Level', unit: 'ppm', warn: 35, color: '#E11D48' },
  { id: 'dust', label: 'Dust (PM)', unit: 'µg/m³', warn: 120, color: '#7C3AED' },
  { id: 'climate', label: 'Temp & Humidity', unit: '°C / %', color: '#EA580C' },
];

export default function OverviewPage() {
  const { user } = useAuth();
  const canControlSim = hasPerm(user, 'settings', 'manage');
  const canViewTwin = hasPerm(user, 'digitalTwin', 'view');
  const canAckAlerts = hasPerm(user, 'alerts', 'edit');
  const navigate = useNavigate();
  const { mineStatus, sensors, zones, workers, alerts, simStatus, socketConnected, initialLoading, refreshAll } = useMine();
  const [trendData, setTrendData] = useState([]);
  const [trendLoading, setTrendLoading] = useState(true);
  const [trendError, setTrendError] = useState('');
  const [equipment, setEquipment] = useState({ fans: [], machinery: [] });
  const [activeMetric, setActiveMetric] = useState('methane');
  const trendRequestActive = useRef(false);
  const componentActive = useRef(true);

  const kpis = mineStatus?.kpis || {
    totalWorkers: workers.length,
    workersInside: workers.filter((w) => w.isInsideMine).length,
    totalSensors: sensors.length,
    onlineSensors: sensors.filter((s) => s.connectionStatus === 'ONLINE').length,
    activeWarnings: alerts.filter((a) => a.status !== 'RESOLVED' && a.severity === 'WARNING').length,
    criticalIncidents: alerts.filter((a) => a.status !== 'RESOLVED' && a.severity === 'CRITICAL').length,
    avgTemperature: 0,
    peakMethane: 0,
    peakCO: 0,
    avgDust: 0,
    avgHumidity: 0,
    activeVentilationZones: zones.filter((z) => z.ventilationActive).length,
    totalZones: zones.length,
  };

  const loadTrend = useCallback(async () => {
    if (trendRequestActive.current) return;
    trendRequestActive.current = true;
    try {
      const { data } = await api.get('/sensors/history?limit=150');
      if (!componentActive.current) return;
      const grouped = {};
      for (const r of [...(data.readings || [])].reverse()) {
        const label = new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (!grouped[label]) grouped[label] = { time: label };
        if (r.category === 'METHANE') grouped[label].methane = r.value;
        if (r.category === 'CO') grouped[label].co = r.value;
        if (r.category === 'TEMPERATURE') grouped[label].temp = r.value;
        if (r.category === 'HUMIDITY') grouped[label].humidity = r.value;
        if (r.category === 'DUST') grouped[label].dust = r.value;
      }
      setTrendData(Object.values(grouped).slice(-24));
      setTrendError('');
    } catch (error) {
      console.error('Failed to load sensor trend history:', error);
      if (componentActive.current) setTrendError('Unable to load live sensor trend history.');
    } finally {
      trendRequestActive.current = false;
      if (componentActive.current) setTrendLoading(false);
    }
  }, []);

  useEffect(() => {
    componentActive.current = true;
    let timeoutId;
    const refreshTrend = async () => {
      await loadTrend();
      if (componentActive.current) timeoutId = setTimeout(refreshTrend, 15000);
    };
    refreshTrend();

    api
      .get('/digital-twin/equipment')
      .then(({ data }) => {
        if (componentActive.current) setEquipment({ fans: data.fans || [], machinery: data.machinery || [] });
      })
      .catch((error) => console.error('Failed to load equipment summary:', error));

    return () => {
      componentActive.current = false;
      clearTimeout(timeoutId);
    };
  }, [loadTrend]);

  const handleQuickAck = async (alertId) => {
    try {
      await api.post(`/alerts/${alertId}/acknowledge`);
      refreshAll();
    } catch {
      // handled gracefully
    }
  };

  const handleQuickScenario = async (scenario) => {
    await api.post('/simulation/scenario', { scenario }).catch(() => {});
    refreshAll();
  };

  const mineStatusLabel = mineStatus?.mineOperationalStatus || 'NOMINAL';
  const activeAlertsTotal = kpis.activeWarnings + kpis.criticalIncidents;
  const unresolvedAlerts = alerts.filter((a) => a.status !== 'RESOLVED');
  const recentRfid = mineStatus?.recentRfid || [];
  const currentTabMeta = METRIC_TABS.find((t) => t.id === activeMetric) || METRIC_TABS[0];
  const nominalSensors = sensors.filter((s) => s.status === 'NORMAL' || s.status === 'OFFLINE').length;
  const safetyScore = sensors.length > 0 ? Math.max(12, Math.round((nominalSensors / sensors.length) * 100 - kpis.criticalIncidents * 8)) : 100;
  const gaugeRadius = 32;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeStroke =
    mineStatusLabel === 'CRITICAL' ? '#DC2626' : mineStatusLabel === 'WARNING' ? '#D97706' : '#16A34A';

  if (initialLoading && zones.length === 0 && sensors.length === 0) {
    return <OverviewSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mine Operations Overview"
        subtitle="Unified monitoring across underground zones, sensors, workforce check-ins, and equipment"
        badge={
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-medium ${
                socketConnected
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
                  : 'bg-[#F4F4F5] border-[#D4D4D8] text-[#52525B]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketConnected ? 'bg-[#16A34A] sm-pulse-safe' : 'bg-[#71717A]'
                }`}
              />
              {socketConnected ? 'Live Stream' : 'Frozen · Reconnecting'}
            </span>
            <StatusBadge status={mineStatusLabel} />
          </div>
        }
        actions={
          <>
            {canControlSim && (
              <button
                type="button"
                onClick={openExternalSimulator}
                className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>External Sensor Sim</span>
              </button>
            )}
            {mineStatus?.dataMode === 'HARDWARE' ? (
              hasPerm(user, 'integrations', 'view') && (
                <Link to="/hardware" className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5" />
                  <span>Wokwi Connection</span>
                </Link>
              )
            ) : canControlSim ? (
              <select
                value={simStatus?.scenario || 'NORMAL'}
                onChange={(e) => handleQuickScenario(e.target.value)}
                className="mono-input px-3 py-2 text-xs font-medium"
              >
                <option value="NORMAL">Scenario: Normal</option>
                <option value="METHANE_WARNING">Scenario: Methane Spike</option>
                <option value="CO_WARNING">Scenario: CO Warning</option>
                <option value="HIGH_DUST">Scenario: High Dust</option>
                <option value="VENTILATION_FAILURE">Scenario: Fan Fault</option>
              </select>
            ) : null}
            {canViewTwin && (
              <Link to="/digital-twin" className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-2">
                <span>Full 3D Twin</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </>
        }
      />

      {/* Executive Command Hero Strip: Animated Radial Safety Gauge & Atmospheric Peaks */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={SPRING.mac}
        className="mono-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 overflow-hidden relative"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative h-20 w-20 shrink-0 flex items-center justify-center">
            <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r={gaugeRadius} fill="none" stroke="#E4E4E7" strokeWidth="6" />
              <motion.circle
                cx="40"
                cy="40"
                r={gaugeRadius}
                fill="none"
                stroke={gaugeStroke}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={gaugeCirc}
                initial={{ strokeDashoffset: gaugeCirc }}
                animate={{ strokeDashoffset: gaugeCirc * (1 - Math.max(0, Math.min(100, safetyScore)) / 100) }}
                transition={{ duration: 0.9, ease: EASE.mac }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-base font-bold font-mono tabular-nums text-[#09090B]">{safetyScore}%</span>
              <span className="text-[9px] font-mono uppercase tracking-wider text-[#71717A]">Safety</span>
            </div>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono uppercase tracking-wider text-[#71717A]">
                Subterranean Telemetry Index
              </span>
              <StatusBadge status={mineStatusLabel} size="xs" />
            </div>
            <h2 className="text-base font-semibold text-[#09090B] truncate">
              {kpis.criticalIncidents > 0
                ? `${kpis.criticalIncidents} Critical Hazard${kpis.criticalIncidents > 1 ? 's' : ''} Require Immediate Triage`
                : kpis.activeWarnings > 0
                ? `${kpis.activeWarnings} Elevated Warning${kpis.activeWarnings > 1 ? 's' : ''} Under Active Monitoring`
                : 'All Monitored Mine Sectors Operating Within Safe Thresholds'}
            </h2>
            <p className="text-xs text-[#71717A]">
              Real-time atmospheric aggregation across {zones.length} underground sectors &amp; {kpis.onlineSensors} active telemetry channels.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
          {[
            { label: 'Peak CH₄', val: `${kpis.peakMethane ?? 0} ppm`, alert: (kpis.peakMethane ?? 0) >= 800 },
            { label: 'Peak CO', val: `${kpis.peakCO ?? 0} ppm`, alert: (kpis.peakCO ?? 0) >= 35 },
            { label: 'Avg Temp', val: `${kpis.avgTemperature ?? 0} °C`, alert: (kpis.avgTemperature ?? 0) >= 34 },
            { label: 'Avg Dust', val: `${kpis.avgDust ?? 0} µg/m³`, alert: (kpis.avgDust ?? 0) >= 120 },
          ].map((item) => (
            <div
              key={item.label}
              className={`px-3.5 py-2.5 rounded-xl border text-left ${
                item.alert ? 'bg-[#FFFBEB] border-[#FDE68A]' : 'bg-[#FAFAFA] border-[#E4E4E7]'
              }`}
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#71717A]">{item.label}</div>
              <div className={`text-sm font-semibold font-mono tabular-nums mt-0.5 ${item.alert ? 'text-[#B45309]' : 'text-[#09090B]'}`}>
                {item.val}
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* 6 Summary Cards — staggered GPU-composited entry */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4"
      >
        <motion.div variants={staggerItem}>
          <MetricCard
            title="Workers Underground"
            value={`${kpis.workersInside} / ${kpis.totalWorkers}`}
            subtitle="RFID portal check-ins"
            icon={Users}
            tone="info"
            stale={!socketConnected}
            onClick={() => navigate('/workers')}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <MetricCard
            title="Active Sensors"
            value={`${kpis.onlineSensors} / ${kpis.totalSensors}`}
            subtitle={mineStatus?.dataMode === 'HARDWARE' ? 'Wokwi ESP32 live' : 'SIMULATION mode'}
            icon={Radio}
            tone={kpis.onlineSensors > 0 ? 'success' : 'cyan'}
            stale={!socketConnected}
            onClick={() => navigate('/sensors')}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <MetricCard
            title="Active Alerts"
            value={activeAlertsTotal}
            subtitle={`${kpis.activeWarnings} warning open`}
            icon={AlertTriangle}
            tone={activeAlertsTotal > 0 ? 'warning' : 'neutral'}
            stale={!socketConnected}
            onClick={() => navigate('/alerts')}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <MetricCard
            title="Critical Alerts"
            value={kpis.criticalIncidents}
            subtitle="Immediate response"
            icon={ShieldAlert}
            tone={kpis.criticalIncidents > 0 ? 'critical' : 'success'}
            stale={!socketConnected}
            onClick={() => navigate('/alerts')}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <MetricCard
            title="Ventilation Fans"
            value={`${kpis.activeVentilationZones} / ${kpis.totalZones}`}
            subtitle="Exhaust units active"
            icon={Fan}
            tone="cyan"
            stale={!socketConnected}
            onClick={() => navigate('/equipment')}
          />
        </motion.div>
        <motion.div variants={staggerItem}>
          <MetricCard
            title="Overall Mine Status"
            value={mineStatusLabel}
            subtitle="User & role governance"
            icon={ShieldCheck}
            tone={mineStatusLabel === 'CRITICAL' ? 'critical' : mineStatusLabel === 'WARNING' ? 'warning' : 'success'}
            stale={!socketConnected}
            onClick={() => navigate('/users')}
          />
        </motion.div>
      </motion.div>

      {/* Main Row: Mine Zone Health Matrix (no embedded 3D clutter) + Live Alerts Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <div className="xl:col-span-8 mono-card p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#09090B]" />
                <span>Sector Status</span>
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">
                Active gas, crew &amp; fan state across monitored sectors
              </p>
            </div>
            <Link to="/digital-twin" className="mono-btn-primary px-3.5 py-1.5 text-xs flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5" />
              <span>Open 3D Twin</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 flex-1">
            {zones.map((z) => {
              const zoneSensors = sensors.filter((s) => s.zoneId === z.zoneId);
              const onlineInZone = zoneSensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI');
              const zoneWorkers = workers.filter((w) => w.isInsideMine && (w.currentZoneId || w.assignedZoneId) === z.zoneId).length;
              const borderAccent =
                z.status === 'CRITICAL'
                  ? 'border-l-4 border-l-[#DC2626]'
                  : z.status === 'WARNING'
                  ? 'border-l-4 border-l-[#D97706]'
                  : 'border-l-4 border-l-[#16A34A]';

              return (
                <TiltSurface
                  key={z.zoneId}
                  maxTilt={4.5}
                  onClick={() => navigate(`/digital-twin?zone=${z.zoneId}`)}
                  className={`mac-spotlight-card p-4 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] hover:border-[#09090B] hover:bg-white hover:shadow-lg transition-all cursor-pointer flex flex-col justify-between gap-3 ${borderAccent}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono font-semibold text-[#09090B]">{z.zoneId}</div>
                      <h3 className="text-xs font-semibold text-[#09090B] truncate mt-0.5">{z.name}</h3>
                      <div className="text-[11px] text-[#71717A]">Depth -{z.depthMeters}m</div>
                    </div>
                    <StatusBadge status={z.status} size="xs" />
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <div className="p-2 rounded-lg bg-white border border-[#E4E4E7]">
                      <div className="text-[#71717A]">Nodes</div>
                      <div className="font-mono font-semibold text-[#09090B]">
                        {onlineInZone.length}/{zoneSensors.length}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E4E4E7]">
                      <div className="text-[#71717A]">Fan</div>
                      <div className="font-mono font-semibold text-[#0891B2]">{z.fanSpeedPercent ?? 0}%</div>
                    </div>
                    <div className="p-2 rounded-lg bg-white border border-[#E4E4E7]">
                      <div className="text-[#71717A]">Crew</div>
                      <div className="font-mono font-semibold text-[#09090B]">{zoneWorkers}</div>
                    </div>
                  </div>

                  {/* Animated Fan Airflow & Node Health Progress Bars */}
                  <div className="space-y-1.5">
                    <div className="h-1.5 w-full rounded-full bg-[#E4E4E7] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(4, Math.min(100, z.fanSpeedPercent ?? 0))}%` }}
                        transition={{ duration: 0.6, ease: EASE.mac }}
                        className="h-full rounded-full bg-[#0891B2]"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#E4E4E7] text-[#52525B]">
                    <span className="truncate">{z.buzzerActive ? 'Alarm Buzzer ACTIVE' : 'Buzzer Standby'}</span>
                    <span className="font-semibold text-[#09090B] shrink-0">Inspect 3D →</span>
                  </div>
                </TiltSurface>
              );
            })}
          </div>
        </div>

        {/* Live Alerts Panel */}
        <div className="xl:col-span-4 mono-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Live Alerts</h2>
              <p className="text-xs text-[#64748B] mt-0.5">{unresolvedAlerts.length} active or acknowledged</p>
            </div>
            <Link to="/alerts" className="text-xs font-semibold text-[#09090B] hover:underline">
              View All →
            </Link>
          </div>

          <div className="space-y-2.5 flex-1 max-h-[360px] overflow-y-auto">
            {unresolvedAlerts.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#ECFDF5]/60 border border-[#A7F3D0] text-center text-xs text-[#15803D]">
                No unresolved alerts. All zones are operating within safe thresholds.
              </div>
            ) : (
              unresolvedAlerts.slice(0, 6).map((a, idx) => (
                <motion.div
                  key={a.alertId}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  whileHover={hoverSlideRight}
                  transition={{ ...SPRING.macSoft, delay: Math.min(idx * 0.04, 0.2) }}
                  className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0F172A] truncate">{a.title}</span>
                    <StatusBadge status={a.severity} size="xs" />
                  </div>
                  <p className="text-[11px] text-[#475569] line-clamp-2">{a.message}</p>
                  <div className="flex items-center justify-between pt-1 text-[11px] text-[#64748B]">
                    <span className="font-mono">{a.zoneId} • {new Date(a.createdAt).toLocaleTimeString()}</span>
                    {a.status === 'ACTIVE' && canAckAlerts && (
                      <motion.button
                        whileTap={tapScale}
                        onClick={() => handleQuickAck(a.alertId)}
                        className="font-semibold text-[#09090B] hover:underline flex items-center gap-1"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Acknowledge
                      </motion.button>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Real-Time Trends Chart + Sensor Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 mono-card p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Real-Time Trends</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Live sensor history with warning threshold indicator</p>
            </div>
            <div className="flex flex-wrap gap-1 bg-[#F4F4F5] p-1 rounded-lg border border-[#E4E4E7]">
              {METRIC_TABS.map((tab) => {
                const isActive = activeMetric === tab.id;
                return (
                  <motion.button
                    key={tab.id}
                    whileTap={tapScale}
                    onClick={() => setActiveMetric(tab.id)}
                    className={`relative px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      isActive ? 'text-white' : 'text-[#52525B] hover:text-[#09090B]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="overviewMetricTab"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-md bg-[#18181B] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="h-64 w-full">
            {trendLoading && trendData.length === 0 ? (
              <ChartPanelSkeleton heightClass="h-64" showHeader={false} />
            ) : trendError ? (
              <ErrorState title="Trend Data Unavailable" message={trendError} onRetry={loadTrend} />
            ) : trendData.length === 0 ? (
              <div className="h-full rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] flex flex-col items-center justify-center text-center p-6 gap-2.5">
                <Activity className="h-6 w-6 text-[#2563EB]" />
                <div>
                  <div className="text-xs font-semibold text-[#0F172A]">Awaiting Live Sensor Stream</div>
                  <p className="text-[11px] text-[#64748B] mt-0.5">
                    Adjust values in the External Sensor Simulator or start Wokwi ESP32 to plot real-time curves.
                  </p>
                </div>
                <button onClick={openExternalSimulator} className="mono-btn-primary px-3.5 py-1.5 text-xs flex items-center gap-1.5">
                  <ExternalLink className="h-3.5 w-3.5" /> Open External Sensor Sim
                </button>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {activeMetric === 'climate' ? (
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                    <XAxis dataKey="time" stroke="#71717A" fontSize={11} />
                    <YAxis stroke="#71717A" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E4E4E7', borderRadius: '8px', fontSize: '12px', color: '#09090B' }} />
                    <Line type="monotone" dataKey="temp" name="Temperature (°C)" stroke="#EA580C" strokeWidth={2.2} dot={false} animationDuration={DURATION.chart} />
                    <Line type="monotone" dataKey="humidity" name="Humidity (%)" stroke="#0891B2" strokeWidth={2.2} dot={false} animationDuration={DURATION.chart} />
                  </LineChart>
                ) : (
                  <AreaChart data={trendData}>
                    <defs>
                      <linearGradient id="telemetryArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={currentTabMeta.color} stopOpacity={0.2} />
                        <stop offset="95%" stopColor={currentTabMeta.color} stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                    <XAxis dataKey="time" stroke="#71717A" fontSize={11} />
                    <YAxis stroke="#71717A" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E4E4E7', borderRadius: '8px', fontSize: '12px', color: '#09090B' }} />
                    {currentTabMeta.warn && (
                      <ReferenceLine
                        y={currentTabMeta.warn}
                        stroke="#D97706"
                        strokeDasharray="4 4"
                        label={{ value: `Warn ${currentTabMeta.warn}`, position: 'insideTopRight', fill: '#D97706', fontSize: 11 }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey={activeMetric}
                      name={`${currentTabMeta.label} (${currentTabMeta.unit})`}
                      stroke={currentTabMeta.color}
                      fill="url(#telemetryArea)"
                      strokeWidth={2.2}
                      animationDuration={DURATION.chart}
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Sensor Overview */}
        <motion.div
          variants={sectionReveal}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="xl:col-span-4 mono-card p-5 flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Sensor Overview</h2>
            <Link to="/sensors" className="text-xs font-semibold text-[#09090B] hover:underline">
              All Sensors →
            </Link>
          </div>
          <div className="space-y-2.5 flex-1">
            {sensors.slice(0, 5).map((s, idx) => {
              const isAwaiting = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI';
              return (
                <motion.div
                  key={s.sensorId}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  whileHover={hoverSlideRight}
                  transition={{ ...SPRING.macSoft, delay: idx * 0.04 }}
                  className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 cursor-pointer"
                  onClick={() => navigate('/sensors')}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">{s.name}</div>
                    <div className="text-[11px] font-mono text-[#64748B]">{s.sensorId} • {s.zoneId}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-semibold text-[#0F172A]">
                      {isAwaiting ? <span className="text-[#64748B]">--</span> : `${s.latestValue} ${s.unit}`}
                    </div>
                    <StatusBadge status={s.status} size="xs" />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Bottom Row: Worker Status Summary + Equipment Status */}
      <motion.div
        variants={sectionReveal}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.15 }}
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
      >
        <div className="mono-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Worker Status Summary</h2>
              <p className="text-xs text-[#64748B]">Discrete RFID portal entry &amp; exit logs</p>
            </div>
            <Link to="/workers" className="text-xs font-semibold text-[#09090B] hover:underline">
              Directory →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="p-3 rounded-lg bg-[#09090B] text-white border border-[#27272A]">
              <div className="text-xs text-[#A1A1AA] font-medium">Underground</div>
              <div className="text-xl font-mono font-semibold text-white mt-1">{kpis.workersInside}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7]">
              <div className="text-xs text-[#71717A]">Surface / Outside</div>
              <div className="text-xl font-mono font-semibold text-[#09090B] mt-1">
                {Math.max(0, kpis.totalWorkers - kpis.workersInside)}
              </div>
            </div>
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {recentRfid.slice(0, 4).map((r) => (
              <div key={r.eventId} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Activity className="h-3.5 w-3.5 text-[#0891B2] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-[#0F172A] truncate">{r.workerName}</div>
                    <div className="text-[11px] text-[#64748B] truncate">{r.checkpointName} • {r.zoneId}</div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono text-[11px] text-[#0F172A]">
                  {r.action}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="mono-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">Equipment Status</h2>
              <p className="text-xs text-[#64748B]">Ventilation fans &amp; heavy mining assets</p>
            </div>
            <Link to="/equipment" className="text-xs font-semibold text-[#09090B] hover:underline">
              All Equipment →
            </Link>
          </div>
          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {[...(equipment.machinery || []), ...(equipment.fans || []).slice(0, 4)].map((eq) => (
              <div key={eq.equipmentId} className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Wrench className="h-4 w-4 text-[#0891B2] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#0F172A] truncate">{eq.name}</div>
                    <div className="text-[11px] font-mono text-[#64748B]">{eq.equipmentId} • {eq.zoneId}</div>
                  </div>
                </div>
                <StatusBadge
                  status={eq.fault ? 'CRITICAL' : eq.isOn ? 'ONLINE' : 'OFFLINE'}
                  label={eq.isOn ? 'Running' : 'Idle'}
                  size="xs"
                />
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
