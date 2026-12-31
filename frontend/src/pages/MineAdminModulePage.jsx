import React, { useEffect, useState } from 'react';
import {
  ClipboardList,
  Cpu,
  Fan,
  Plus,
  Trash2,
  Users,
  Wrench,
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

export default function MineAdminModulePage() {
  const { user } = useAuth();
  const canManageHw = hasPerm(user, 'integrations', 'create');
  const canDeleteHw = hasPerm(user, 'integrations', 'delete');
  const canManageFans = hasPerm(user, 'equipment', 'manage');
  const navigate = useNavigate();
  const { zones, workers, operations, mineStatus, initialLoading, refreshAll } = useMine();
  const [devices, setDevices] = useState([]);
  const [equipment, setEquipment] = useState({ fans: [], machinery: [] });
  const [quickDevice, setQuickDevice] = useState({ deviceId: '', name: '', zoneId: 'ZONE-A' });
  const [deviceMsg, setDeviceMsg] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadAdminAssets = () => {
    api.get('/devices').then(({ data }) => setDevices(data.devices || [])).catch(() => {});
    api
      .get('/digital-twin/equipment')
      .then(({ data }) => setEquipment({ fans: data.fans || [], machinery: data.machinery || [] }))
      .catch(() => {});
  };

  useEffect(() => {
    loadAdminAssets();
  }, [mineStatus?.dataMode]);

  const handleQuickDeviceRegister = async (e) => {
    e.preventDefault();
    setDeviceMsg('');
    try {
      const { data } = await api.post('/devices', quickDevice);
      setDeviceMsg(`Provisioned ${data.device.deviceId} • Key: ${data.plainApiKey}`);
      setQuickDevice({ deviceId: '', name: '', zoneId: 'ZONE-A' });
      loadAdminAssets();
    } catch (err) {
      setDeviceMsg(err.response?.data?.error || 'Failed to register hardware node.');
    }
  };

  const handleRemoveDevice = async (deviceId) => {
    setDeviceMsg('');
    try {
      await api.delete(`/devices/${deviceId}`);
      setDeviceMsg(`Removed custom ESP32 node ${deviceId}.`);
      loadAdminAssets();
    } catch (err) {
      setDeviceMsg(err.response?.data?.error || 'Could not remove device.');
    }
  };

  const handleToggleZoneFan = async (zone) => {
    try {
      await api.post('/controls/simulate', {
        zoneId: zone.zoneId,
        targetType: 'VENTILATION_FAN',
        action: zone.ventilationActive ? 'DEACTIVATE' : 'ACTIVATE',
        value: zone.ventilationActive ? 25 : 100,
        reason: 'Mine Administrator Fleet Override',
      });
      setFeedback(`Dispatched fan power adjustment for ${zone.zoneId}.`);
      refreshAll();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Control command failed.');
    }
  };

  const openMaintCount = operations.filter((t) => t.type === 'MAINTENANCE' && t.status !== 'COMPLETED').length;
  const openEscCount = operations.filter((t) => t.type === 'ESCALATION' && t.status !== 'COMPLETED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mine Manager — Operational Command"
        subtitle="Manage field workforce, machinery fleet, operational zone assignments, and maintenance work orders"
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border bg-[#09090B] text-white border-[#27272A] text-xs font-semibold">
            MINE MANAGER
          </span>
        }
        actions={
          <>
            <Link to="/workers" className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Workforce Registry
            </Link>
            <Link to="/hardware" className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" /> ESP32 Hardware Nodes
            </Link>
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

      {/* Role-Specific Administration KPIs (No gas telemetry, compliance, or user auth leakage) */}
      {initialLoading && zones.length === 0 ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <TableSkeleton rows={5} cols={4} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Workforce Registry"
          value={workers.length}
          subtitle={`${workers.filter((w) => w.isInsideMine).length} currently checked in`}
          icon={Users}
          tone="info"
          onClick={() => navigate('/workers')}
        />
        <MetricCard
          title="Machinery & Fan Assets"
          value={equipment.machinery.length + equipment.fans.length}
          subtitle={`${equipment.machinery.length} fleet units • ${equipment.fans.length} fans`}
          icon={Wrench}
          tone="success"
          onClick={() => navigate('/equipment')}
        />
        <MetricCard
          title="Provisioned ESP32 Nodes"
          value={devices.length}
          subtitle="Hardware ingestion keys"
          icon={Cpu}
          tone="cyan"
          onClick={() => navigate('/hardware')}
        />
        <MetricCard
          title="Open Maintenance Orders"
          value={openMaintCount}
          subtitle={`${openEscCount} admin escalations`}
          icon={ClipboardList}
          tone={openMaintCount + openEscCount > 0 ? 'warning' : 'neutral'}
        />
      </div>

      {/* Main Grid: Maintenance Work Orders + Hardware Provisioning */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6">
          <OperationsTaskPanel
            title="Maintenance Work Orders & Admin Escalations"
            subtitle="Create, progress, or remove equipment servicing orders and address supervisor escalations"
            taskType="MAINTENANCE"
            filterTypes={['MAINTENANCE', 'ESCALATION']}
            defaultTargetRole="Mine Administrator"
            placeholder="Equipment maintenance or infrastructure task..."
            zones={zones}
          />
        </div>

        <div className="xl:col-span-6 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Cpu className="h-4 w-4 text-[#2563EB]" />
                <span>ESP32 Hardware Node Provisioning</span>
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">Add or decommission field ESP32 hardware keys</p>
            </div>
            <Link to="/hardware" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Hardware Gateway →
            </Link>
          </div>

          <form onSubmit={handleQuickDeviceRegister} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                required
                value={quickDevice.deviceId}
                onChange={(e) => setQuickDevice({ ...quickDevice, deviceId: e.target.value })}
                placeholder="ESP32-ZONEB-01"
                className="mono-input px-3 py-2 text-xs"
              />
              <input
                required
                value={quickDevice.name}
                onChange={(e) => setQuickDevice({ ...quickDevice, name: e.target.value })}
                placeholder="Node Name"
                className="mono-input px-3 py-2 text-xs"
              />
              <select
                value={quickDevice.zoneId}
                onChange={(e) => setQuickDevice({ ...quickDevice, zoneId: e.target.value })}
                className="mono-input px-2.5 py-2 text-xs font-mono"
              >
                <option value="ALL">ALL</option>
                {zones.map((z) => (
                  <option key={z.zoneId} value={z.zoneId}>
                    {z.zoneId}
                  </option>
                ))}
              </select>
            </div>
            {canManageHw && (
              <button type="submit" className="mono-btn-primary w-full py-2 text-xs flex items-center justify-center gap-1.5">
                <Plus className="h-3.5 w-3.5" /> Provision Hardware Device
              </button>
            )}
          </form>

          {deviceMsg && (
            <div className="p-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-mono text-[#15803D]">
              {deviceMsg}
            </div>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {devices.map((d) => (
              <div key={d.deviceId} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[#0F172A]">{d.deviceId}</span>
                  <span className="text-[#64748B] ml-2 truncate">{d.name} • {d.zoneId}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusBadge status={d.status === 'ONLINE' ? 'ONLINE' : 'OFFLINE'} label={d.status} size="xs" />
                  {canDeleteHw && d.deviceId !== 'ESP32-WOKWI-01' && (
                    <button
                      onClick={() => handleRemoveDevice(d.deviceId)}
                      className="p-1 rounded bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
                      title="Remove custom hardware node"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sector Ventilation Fleet Infrastructure */}
      <div className="mono-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Fan className="h-4 w-4 text-[#0891B2]" />
              <span>Sector Fleet &amp; Ventilation Asset Allocation</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">Zone personnel assignment counts and exhaust fan power output</p>
          </div>
          <Link to="/equipment" className="text-xs font-semibold text-[#2563EB] hover:underline">
            Manage Equipment Fleet →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {zones.map((z) => {
            const insideCrew = workers.filter((w) => w.isInsideMine && (w.currentZoneId || w.assignedZoneId) === z.zoneId).length;
            const assignedCrew = workers.filter((w) => w.assignedZoneId === z.zoneId).length;
            return (
              <div key={z.zoneId} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-[#2563EB]">{z.zoneId}</span>
                  <StatusBadge status={z.status} size="xs" />
                </div>
                <div className="text-xs font-semibold text-[#0F172A] truncate">{z.name}</div>
                <div className="flex justify-between text-[11px] text-[#64748B]">
                  <span>Inside/HR: <strong className="text-[#0F172A] font-mono">{insideCrew}/{assignedCrew}</strong></span>
                  <span>Fan: <strong className="text-[#0891B2] font-mono">{z.fanSpeedPercent ?? 0}%</strong></span>
                </div>
                {canManageFans && (
                  <button
                    onClick={() => handleToggleZoneFan(z)}
                    className="mono-btn-secondary w-full py-1.5 text-[11px]"
                  >
                    {z.ventilationActive ? 'Return Fan Idle (25%)' : 'Boost Zone Fan (100%)'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
