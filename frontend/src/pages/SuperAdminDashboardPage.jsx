import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  Cpu,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  MapPin,
  Radio,
  ScrollText,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { useMine } from '../contexts/MineContext';
import PageHeader from '../components/PageHeader';
import MetricCard from '../components/MetricCard';
import StatusBadge from '../components/StatusBadge';
import { openExternalSimulator } from '../utils/externalSimulator';

const MANAGEMENT_MODULES = [
  { num: '01', title: 'User Management', desc: 'Create, edit, suspend, assign roles/zones & reset passwords', to: '/users', icon: Users },
  { num: '02', title: 'Role Management', desc: 'Create, clone, activate or customize system & custom roles', to: '/roles', icon: Shield },
  { num: '03', title: 'Permission Management', desc: 'Configure module View/Create/Edit/Delete/Export/Approve/Manage', to: '/roles', icon: KeyRound },
  { num: '04', title: 'Mine Zone Management', desc: 'Configure sectors, depths, fans & operational zone assignments', to: '/zones', icon: MapPin },
  { num: '05', title: 'Sensor Management', desc: 'Register sensors, calibrate slope/intercept & threshold rules', to: '/sensors', icon: Radio },
  { num: '06', title: 'Worker Management', desc: 'Personnel registry, RFID cards, zone assignment & attendance', to: '/workers', icon: UserCheck },
  { num: '07', title: 'Equipment Management', desc: 'Heavy machinery fleet, exhaust ventilation & buzzer testing', to: '/equipment', icon: Wrench },
  { num: '08', title: 'Alert Management', desc: 'Acknowledge, resolve, inspect & delete hazard incident logs', to: '/alerts', icon: AlertTriangle },
  { num: '09', title: 'Reports Management', desc: 'Cross-mine CSV exports, compliance tables & printable audits', to: '/reports', icon: FileSpreadsheet },
  { num: '10', title: 'System Settings', desc: 'Global Simulation vs Hardware mode, security lock & simulator', to: '/settings', icon: Settings },
  { num: '11', title: 'Integration Settings', desc: 'ESP32 / Wokwi gateway provisioning, keys & firmware stream', to: '/hardware', icon: Cpu },
  { num: '12', title: 'Audit Logs', desc: 'Immutable logins, RBAC changes, exports & rejected requests', to: '/audit-logs', icon: ScrollText },
];

