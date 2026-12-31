import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { hoverLift, staggerContainer, staggerItem } from '../utils/motion';
import { Activity, BellRing, Cpu, Fan, Info, Plus, Trash2, Truck, Wrench, X } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { hasAnyPerm, hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import SearchBar from '../components/SearchBar';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { FilterBarSkeleton, MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';

export default function EquipmentPage() {
  const { user } = useAuth();
  const { zones, initialLoading, refreshAll } = useMine();
  const allowCreate = hasPerm(user, 'equipment', 'create');
  const allowDelete = hasPerm(user, 'equipment', 'delete');
  const allowManageFans = hasPerm(user, 'equipment', 'manage');
  const allowSiren = hasAnyPerm(user, [['equipment', 'approve'], ['alerts', 'approve']]);
  const [equipment, setEquipment] = useState({ fans: [], machinery: [], rfidCheckpoints: [] });
  const [loadingEq, setLoadingEq] = useState(true);
  const [controlEvents, setControlEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [form, setForm] = useState({
    equipmentId: '',
    name: '',
    type: 'MINING_VEHICLE',
    zoneId: 'ZONE-A',
    operatingMode: 'OPERATIONAL',
  });
  const [feedback, setFeedback] = useState('');

  const loadEquipment = () => {
    setLoadingEq(true);
    Promise.allSettled([
      api
        .get('/digital-twin/equipment')
        .then(({ data }) =>
          setEquipment({
            fans: data.fans || [],
            machinery: data.machinery || [],
            rfidCheckpoints: data.rfidCheckpoints || [],
          })
        )
        .catch(() => {}),
      api.get('/controls?limit=20').then(({ data }) => setControlEvents(data.events || [])).catch(() => {}),
    ]).finally(() => setLoadingEq(false));
  };

  useEffect(() => {
    loadEquipment();
  }, [zones.length]);

  const handleZoneControl = async (zoneId, targetType, action, value) => {
    try {
      await api.post('/controls/simulate', {
        zoneId,
        targetType,
        action,
        value,
        reason: `Equipment Fleet ${targetType} ${action}`,
      });
      setFeedback(`Dispatched ${targetType} ${action} command for ${zoneId}.`);
      refreshAll();
      loadEquipment();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Control dispatch failed.');
    }
  };

  const handleAddEquipment = async (e) => {
    e.preventDefault();
    setFeedback('');
    try {
      const { data } = await api.post('/digital-twin/equipment', form);
      setFeedback(`Registered equipment asset ${data.equipment.equipmentId}.`);
      setForm({ equipmentId: '', name: '', type: 'MINING_VEHICLE', zoneId: 'ZONE-A', operatingMode: 'OPERATIONAL' });
      setShowAddModal(false);
      loadEquipment();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Failed to register equipment.');
    }
  };

  const confirmDeleteEquipment = async () => {
    if (!deleteTargetId) return;
    try {
      await api.delete(`/digital-twin/equipment/${deleteTargetId}`);
      setFeedback(`Removed equipment asset ${deleteTargetId}.`);
      loadEquipment();
    } catch (err) {
      setFeedback(err.response?.data?.error || 'Could not remove asset.');
    } finally {
      setDeleteTargetId(null);
    }
  };

  const removableIds = new Set(equipment.machinery.map((m) => m.equipmentId));

  const allEquipment = [...equipment.fans, ...equipment.machinery, ...equipment.rfidCheckpoints].filter((eq) => {
    if (typeFilter !== 'ALL' && eq.type !== typeFilter) return false;
    if (zoneFilter !== 'ALL' && eq.zoneId !== zoneFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return eq.equipmentId.toLowerCase().includes(q) || eq.name.toLowerCase().includes(q) || eq.type.toLowerCase().includes(q);
    }
    return true;
  });

  const fansOnline = equipment.fans.filter((f) => f.isOn && !f.fault).length;
  const activeMachinery = equipment.machinery.filter((m) => m.isOn).length;
  const faultCount = [...equipment.fans, ...equipment.machinery].filter((e) => e.fault || e.status === 'CRITICAL').length;

  const columns = [
    {
      key: 'equipmentId',
      header: 'Equipment ID',
      render: (e) => <span className="font-mono font-semibold text-[#0F172A]">{e.equipmentId}</span>,
    },
    {
      key: 'name',
      header: 'Asset Name & Category',
      render: (e) => (
        <div>
          <div className="font-medium text-[#0F172A]">{e.name}</div>
          <div className="text-[11px] font-mono text-[#64748B]">{e.type}</div>
        </div>
      ),
    },
    {
      key: 'zoneId',
      header: 'Assigned Zone',
      render: (e) => <span className="font-mono text-[#0F172A]">{e.zoneId}</span>,
    },
    {
      key: 'operatingMode',
      header: 'Operating State',
      render: (e) => (
        <span className="font-mono text-xs text-[#64748B]">
          {e.operatingMode || 'ONLINE'} {typeof e.fanSpeedPercent === 'number' ? `(${e.fanSpeedPercent}%)` : ''}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (e) => <StatusBadge status={e.fault ? 'CRITICAL' : e.status || (e.isOn ? 'ONLINE' : 'OFFLINE')} size="xs" />,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (e) =>
        allowDelete && removableIds.has(e.equipmentId) ? (
          <button
            onClick={() => setDeleteTargetId(e.equipmentId)}
            className="p-1.5 rounded-md bg-white hover:bg-[#FEF2F2] border border-[#E2E8F0] text-[#DC2626]"
            title="Remove equipment asset"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="text-[11px] text-[#94A3B8] font-mono">
            {removableIds.has(e.equipmentId) ? 'View Only' : 'Fixed Zone Asset'}
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Equipment Fleet Management"
        subtitle="Inspect or manage underground machinery, dewatering pumps, and zone exhaust fan systems"
        badge={
          !allowManageFans && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md border bg-[#F4F4F5] text-[#18181B] border-[#D4D4D8] text-xs font-semibold">
              READ-ONLY TELEMETRY
            </span>
          )
        }
        actions={
          allowCreate && (
            <button onClick={() => setShowAddModal(true)} className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
              <Plus className="h-4 w-4" /> Add Equipment Asset
            </button>
          )
        }
      />

      {loadingEq && equipment.fans.length === 0 && initialLoading ? (
        <div className="space-y-5">
          <MetricGridSkeleton count={4} />
          <FilterBarSkeleton controls={2} />
          <TableSkeleton rows={6} cols={5} />
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard title="Ventilation Fans Online" value={`${fansOnline} / ${equipment.fans.length}`} subtitle="Zone exhaust systems" icon={Fan} tone="cyan" />
        <MetricCard title="Mining Machinery Active" value={`${activeMachinery} / ${equipment.machinery.length}`} subtitle="Conveyors, miners & haulers" icon={Truck} tone="info" />
        <MetricCard title="RFID Checkpoint Gates" value={equipment.rfidCheckpoints.length} subtitle="RC522 zone readers" icon={Cpu} tone="success" />
        <MetricCard title="Equipment Faults" value={faultCount} subtitle="Requires maintenance" icon={Wrench} tone={faultCount > 0 ? 'critical' : 'neutral'} />
      </div>

      <div className="px-4 py-2.5 rounded-xl bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#27272A] flex items-center gap-2">
        <Info className="h-4 w-4 text-[#09090B] shrink-0" />
        <span>
          {allowManageFans
            ? 'Authorized operators can register assets and adjust ventilation fan speeds. Emergency alarms require approval permission.'
            : 'Safety Safeguard Active: Your role is restricted to read-only equipment telemetry. Direct fan or siren commands are disabled.'}
        </span>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] text-xs text-[#09090B] flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback('')} className="text-[#71717A] hover:text-[#09090B] ml-4" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="mono-card p-5">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">
          {allowSiren ? 'Zone Exhaust Fan & Alarm Siren Controls' : 'Zone Exhaust Fan Power Controls'}
        </h2>
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3"
        >
          {zones.map((z) => (
            <motion.div
              key={z.zoneId}
              variants={staggerItem}
              whileHover={hoverLift}
              className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-[#2563EB] font-semibold">{z.zoneId}</div>
                  <div className="text-xs font-semibold text-[#0F172A] truncate">{z.name}</div>
                </div>
                <StatusBadge status={z.status} size="xs" />
              </div>

              <div className="flex items-center justify-between text-xs text-[#475569]">
                <span className="flex items-center gap-1">
                  <Fan className={`h-3.5 w-3.5 text-[#0891B2] ${z.ventilationActive ? 'animate-spin' : ''}`} />
                  {z.fanSpeedPercent ?? 0}%
                </span>
                {allowSiren ? (
                  <span className="flex items-center gap-1">
                    <BellRing className={`h-3.5 w-3.5 ${z.buzzerActive ? 'text-[#DC2626]' : 'text-[#64748B]'}`} />
                    {z.buzzerActive ? 'ON' : 'SILENT'}
                  </span>
                ) : (
                  <span className="text-[11px] font-mono text-[#64748B]">{z.ventilationActive ? 'ACTIVE' : 'IDLE'}</span>
                )}
              </div>

              {allowManageFans && (
                allowSiren ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => handleZoneControl(z.zoneId, 'VENTILATION_FAN', z.ventilationActive ? 'DEACTIVATE' : 'ACTIVATE', z.ventilationActive ? 25 : 100)}
                      className="mono-btn-primary py-1.5 text-[11px]"
                    >
                      {z.ventilationActive ? 'Idle Fan' : 'Boost 100%'}
                    </button>
                    <button
                      onClick={() => handleZoneControl(z.zoneId, 'ALARM_BUZZER', z.buzzerActive ? 'DEACTIVATE' : 'ACTIVATE', z.buzzerActive ? 0 : 1)}
                      className="mono-btn-secondary py-1.5 text-[11px]"
                    >
                      {z.buzzerActive ? 'Mute' : 'Test Alarm'}
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleZoneControl(z.zoneId, 'VENTILATION_FAN', z.ventilationActive ? 'DEACTIVATE' : 'ACTIVATE', z.ventilationActive ? 25 : 100)}
                    className="mono-btn-primary w-full py-1.5 text-[11px]"
                  >
                    {z.ventilationActive ? 'Set Fan Idle (25%)' : 'Boost Fan (100%)'}
                  </button>
                )
              )}
            </motion.div>
          ))}
        </motion.div>
      </div>

      <FilterBar>
        <SearchBar value={search} onChange={setSearch} placeholder="Search equipment ID, name, or type..." />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Equipment Types</option>
          <option value="VENTILATION_FAN">Ventilation Fans</option>
          <option value="CONTINUOUS_MINER">Continuous Miners</option>
          <option value="MINING_VEHICLE">Mining Vehicles</option>
          <option value="CONVEYOR_BELT">Conveyor Systems</option>
          <option value="CONTROL_PANEL">Control Panels</option>
          <option value="PUMP_STATION">Dewatering Pumps</option>
          <option value="ROOF_BOLTER">Roof Bolters</option>
          <option value="RFID_CHECKPOINT">RFID Checkpoints</option>
        </select>
        <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="mono-input px-3 py-2 text-xs">
          <option value="ALL">All Zones</option>
          <option value="ZONE-A">ZONE-A</option>
          <option value="ZONE-B">ZONE-B</option>
          <option value="ZONE-C">ZONE-C</option>
          <option value="ZONE-D">ZONE-D</option>
          <option value="ZONE-E">ZONE-E</option>
        </select>
      </FilterBar>

      {loadingEq && allEquipment.length === 0 ? (
        <TableSkeleton rows={6} cols={5} />
      ) : (
        <DataTable columns={columns} data={allEquipment} keyField="equipmentId" />
      )}

      <div className="mono-card p-5">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3 flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#2563EB]" /> Recent Equipment Control Audit Log
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto">
          {controlEvents.map((ev) => (
            <div key={ev.eventId} className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-medium text-[#0F172A] truncate">
                  {ev.targetType} • {ev.action} ({ev.zoneId})
                </div>
                <div className="text-[11px] text-[#64748B] truncate">{ev.reason}</div>
              </div>
              <span className="font-mono text-[11px] text-[#64748B] shrink-0">
                {new Date(ev.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
      </div>
      </>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45">
          <form onSubmit={handleAddEquipment} className="mono-card w-full max-w-lg p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-3">
              <h3 className="text-base font-semibold text-[#09090B]">Register New Mining Equipment</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="text-[#71717A] hover:text-[#09090B]" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Asset ID</label>
                <input required value={form.equipmentId} onChange={(e) => setForm({ ...form, equipmentId: e.target.value })} placeholder="EQ-PUMP-02" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Equipment Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Dewatering Pump Unit #2" className="mono-input w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Category</label>
                <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="mono-input w-full px-3 py-2 text-xs">
                  <option value="MINING_VEHICLE">Mining Vehicle</option>
                  <option value="CONTINUOUS_MINER">Continuous Miner</option>
                  <option value="CONVEYOR_BELT">Conveyor System</option>
                  <option value="CONTROL_PANEL">Control Panel</option>
                  <option value="PUMP_STATION">Dewatering Pump</option>
                  <option value="ROOF_BOLTER">Roof Bolter</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#64748B] mb-1">Assigned Sector</label>
                <select value={form.zoneId} onChange={(e) => setForm({ ...form, zoneId: e.target.value })} className="mono-input w-full px-3 py-2 text-xs font-mono">
                  <option value="ZONE-A">ZONE-A</option>
                  <option value="ZONE-B">ZONE-B</option>
                  <option value="ZONE-C">ZONE-C</option>
                  <option value="ZONE-D">ZONE-D</option>
                  <option value="ZONE-E">ZONE-E</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddModal(false)} className="mono-btn-secondary px-4 py-2 text-xs">Cancel</button>
              <button type="submit" className="mono-btn-primary px-4 py-2 text-xs">Save Asset</button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Remove Equipment Asset"
        message={`Decommission and remove equipment ${deleteTargetId} from the fleet registry?`}
        confirmText="Remove Asset"
        danger
        onConfirm={confirmDeleteEquipment}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
