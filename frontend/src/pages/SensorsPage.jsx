import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, CheckCircle2, ExternalLink, Info, LayoutGrid, Radio, Table2 } from 'lucide-react';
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
import { canControlSimulator } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import SensorCard from '../components/SensorCard';
import DataTable from '../components/DataTable';
import DetailDrawer from '../components/DetailDrawer';
import StatusBadge from '../components/StatusBadge';
import ChartPanel from '../components/ChartPanel';
import { openExternalSimulator } from '../utils/externalSimulator';

export default function SensorsPage() {
  const { user } = useAuth();
  const { sensors, mineStatus } = useMine();
  const allowSimTools = canControlSimulator(user?.role);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedSensorId, setSelectedSensorId] = useState('SENSOR-001');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [history, setHistory] = useState([]);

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
    if (!activeSensor) return;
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
      .catch(() => {});
  }, [activeSensor?.sensorId, activeSensor?.latestValue]);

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
      render: (s) => <StatusBadge status={s.status} size="xs" />,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Live Sensors"
        subtitle="Real-time MQ-4, MQ-7, DHT22, and PMS5003 nodes across all underground mine zones"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {allowSimTools && (
              <>
                <button
                  type="button"
                  onClick={openExternalSimulator}
                  className="mono-btn-primary px-3 py-2 text-xs flex items-center gap-1.5"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Sensor Simulator
                </button>
                <Link to="/hardware" className="mono-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5">
                  <Radio className="h-3.5 w-3.5" /> Wokwi Gateway
                </Link>
              </>
            )}
            <div className="flex items-center gap-1 bg-white border border-[#E2E8F0] rounded-lg p-1">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 ${
                  viewMode === 'grid' ? 'bg-[#2563EB] text-white shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Cards
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 ${
                  viewMode === 'table' ? 'bg-[#2563EB] text-white shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Table
              </button>
            </div>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Total Deployed Nodes" value={sensors.length} subtitle="Across 5 mine zones" icon={Radio} tone="info" />
        <MetricCard title="Online Connections" value={`${onlineCount} / ${sensors.length}`} subtitle="Telemetry active" icon={CheckCircle2} tone={onlineCount > 0 ? 'success' : 'cyan'} />
        <MetricCard title="Alerting Sensors" value={alertNodes} subtitle="Warning or Critical thresholds" icon={AlertTriangle} tone={alertNodes > 0 ? 'warning' : 'neutral'} />
        <MetricCard title="Active Data Source" value={hardwareNodes > 0 ? `${hardwareNodes} ESP32` : mineStatus?.dataMode || 'SIMULATION'} subtitle="Unified ingestion pipeline" icon={Activity} tone="cyan" />
      </div>

      <div className="px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E40AF] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Info className="h-4 w-4 text-[#2563EB] shrink-0" />
          <span>
            {mineStatus?.dataMode === 'HARDWARE'
              ? 'Hardware/Wokwi Mode active: live gas values reflect real-time underground safety streams.'
              : 'Simulation pipeline active: monitoring gas compliance across all 5 mine sectors.'}
          </span>
        </div>
        {allowSimTools && (
          <Link to="/hardware" className="text-[#2563EB] font-semibold hover:underline shrink-0">
            Configure Wokwi →
          </Link>
        )}
      </div>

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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((s) => (
            <SensorCard key={s.sensorId} sensor={s} selected={activeSensor?.sensorId === s.sensorId} onClick={() => openSensorDetail(s)} />
          ))}
        </div>
      )}

      {activeSensor && (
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
          </>
        )}
      </DetailDrawer>
    </div>
  );
}