export default function SuperAdminDashboardPage() {
  const navigate = useNavigate();
  const { mineStatus, zones, alerts, sensors, workers } = useMine();
  const [recentAudits, setRecentAudits] = useState([]);

  useEffect(() => {
    api
      .get('/audit-logs?limit=6')
      .then(({ data }) => setRecentAudits(data.logs || []))
      .catch(() => {});

    const socket = getSocket();
    if (!socket) return undefined;
    const onAuditNew = (entry) => {
      if (!entry) return;
      setRecentAudits((prev) => [entry, ...prev.filter((x) => x.auditId !== entry.auditId)].slice(0, 6));
    };
    socket.on('audit:new', onAuditNew);
    return () => socket.off('audit:new', onAuditNew);
  }, []);

  const rbac = mineStatus?.rbacSummary || {};
  const kpis = mineStatus?.kpis || {};
  const health = rbac.systemHealth || { apiStatus: 'HEALTHY', databaseMode: 'embedded-mongodb', uptimeSeconds: 0, memoryMb: 0 };

  const totalUsers = rbac.totalUsers ?? 0;
  const activeUsers = rbac.activeUsers ?? 0;
  const inactiveUsers = rbac.inactiveUsers ?? 0;
  const totalRoles = rbac.totalRoles ?? 7;

  const totalZones = kpis.totalZones ?? zones.length;
  const totalSensors = kpis.totalSensors ?? sensors.length;
  const onlineSensors = kpis.onlineSensors ?? 0;
  const offlineSensors = kpis.offlineSensors ?? Math.max(0, totalSensors - onlineSensors);
  const activeWorkers = kpis.workersInside ?? workers.filter((w) => w.isInsideMine).length;
  const activeAlerts = kpis.unreadAlertsCount ?? alerts.filter((a) => a.status !== 'RESOLVED').length;
  const criticalIncidents = kpis.criticalIncidents ?? alerts.filter((a) => a.severity === 'CRITICAL' && a.status !== 'RESOLVED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Control Center"
        subtitle="Master RBAC governance, live operational telemetry, system health, and unrestricted module access"
        badge={
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#09090B] text-white text-[11px] font-mono font-semibold">
            UNRESTRICTED MASTER ACCESS
          </span>
        }
        actions={
          <>
            <Link to="/overview" className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <LayoutDashboard className="h-3.5 w-3.5" /> Live Mine Overview
            </Link>
            <button type="button" onClick={openExternalSimulator} className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <ExternalLink className="h-3.5 w-3.5" /> External Sensor Sim
            </button>
            <Link to="/digital-twin" className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5" /> 3D Digital Twin
            </Link>
          </>
        }
      />

      {/* All 12 Required Executive + RBAC Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        <MetricCard title="Total Users" value={totalUsers} subtitle="Registered accounts" icon={Users} onClick={() => navigate('/users')} />
        <MetricCard title="Active Users" value={activeUsers} subtitle="Enabled operators" icon={UserCheck} tone="success" onClick={() => navigate('/users')} />
        <MetricCard title="Inactive Users" value={inactiveUsers} subtitle="Suspended / disabled" icon={UserX} tone={inactiveUsers > 0 ? 'warning' : 'neutral'} onClick={() => navigate('/users')} />
        <MetricCard title="Total Roles" value={totalRoles} subtitle="System & custom RBAC" icon={ShieldCheck} onClick={() => navigate('/roles')} />
        <MetricCard title="Total Mine Zones" value={totalZones} subtitle="Monitored sectors" icon={MapPin} onClick={() => navigate('/zones')} />
        <MetricCard title="Total Sensors" value={totalSensors} subtitle={`${mineStatus?.dataMode || 'SIMULATION'} pipeline`} icon={Radio} onClick={() => navigate('/sensors')} />

        <MetricCard title="Online Sensors" value={onlineSensors} subtitle="Telemetry active" icon={Activity} tone="success" onClick={() => navigate('/sensors')} />
        <MetricCard title="Offline Sensors" value={offlineSensors} subtitle="Disconnected / awaiting" icon={WifiOff} tone={offlineSensors > 0 ? 'warning' : 'neutral'} onClick={() => navigate('/sensors')} />
        <MetricCard title="Active Workers" value={activeWorkers} subtitle="Underground RFID count" icon={Users} onClick={() => navigate('/workers')} />
        <MetricCard title="Active Alerts" value={activeAlerts} subtitle="Unresolved hazards" icon={AlertTriangle} tone={activeAlerts > 0 ? 'warning' : 'neutral'} onClick={() => navigate('/alerts')} />
        <MetricCard title="Critical Incidents" value={criticalIncidents} subtitle="Immediate priority" icon={ShieldAlert} tone={criticalIncidents > 0 ? 'critical' : 'success'} onClick={() => navigate('/alerts')} />
        <MetricCard
          title="System Health"
          value={health.apiStatus || 'HEALTHY'}
          subtitle={`${health.databaseMode} • ${health.memoryMb} MB`}
          icon={Cpu}
          tone="success"
          onClick={() => navigate('/audit-logs')}
        />
      </div>

      {/* Live Mine Sector Pulse + Security Audit Activity Stream */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 mono-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#09090B]" />
                <span>Live Mine Sector Readiness</span>
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">Click any sector to jump straight into its 3D Digital Twin view</p>
            </div>
            <Link to="/zones" className="text-xs font-semibold text-[#09090B] hover:underline">
              Manage Zones →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {zones.map((z) => {
              const zSensors = sensors.filter((s) => s.zoneId === z.zoneId);
              const zOnline = zSensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI').length;
              const zWorkers = workers.filter((w) => w.assignedZoneId === z.zoneId && w.isInsideMine).length;
              return (
                <button
                  key={z.zoneId}
                  onClick={() => navigate(`/digital-twin?zone=${z.zoneId}`)}
                  className="text-left p-3.5 rounded-xl bg-[#FAFAFA] hover:bg-white border border-[#E4E4E7] hover:border-[#09090B] transition-all space-y-2.5 group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-[#18181B] text-white">
                      {z.zoneId}
                    </span>
                    <StatusBadge status={z.status || 'NORMAL'} size="xs" />
                  </div>
                  <div className="text-xs font-semibold text-[#09090B] truncate">{z.name}</div>
                  <div className="grid grid-cols-3 gap-1.5 text-center pt-2 border-t border-[#E4E4E7] text-[10px]">
                    <div>
                      <div className="text-[#71717A]">Sensors</div>
                      <div className="font-mono font-semibold text-[#09090B]">{zOnline}/{zSensors.length}</div>
                    </div>
                    <div>
                      <div className="text-[#71717A]">Crew</div>
                      <div className="font-mono font-semibold text-[#09090B]">{zWorkers}</div>
                    </div>
                    <div>
                      <div className="text-[#71717A]">Fan</div>
                      <div className="font-mono font-semibold text-[#09090B]">{z.fanSpeedPercent ?? 0}%</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-5 mono-card p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B] flex items-center gap-2">
                <ScrollText className="h-4 w-4 text-[#09090B]" />
                <span>Real-Time Security &amp; RBAC Activity</span>
              </h2>
              <p className="text-xs text-[#71717A] mt-0.5">Latest authentication, permission &amp; incident events</p>
            </div>
            <Link to="/audit-logs" className="text-xs font-semibold text-[#09090B] hover:underline">
              Full Ledger →
            </Link>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {recentAudits.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#71717A] bg-[#FAFAFA] rounded-xl border border-[#E4E4E7]">
                No recent audit events recorded.
              </div>
            ) : (
              recentAudits.map((a) => (
                <div
                  key={a._id || a.auditId}
                  className="p-3 rounded-lg bg-[#FAFAFA] border border-[#E4E4E7] flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[#09090B]">{a.action}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-[#E4E4E7] text-[#52525B]">
                        {a.module}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#71717A] truncate mt-0.5">
                      {a.username} ({a.role}) • {a.details || a.recordId || '—'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusBadge status={a.status === 'SUCCESS' ? 'ONLINE' : 'CRITICAL'} label={a.status} size="xs" />
                    <div className="text-[10px] font-mono text-[#71717A] mt-1">
                      {new Date(a.createdAt).toLocaleTimeString()}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Dedicated 12 Management Sections */}
      <div className="mono-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#09090B]">All 12 Platform Management Modules</h2>
            <p className="text-xs text-[#71717A] mt-0.5">Direct unrestricted navigation across every administrative, telemetry, security, and hardware console</p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-[#F4F4F5] border border-[#E4E4E7] text-[#18181B]">
            Audit Events: {rbac.recentAuditCount ?? 0}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {MANAGEMENT_MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Link
                key={m.num}
                to={m.to}
                className="group p-4 rounded-xl bg-[#FAFAFA] hover:bg-white border border-[#E4E4E7] hover:border-[#09090B] transition-all flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="h-9 w-9 rounded-lg bg-[#09090B] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-[11px] font-mono text-[#71717A] font-semibold">#{m.num}</span>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#09090B] flex items-center justify-between gap-1">
                    <span>{m.title}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#09090B] group-hover:translate-x-0.5 transition-all" />
                  </h3>
                  <p className="text-[11px] text-[#52525B] mt-1 leading-relaxed">{m.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
