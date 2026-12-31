import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Calendar, Download, FileSpreadsheet, Printer, Radio, Users, Wrench } from 'lucide-react';
import api from '../services/api';
import { useMine } from '../contexts/MineContext';
import { useAuth } from '../contexts/AuthContext';
import { hasPerm } from '../utils/roleConfig';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import FilterBar from '../components/FilterBar';
import DataTable from '../components/DataTable';
import StatusBadge from '../components/StatusBadge';
import { MetricGridSkeleton, TableSkeleton } from '../components/Skeletons';
import { SPRING, tapScale } from '../utils/motion';

export default function ReportsPage() {
  const { user } = useAuth();
  const { sensors, alerts, workers, initialLoading } = useMine();
  const canExport = hasPerm(user, 'reports', 'export');
  const canViewWorkers = hasPerm(user, 'workers', 'view');
  const canViewEquipment = hasPerm(user, 'equipment', 'view');
  const showFullOperationalTabs = canViewWorkers || canViewEquipment;

  const [reportTab, setReportTab] = useState('sensors');
  const [zoneId, setZoneId] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [equipment, setEquipment] = useState([]);

  useEffect(() => {
    if (!canViewEquipment) return;
    api.get('/digital-twin/equipment').then(({ data }) => setEquipment(data.equipment || [])).catch(() => {});
  }, [canViewEquipment]);

  const downloadCsvString = (filename, csvContent) => {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBackendExport = async (type) => {
    const token = localStorage.getItem('minetwin_token');
    const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const params = new URLSearchParams({ type, zoneId });
    if (fromDate) params.set('from', fromDate);
    if (toDate) params.set('to', toDate);

    const res = await fetch(`${base}/reports/export?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartmine-${type}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleWorkersExport = () => {
    const rows = workers.filter((w) => zoneId === 'ALL' || (w.currentZoneId || w.assignedZoneId) === zoneId);
    const header = 'workerId,name,designation,currentZoneId,assignedZoneId,rfidUid,isInsideMine,lastCheckpoint,status\n';
    const body = rows
      .map((w) => `"${w.workerId}","${w.name}","${w.designation}","${w.isInsideMine ? (w.currentZoneId || w.assignedZoneId) : 'OUTSIDE'}","${w.assignedZoneId}","${w.rfidUid}",${w.isInsideMine},"${w.lastCheckpoint || ''}","${w.status}"`)
      .join('\n');
    downloadCsvString('smartmine-workers-report.csv', header + body);
  };

  const handleEquipmentExport = () => {
    const rows = equipment.filter((e) => zoneId === 'ALL' || e.zoneId === zoneId);
    const header = 'equipmentId,name,type,zoneId,isOn,operatingMode,status\n';
    const body = rows
      .map((e) => `"${e.equipmentId}","${e.name}","${e.type}","${e.zoneId}",${e.isOn},"${e.operatingMode || ''}","${e.status || 'ONLINE'}"`)
      .join('\n');
    downloadCsvString('smartmine-equipment-report.csv', header + body);
  };

  const filteredSensors = sensors.filter((s) => zoneId === 'ALL' || s.zoneId === zoneId);
  const filteredAlerts = alerts.filter((a) => zoneId === 'ALL' || a.zoneId === zoneId);
  const filteredWorkers = workers.filter((w) => zoneId === 'ALL' || (w.currentZoneId || w.assignedZoneId) === zoneId);
  const filteredEquipment = equipment.filter((e) => zoneId === 'ALL' || e.zoneId === zoneId);

  const tabs = [
    { id: 'sensors', label: 'Sensor Compliance' },
    { id: 'alerts', label: 'Incident Log' },
    ...(canViewWorkers ? [{ id: 'workers', label: 'Worker Activity Reports' }] : []),
    ...(canViewEquipment ? [{ id: 'equipment', label: 'Equipment Reports' }] : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={showFullOperationalTabs ? 'Reports & Platform Exports' : 'Statutory Safety Compliance Reports'}
        subtitle={
          showFullOperationalTabs
            ? 'Review approved telemetry, incident, workforce & equipment archives'
            : 'Inspect atmospheric gas telemetry and incident resolution logs'
        }
        actions={
          canExport ? (
            <>
              <button
                onClick={() => {
                  if (reportTab === 'sensors') handleBackendExport('readings');
                  else if (reportTab === 'alerts') handleBackendExport('alerts');
                  else if (reportTab === 'workers') handleWorkersExport();
                  else handleEquipmentExport();
                }}
                className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" /> Export Current CSV
              </button>
              <button onClick={() => window.print()} className="mono-btn-secondary px-4 py-2 text-xs flex items-center gap-1.5">
                <Printer className="h-3.5 w-3.5" /> Print Summary
              </button>
            </>
          ) : null
        }
      />

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${showFullOperationalTabs ? 'lg:grid-cols-4' : ''} gap-4`}>
        <MetricCard title="Sensor Nodes" value={filteredSensors.length} subtitle="Telemetry report rows" icon={Radio} tone="info" onClick={() => setReportTab('sensors')} />
        <MetricCard title="Incident Records" value={filteredAlerts.length} subtitle="Alerts & resolutions" icon={AlertTriangle} tone="warning" onClick={() => setReportTab('alerts')} />
        {canViewWorkers && (
          <MetricCard title="Workforce Records" value={filteredWorkers.length} subtitle="RFID checkpoint statuses" icon={Users} tone="cyan" onClick={() => setReportTab('workers')} />
        )}
        {canViewEquipment && (
          <MetricCard title="Equipment Assets" value={filteredEquipment.length} subtitle="Fans, vehicles & gates" icon={Wrench} tone="neutral" onClick={() => setReportTab('equipment')} />
        )}
      </div>

      <FilterBar>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const active = reportTab === t.id;
            return (
              <motion.button
                key={t.id}
                whileTap={tapScale}
                onClick={() => setReportTab(t.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active ? 'text-white' : 'bg-[#FAFAFA] text-[#52525B] border border-[#E4E4E7] hover:text-[#09090B]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="reportTabPill"
                    transition={SPRING.macSnappy}
                    className="absolute inset-0 rounded-lg bg-[#18181B] shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <Calendar className="h-4 w-4 text-[#64748B] hidden sm:block" />
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mono-input px-2.5 py-1.5 text-xs" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mono-input px-2.5 py-1.5 text-xs" />
          <select value={zoneId} onChange={(e) => setZoneId(e.target.value)} className="mono-input px-3 py-1.5 text-xs">
            <option value="ALL">All Zones</option>
            <option value="ZONE-A">ZONE-A</option>
            <option value="ZONE-B">ZONE-B</option>
            <option value="ZONE-C">ZONE-C</option>
            <option value="ZONE-D">ZONE-D</option>
            <option value="ZONE-E">ZONE-E</option>
          </select>
        </div>
      </FilterBar>

      {initialLoading && sensors.length === 0 ? (
        <div className="space-y-4">
          <MetricGridSkeleton count={4} />
          <TableSkeleton rows={6} cols={6} />
        </div>
      ) : (
        <>
      {reportTab === 'sensors' && (
        <DataTable
          keyField="sensorId"
          data={filteredSensors}
          columns={[
            { key: 'sensorId', header: 'Sensor ID', render: (s) => <span className="font-mono font-semibold text-[#0F172A]">{s.sensorId}</span> },
            { key: 'name', header: 'Name' },
            { key: 'zoneId', header: 'Zone', render: (s) => <span className="font-mono">{s.zoneId}</span> },
            { key: 'latestValue', header: 'Current Reading', render: (s) => <span className="font-mono">{s.latestValue} {s.unit}</span> },
            { key: 'sourceMode', header: 'Source' },
            { key: 'status', header: 'Status', align: 'right', render: (s) => <StatusBadge status={s.status} size="xs" /> },
          ]}
        />
      )}

      {reportTab === 'alerts' && (
        <DataTable
          keyField="alertId"
          data={filteredAlerts}
          columns={[
            { key: 'alertId', header: 'Alert ID', render: (a) => <span className="font-mono font-semibold text-[#0F172A]">{a.alertId}</span> },
            { key: 'title', header: 'Incident' },
            { key: 'zoneId', header: 'Zone' },
            { key: 'severity', header: 'Severity', render: (a) => <StatusBadge status={a.severity} size="xs" /> },
            { key: 'status', header: 'State', render: (a) => <StatusBadge status={a.status} size="xs" /> },
            { key: 'createdAt', header: 'Timestamp', align: 'right', render: (a) => <span className="font-mono text-[#64748B]">{new Date(a.createdAt).toLocaleString()}</span> },
          ]}
        />
      )}

      {canViewWorkers && reportTab === 'workers' && (
        <DataTable
          keyField="workerId"
          data={filteredWorkers}
          columns={[
            { key: 'workerId', header: 'Worker ID', render: (w) => <span className="font-mono font-semibold text-[#0F172A]">{w.workerId}</span> },
            { key: 'name', header: 'Name' },
            { key: 'designation', header: 'Role' },
            {
              key: 'currentZoneId',
              header: 'Current Zone',
              render: (w) => <span className="font-mono font-semibold text-[#0F172A]">{w.isInsideMine ? w.currentZoneId || w.assignedZoneId : 'OUTSIDE'}</span>,
            },
            { key: 'assignedZoneId', header: 'Assigned Zone (HR)' },
            { key: 'lastCheckpoint', header: 'RFID Checkpoint' },
            { key: 'status', header: 'Status', align: 'right', render: (w) => <StatusBadge status={w.status} size="xs" /> },
          ]}
        />
      )}

      {canViewEquipment && reportTab === 'equipment' && (
        <DataTable
          keyField="equipmentId"
          data={filteredEquipment}
          columns={[
            { key: 'equipmentId', header: 'Asset ID', render: (e) => <span className="font-mono font-semibold text-[#0F172A]">{e.equipmentId}</span> },
            { key: 'name', header: 'Equipment Name' },
            { key: 'type', header: 'Type' },
            { key: 'zoneId', header: 'Zone' },
            { key: 'operatingMode', header: 'Operating Mode' },
            { key: 'status', header: 'Status', align: 'right', render: (e) => <StatusBadge status={e.fault ? 'CRITICAL' : e.status || (e.isOn ? 'ONLINE' : 'OFFLINE')} size="xs" /> },
          ]}
        />
      )}
      </>
      )}

      <div className="text-xs text-[#64748B] flex items-center gap-1.5">
        <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F172A]" />
        {showFullOperationalTabs
          ? 'Reports reflect persisted MongoDB telemetry and operational records authorized for your role.'
          : 'Scoped to authorized safety telemetry & hazard compliance archives.'}
      </div>
    </div>
  );
}
