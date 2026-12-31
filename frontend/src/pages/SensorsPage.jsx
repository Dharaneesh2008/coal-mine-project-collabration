import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, AlertTriangle, CheckCircle2, Edit3, ExternalLink, Info, LayoutGrid, Plus, Radio, Table2, Trash2, X } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import SensorCard from '../components/SensorCard';
import DataTable from '../components/DataTable';
import DetailDrawer from '../components/DetailDrawer';
import ConfirmDialog from '../components/ConfirmDialog';
import StatusBadge from '../components/StatusBadge';
import ChartPanel from '../components/ChartPanel';
import { CardGridSkeleton, ChartPanelSkeleton, FilterBarSkeleton, MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';
import { openExternalSimulator } from '../utils/externalSimulator';
import { SPRING, staggerContainer, staggerItem, tapScale } from '../utils/motion';

export default function SensorsPage() {
  const { user } = useAuth();
  const { sensors, mineStatus, initialLoading, refreshAll } = useMine();
  const allowSimTools = hasPerm(user, 'settings', 'manage');
  const canCreateSensor = hasPerm(user, 'sensors', 'create');
  const canEditSensor = hasPerm(user, 'sensors', 'edit');
  const canDeleteSensor = hasPerm(user, 'sensors', 'delete');
  const canManageHw = hasPerm(user, 'integrations', 'view');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedSensorId, setSelectedSensorId] = useState('SENSOR-001');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [sensorFeedback, setSensorFeedback] = useState('');
  const [showSensorModal, setShowSensorModal] = useState(false);
  const [editingSensor, setEditingSensor] = useState(null);
  const [deleteSensorId, setDeleteSensorId] = useState(null);
  const [sensorForm, setSensorForm] = useState({
    sensorId: '',
    name: '',
    category: 'METHANE',
    hardwareModel: 'MQ-4',
    zoneId: 'ZONE-A',
    locationLabel: '',
    warningThreshold: 800,
    criticalThreshold: 1200,
    slope: 1,
    intercept: 0,
    baselineAdc: 150,
    deviceId: 'ESP32-WOKWI-01',
    connectionStatus: 'ONLINE',
  });

  const openCreateSensor = () => {
    setEditingSensor(null);
    setSensorForm({
      sensorId: '',
      name: '',
      category: 'METHANE',
      hardwareModel: 'MQ-4',
      zoneId: 'ZONE-A',
      locationLabel: 'Drift Intake',
      warningThreshold: 800,
      criticalThreshold: 1200,
      slope: 1,
      intercept: 0,
      baselineAdc: 150,
      deviceId: 'ESP32-WOKWI-01',
      connectionStatus: 'ONLINE',
    });
    setShowSensorModal(true);
  };

  const openEditSensor = (s) => {
    setEditingSensor(s);
    setSensorForm({
      sensorId: s.sensorId,
      name: s.name || '',
      category: s.category || 'METHANE',
      hardwareModel: s.hardwareModel || 'MQ-4',
      zoneId: s.zoneId || 'ZONE-A',
      locationLabel: s.location?.label || '',
      warningThreshold: s.thresholds?.warning ?? 800,
      criticalThreshold: s.thresholds?.critical ?? 1200,
      slope: s.calibration?.slope ?? 1,
      intercept: s.calibration?.intercept ?? 0,
      baselineAdc: s.calibration?.baselineAdc ?? 150,
      deviceId: s.deviceId || 'ESP32-WOKWI-01',
      connectionStatus: s.connectionStatus || 'ONLINE',
    });
    setShowSensorModal(true);
  };

  const handleSaveSensor = async (e) => {
    e.preventDefault();
    setSensorFeedback('');
    const payload = {
      sensorId: sensorForm.sensorId,
      name: sensorForm.name,
      category: sensorForm.category,
      hardwareModel: sensorForm.hardwareModel,
      zoneId: sensorForm.zoneId,
      locationLabel: sensorForm.locationLabel,
      warningThreshold: Number(sensorForm.warningThreshold),
      criticalThreshold: Number(sensorForm.criticalThreshold),
      deviceId: sensorForm.deviceId,
      connectionStatus: sensorForm.connectionStatus,
      calibration: {
        slope: Number(sensorForm.slope),
        intercept: Number(sensorForm.intercept),
        baselineAdc: Number(sensorForm.baselineAdc),
      },
    };
    try {
      if (editingSensor) {
        await api.put(`/sensors/${editingSensor.sensorId}`, payload);
        setSensorFeedback(`Updated calibration & configuration for ${editingSensor.sensorId}.`);
      } else {
        await api.post('/sensors', payload);
        setSensorFeedback(`Registered new sensor node ${sensorForm.sensorId.toUpperCase()}.`);
      }
      setShowSensorModal(false);
      refreshAll();
    } catch (err) {
      setSensorFeedback(err.response?.data?.error || 'Failed to save sensor configuration.');
    }
  };

  const handleConfirmDeleteSensor = async () => {
    if (!deleteSensorId) return;
    try {
      await api.delete(`/sensors/${deleteSensorId}`);
      setSensorFeedback(`Decommissioned sensor ${deleteSensorId}.`);
      setDrawerOpen(false);
      refreshAll();
    } catch (err) {
      setSensorFeedback(err.response?.data?.error || 'Failed to delete sensor.');
    } finally {
      setDeleteSensorId(null);
    }
  };

  const filtered = sensors.filter((s) => {
    if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
    if (zoneFilter !== 'ALL' && s.zoneId !== zoneFilter) return false;
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        s.sensorId.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.hardwareModel.toLowerCase().includes(q) ||
        (s.location?.label || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeSensor = sensors.find((s) => s.sensorId === selectedSensorId) || filtered[0];

  useEffect(() => {
    if (!activeSensor?.sensorId) return;
    setHistoryLoading(true);
    api
      .get(`/sensors/${activeSensor.sensorId}?limit=30`)
      .then(({ data }) => {
        setHistory(
          (data.history || []).map((r) => ({
            time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            calibrated: r.value,
            rawAdc: r.rawAdc,
          }))
        );
      })
      .catch(() => {})
      .finally(() => setHistoryLoading(false));
  }, [activeSensor?.sensorId, drawerOpen]);

  useEffect(() => {
    if (!drawerOpen || !activeSensor || activeSensor.status === 'OFFLINE') return;
    if (activeSensor.latestValue == null) return;
    const label = new Date(activeSensor.lastUpdated || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setHistory((prev) => {
      if (prev.length > 0 && prev[prev.length - 1].time === label && prev[prev.length - 1].calibrated === activeSensor.latestValue) {
        return prev;
      }
      return [...prev, { time: label, calibrated: activeSensor.latestValue, rawAdc: activeSensor.rawAdc }].slice(-30);
    });
  }, [drawerOpen, activeSensor?.sensorId, activeSensor?.latestValue, activeSensor?.lastUpdated, activeSensor?.rawAdc, activeSensor?.status]);

  const onlineCount = sensors.filter((s) => s.connectionStatus === 'ONLINE').length;
  const alertNodes = sensors.filter((s) => s.status === 'WARNING' || s.status === 'CRITICAL').length;
  const hardwareNodes = sensors.filter((s) => s.sourceMode === 'HARDWARE').length;

  const openSensorDetail = (s) => {
    setSelectedSensorId(s.sensorId);
    setDrawerOpen(true);
  };

  const columns = [
    {
      key: 'sensorId',
      header: 'Sensor ID',
      render: (s) => <span className="font-mono font-semibold text-[#0F172A]">{s.sensorId}</span>,
    },
    {
      key: 'name',
      header: 'Sensor Name & Model',
      render: (s) => (
        <div>
          <div className="font-medium text-[#0F172A]">{s.name}</div>
          <div className="text-[11px] text-[#64748B]">
            {s.hardwareModel} • {s.category}
          </div>
        </div>
      ),
    },
    {
      key: 'zoneId',
      header: 'Mine Zone',
      render: (s) => (
        <div>
          <div className="font-mono text-[#0F172A]">{s.zoneId}</div>
          <div className="text-[11px] text-[#64748B]">{s.location?.label}</div>
        </div>
      ),
    },
    {
      key: 'latestValue',
      header: 'Live Value',
      render: (s) => {
        const isAwaiting = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI';
        return (
          <div>
            <span className="font-mono font-semibold text-[#0F172A]">
              {isAwaiting ? '--' : `${s.latestValue} ${s.unit}`}
            </span>
            <div className="text-[11px] font-mono text-[#64748B]">
              {isAwaiting ? 'Awaiting Wokwi' : `ADC: ${s.latestRawAdc}`}
            </div>
          </div>
        );
      },
    },
    {
      key: 'sourceMode',
      header: 'Source',
      render: (s) => {
        const isAwaiting = s.status === 'OFFLINE' || s.deviceId === 'AWAITING-WOKWI';
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-mono font-medium bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A]">
            {isAwaiting ? 'AWAITING WOKWI' : s.sourceMode === 'HARDWARE' ? 'WOKWI / HW' : 'SIMULATION'}
          </span>
        );
      },
    },
    {
      key: 'lastUpdated',
      header: 'Last Updated',
      render: (s) => (
        <span className="font-mono text-xs text-[#64748B]">
          {s.lastUpdated ? new Date(s.lastUpdated).toLocaleTimeString() : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (s) => (
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <StatusBadge status={s.status} size="xs" />
          {canEditSensor && (
            <button
              onClick={() => openEditSensor(s)}
              className="p-1 rounded border border-[#E4E4E7] hover:bg-[#F4F4F5] text-[#18181B]"
              title="Calibrate / Edit Sensor"
            >
              <Edit3 className="h-3.5 w-3.5" />
            </button>
          )}
          {canDeleteSensor && (
            <button
              onClick={() => setDeleteSensorId(s.sensorId)}
              className="p-1 rounded border border-[#FECACA] hover:bg-[#FEF2F2] text-[#DC2626]"
              title="Delete Sensor"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Live Sensors"
        subtitle="Real-time MQ-4, MQ-7, DHT22, and PMS5003 nodes across all underground mine zones"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {canCreateSensor && (
              <button
                type="button"
                onClick={openCreateSensor}
                className="mono-btn-primary px-3.5 py-2 text-xs flex items-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" /> Register Sensor
              </button>
            )}
            {allowSimTools && (
              <button
                type="button"
                onClick={openExternalSimulator}
                className="mono-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Sensor Simulator
              </button>
            )}
            {canManageHw && (
              <Link to="/hardware" className="mono-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5" /> Wokwi Gateway
              </Link>
            )}
            <div className="flex items-center gap-1 bg-white border border-[#E4E4E7] rounded-lg p-1">
              <motion.button
                whileTap={tapScale}
                onClick={() => setViewMode('grid')}
                className={`relative px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  viewMode === 'grid' ? 'text-white' : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {viewMode === 'grid' && (
                  <motion.span
                    layoutId="sensorViewModePill"
                    transition={SPRING.macSnappy}
                    className="absolute inset-0 rounded-md bg-[#18181B] shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <LayoutGrid className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Cards</span>
              </motion.button>
              <motion.button
                whileTap={tapScale}
                onClick={() => setViewMode('table')}
                className={`relative px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  viewMode === 'table' ? 'text-white' : 'text-[#52525B] hover:text-[#09090B]'
                }`}
              >
                {viewMode === 'table' && (
                  <motion.span
                    layoutId="sensorViewModePill"
                    transition={SPRING.macSnappy}
                    className="absolute inset-0 rounded-md bg-[#18181B] shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <Table2 className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Table</span>
              </motion.button>
            </div>
          </div>
        }
      />

      {initialLoading && sensors.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <FilterBarSkeleton controls={3} />
          {viewMode === 'table' ? <TableSkeleton rows={6} cols={6} /> : <CardGridSkeleton count={6} />}
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Total Deployed Nodes" value={sensors.length} subtitle="Across 5 mine zones" icon={Radio} tone="info" />
        <MetricCard title="Online Connections" value={`${onlineCount} / ${sensors.length}`} subtitle="Telemetry active" icon={CheckCircle2} tone={onlineCount > 0 ? 'success' : 'cyan'} />
        <MetricCard title="Alerting Sensors" value={alertNodes} subtitle="Warning or Critical thresholds" icon={AlertTriangle} tone={alertNodes > 0 ? 'warning' : 'neutral'} />
        <MetricCard title="Active Data Source" value={hardwareNodes > 0 ? `${hardwareNodes} ESP32` : mineStatus?.dataMode || 'SIMULATION'} subtitle="Unified ingestion pipeline" icon={Activity} tone="cyan" />
      </div>

      <div className="px-4 py-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#27272A] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-[#09090B] shrink-0" />
          <span>
            {mineStatus?.dataMode === 'HARDWARE'
              ? 'Hardware/Wokwi Mode active: live gas values reflect real-time underground safety streams.'
              : 'Simulation pipeline active: monitoring gas compliance across all 5 mine sectors.'}
          </span>
        </div>
        {canManageHw && (
          <Link to="/hardware" className="text-[#18181B] font-semibold hover:underline shrink-0">
            Configure Wokwi →
          </Link>
        )}
      </div>

      {sensorFeedback && (
        <div className="p-3 rounded-lg bg-white border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between">
          <span>{sensorFeedback}</span>
          <button onClick={() => setSensorFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <FilterBar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search sensor ID, name, model, or location..." />
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Categories</option>
          <option value="METHANE">Methane (MQ-4)</option>
          <option value="CO">Carbon Monoxide (MQ-7)</option>
          <option value="TEMPERATURE">Temperature (DHT22)</option>
          <option value="HUMIDITY">Humidity (DHT22)</option>
          <option value="DUST">Dust / PM (PMS5003)</option>
        </select>
        <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Zones</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Statuses</option>
          <option value="NORMAL">Normal</option>
          <option value="WARNING">Warning</option>
          <option value="CRITICAL">Critical</option>
          <option value="OFFLINE">Offline</option>
        </select>
      </FilterBar>

      {viewMode === 'table' ? (
        <DataTable columns={columns} data={filtered} keyField="sensorId" selectedKey={activeSensor?.sensorId} onRowClick={openSensorDetail} />
      ) : (
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {filtered.map((s) => (
            <motion.div key={s.sensorId} variants={staggerItem}>
              <SensorCard sensor={s} selected={activeSensor?.sensorId === s.sensorId} onClick={() => openSensorDetail(s)} />
            </motion.div>
          ))}
        </motion.div>
      )}

      {activeSensor && (
        historyLoading && history.length === 0 ? (
          <ChartPanelSkeleton heightClass="h-64" />
        ) : (
        <ChartPanel
          title={`${activeSensor.sensorId} — ${activeSensor.name} History`}
          subtitle={`Calibrated (${activeSensor.unit}) vs Raw ADC • ${activeSensor.zoneId} (${activeSensor.sourceMode})`}
          icon={Activity}
          heightClass="h-64"
          actions={
            <button onClick={() => setDrawerOpen(true)} className="mono-btn-secondary px-3 py-1.5 text-xs">
              Open Details Drawer
            </button>
          }
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={history}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="time" stroke="#64748B" fontSize={11} />
              <YAxis yAxisId="left" stroke="#2563EB" fontSize={11} />
              <YAxis yAxisId="right" orientation="right" stroke="#0891B2" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', fontSize: '12px', color: '#0F172A' }} />
              <Line yAxisId="left" type="monotone" dataKey="calibrated" name={`Calibrated (${activeSensor.unit})`} stroke="#2563EB" strokeWidth={2.2} dot={false} />
              <Line yAxisId="right" type="monotone" dataKey="rawAdc" name="Raw ADC" stroke="#0891B2" strokeDasharray="4 4" strokeWidth={1.8} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartPanel>
        )
      )}
      </>
      )}

      <DetailDrawer
        open={drawerOpen && !!activeSensor}
        onClose={() => setDrawerOpen(false)}
        title={activeSensor?.name || ''}
        subtitle={`${activeSensor?.sensorId} • ${activeSensor?.hardwareModel}`}
        badge={activeSensor ? <StatusBadge status={activeSensor.status} size="xs" /> : null}
      >
        {activeSensor && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#64748B]">Live Reading</div>
                <div className="text-xl font-mono font-semibold text-[#0F172A] mt-1">
                  {activeSensor.status === 'OFFLINE' || activeSensor.deviceId === 'AWAITING-WOKWI'
                    ? '--'
                    : `${activeSensor.latestValue} ${activeSensor.unit}`}
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#64748B]">Raw {activeSensor.rawUnit}</div>
                <div className="text-xl font-mono font-semibold text-[#0F172A] mt-1">
                  {activeSensor.status === 'OFFLINE' || activeSensor.deviceId === 'AWAITING-WOKWI' ? '--' : activeSensor.latestRawAdc}
                </div>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Mine Zone</span>
                <span className="text-[#0F172A] font-mono font-medium">{activeSensor.zoneId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Location</span>
                <span className="text-[#0F172A]">{activeSensor.location?.label}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Data Source</span>
                <span className="text-[#0F172A] font-mono">{activeSensor.sourceMode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Thresholds (Warn / Crit)</span>
                <span className="text-[#D97706] font-mono font-medium">
                  {activeSensor.thresholds?.warning} / {activeSensor.thresholds?.critical} {activeSensor.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Calibration Curve</span>
                <span className="text-[#0F172A] font-mono">
                  y = {activeSensor.calibration?.slope}x + {activeSensor.calibration?.intercept}
                </span>
              </div>
            </div>

            {historyLoading && history.length === 0 ? (
              <ChartPanelSkeleton heightClass="h-52" showHeader={false} />
            ) : (
              <div className="h-52 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="time" stroke="#64748B" fontSize={10} />
                    <YAxis stroke="#0F172A" fontSize={10} />
                    <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#E2E8F0', fontSize: '11px', color: '#0F172A' }} />
                    <Line type="monotone" dataKey="calibrated" stroke="#0F172A" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {(canEditSensor || canDeleteSensor) && (
              <div className="flex items-center gap-2 pt-2 border-t border-[#E4E4E7]">
                {canEditSensor && (
                  <button
                    onClick={() => {
                      setDrawerOpen(false);
                      openEditSensor(activeSensor);
                    }}
                    className="mono-btn-primary flex-1 py-2 text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Calibrate & Configure
                  </button>
                )}
                {canDeleteSensor && (
                  <button
                    onClick={() => setDeleteSensorId(activeSensor.sensorId)}
                    className="px-3.5 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] text-xs font-medium"
                  >
                    Delete
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </DetailDrawer>

      {showSensorModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveSensor} className="mono-card max-w-xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E4E7]">
              <h3 className="text-base font-semibold text-[#09090B]">
                {editingSensor ? `Calibrate & Configure ${editingSensor.sensorId}` : 'Register New Sensor Node'}
              </h3>
              <button type="button" onClick={() => setShowSensorModal(false)} className="text-[#71717A] hover:text-[#09090B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="block text-[#52525B] mb-1">Sensor ID</label>
                <input
                  required
                  disabled={Boolean(editingSensor)}
                  value={sensorForm.sensorId}
                  onChange={(e) => setSensorForm((f) => ({ ...f, sensorId: e.target.value }))}
                  placeholder="SENSOR-009"
                  className="mono-input w-full px-3 py-2 font-mono uppercase"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Sensor Name</label>
                <input
                  required
                  value={sensorForm.name}
                  onChange={(e) => setSensorForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="East Seam Methane Node"
                  className="mono-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Category</label>
                <select
                  disabled={Boolean(editingSensor)}
                  value={sensorForm.category}
                  onChange={(e) => setSensorForm((f) => ({ ...f, category: e.target.value }))}
                  className="mono-input w-full px-3 py-2"
                >
                  <option value="METHANE">METHANE (CH4)</option>
                  <option value="CO">CO (Carbon Monoxide)</option>
                  <option value="TEMPERATURE">TEMPERATURE</option>
                  <option value="HUMIDITY">HUMIDITY</option>
                  <option value="DUST">DUST (PM2.5)</option>
                </select>
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Mine Zone</label>
                <select
                  value={sensorForm.zoneId}
                  onChange={(e) => setSensorForm((f) => ({ ...f, zoneId: e.target.value }))}
                  className="mono-input w-full px-3 py-2 font-mono"
                >
                  <option value="ZONE-A">ZONE-A</option>
                  <option value="ZONE-B">ZONE-B</option>
                  <option value="ZONE-C">ZONE-C</option>
                  <option value="ZONE-D">ZONE-D</option>
                  <option value="ZONE-E">ZONE-E</option>
                </select>
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Hardware Model</label>
                <input
                  value={sensorForm.hardwareModel}
                  onChange={(e) => setSensorForm((f) => ({ ...f, hardwareModel: e.target.value }))}
                  className="mono-input w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Bound Device ID</label>
                <input
                  value={sensorForm.deviceId}
                  onChange={(e) => setSensorForm((f) => ({ ...f, deviceId: e.target.value }))}
                  className="mono-input w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Warning Threshold</label>
                <input
                  type="number"
                  step="any"
                  value={sensorForm.warningThreshold}
                  onChange={(e) => setSensorForm((f) => ({ ...f, warningThreshold: e.target.value }))}
                  className="mono-input w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Critical Threshold</label>
                <input
                  type="number"
                  step="any"
                  value={sensorForm.criticalThreshold}
                  onChange={(e) => setSensorForm((f) => ({ ...f, criticalThreshold: e.target.value }))}
                  className="mono-input w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Calibration Slope</label>
                <input
                  type="number"
                  step="any"
                  value={sensorForm.slope}
                  onChange={(e) => setSensorForm((f) => ({ ...f, slope: e.target.value }))}
                  className="mono-input w-full px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block text-[#52525B] mb-1">Calibration Intercept</label>
                <input
                  type="number"
                  step="any"
                  value={sensorForm.intercept}
                  onChange={(e) => setSensorForm((f) => ({ ...f, intercept: e.target.value }))}
                  className="mono-input w-full px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E4E4E7]">
              <button type="button" onClick={() => setShowSensorModal(false)} className="mono-btn-secondary px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">
                {editingSensor ? 'Save Calibration' : 'Register Sensor'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteSensorId)}
        title="Delete Sensor Node"
        message={`Remove sensor ${deleteSensorId} from active monitoring? Historical archives remain preserved.`}
        confirmText="Delete Sensor"
        danger
        onConfirm={handleConfirmDeleteSensor}
        onCancel={() => setDeleteSensorId(null)}
      />
    </div>
  );
}
