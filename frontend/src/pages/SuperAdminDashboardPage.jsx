import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { hoverLift, hoverSlideRight, SPRING, staggerContainer, staggerItem, tapScale } from '../utils/motion';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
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
  Users,
  Wrench,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { useMine } from '../contexts/MineContext';
import PageHeader from '../components/PageHeader';
import StatusBadge from '../components/StatusBadge';
import { SuperAdminSkeleton } from '../components/Skeletons';
import { openExternalSimulator } from '../utils/externalSimulator';

const DIRECTORY_GROUPS = [
  {
    group: 'Access & Governance',
    items: [
      { title: 'User Management', desc: 'Accounts, role & zone assignments, password resets', to: '/users', icon: Users },
      { title: 'Roles & Permissions', desc: 'Module-level view, edit, delete & export policies', to: '/roles', icon: Shield },
      { title: 'Security Audit Logs', desc: 'Logins, configuration changes & access denials', to: '/audit-logs', icon: ScrollText },
      { title: 'System Settings', desc: 'Data source mode, thresholds & safety rules', to: '/settings', icon: Settings },
    ],
  },
  {
    group: 'Mine Operations',
    items: [
      { title: 'Mine Zones', desc: 'Sectors, underground depth, crew & fan baselines', to: '/zones', icon: MapPin },
      { title: 'Workforce & RFID', desc: 'Personnel registry & portal check-in logs', to: '/workers', icon: KeyRound },
      { title: 'Equipment & Fans', desc: 'Exhaust ventilation, machinery & alarm relays', to: '/equipment', icon: Wrench },
      { title: 'Alerts & Incidents', desc: 'Hazard triage, escalations & resolution history', to: '/alerts', icon: AlertTriangle },
    ],
  },
  {
    group: 'Telemetry & Integrations',
    items: [
      { title: 'Sensors & Calibration', desc: 'MQ-4, MQ-7, DHT22, PMS5003 slope & limits', to: '/sensors', icon: Radio },
      { title: 'ESP32 Gateway', desc: 'Hardware endpoints, API keys & Wokwi bridge', to: '/hardware', icon: Cpu },
      { title: 'Reports & Exports', desc: 'Telemetry CSV archives & printable summaries', to: '/reports', icon: FileSpreadsheet },
      { title: '3D Digital Twin', desc: 'Real-time subterranean cutaway visualization', to: '/digital-twin', icon: Box },
    ],
  },
];

export default function SuperAdminDashboardPage() {
  const navigate = useNavigate();
  const { mineStatus, zones, alerts, sensors, workers, initialLoading } = useMine();
  const [recentAudits, setRecentAudits] = useState([]);

  useEffect(() => {
    api
      .get('/audit-logs?limit=7')
      .then(({ data }) => setRecentAudits(data.logs || []))
      .catch(() => {});

    const socket = getSocket();
    if (!socket) return undefined;
    const onAuditNew = (entry) => {
      if (!entry) return;
      setRecentAudits((prev) => [entry, ...prev.filter((x) => x.auditId !== entry.auditId)].slice(0, 7));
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
        title="Administration & Telemetry"
        subtitle="System governance, live underground sector metrics, and security audit trail"
        actions={
          <>
            <Link to="/overview" className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <LayoutDashboard className="h-3.5 w-3.5" /> Live Overview
            </Link>
            <button type="button" onClick={openExternalSimulator} className="mono-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5">
              <ExternalLink className="h-3.5 w-3.5" /> Sensor Simulator
            </button>
            <Link to="/digital-twin" className="mono-btn-primary px-4 py-2 text-xs flex items-center gap-1.5">
              <Box className="h-3.5 w-3.5" /> 3D Twin
            </Link>
          </>
        }
      />

      {initialLoading && zones.length === 0 ? (
        <SuperAdminSkeleton />
      ) : (
      <>
      {/* Segmented Operational Summary Strips (Dense, scannable, non-card-wall) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="mono-card overflow-hidden">
          <div className="px-4 py-2.5 bg-[#FAFAFA] border-b border-[#E4E4E7] flex items-center justify-between text-[11px] font-medium text-[#52525B]">
            <span>Access Control &amp; System Health</span>
            <span className="font-mono text-[#09090B]">
              {health.apiStatus || 'HEALTHY'} ({health.memoryMb} MB · {health.databaseMode})
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7]">
            <button onClick={() => navigate('/users')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Total Users</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-[#09090B] mt-1">{totalUsers}</div>
            </button>
            <button onClick={() => navigate('/users')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Active Users</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-[#15803D] mt-1">{activeUsers}</div>
            </button>
            <button onClick={() => navigate('/users')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Inactive Users</div>
              <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${inactiveUsers > 0 ? 'text-[#D97706]' : 'text-[#09090B]'}`}>
                {inactiveUsers}
              </div>
            </button>
            <button onClick={() => navigate('/roles')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Total Roles</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-[#09090B] mt-1">{totalRoles}</div>
            </button>
          </div>
        </div>

        <div className="mono-card overflow-hidden">
          <div className="px-4 py-2.5 bg-[#FAFAFA] border-b border-[#E4E4E7] flex items-center justify-between text-[11px] font-medium text-[#52525B]">
            <span>Mine Operations &amp; Telemetry</span>
            <span className="font-mono text-[#09090B]">
              {mineStatus?.dataMode || 'SIMULATION'} PIPELINE · {totalZones} ZONES
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E4E4E7]">
            <button onClick={() => navigate('/sensors')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Total Sensors</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-[#09090B] mt-1">{totalSensors}</div>
            </button>
            <button onClick={() => navigate('/sensors')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Online / Offline</div>
              <div className="text-xl font-semibold font-mono tabular-nums mt-1">
                <span className="text-[#15803D]">{onlineSensors}</span>
                <span className="text-[#A1A1AA] text-sm"> / </span>
                <span className={offlineSensors > 0 ? 'text-[#D97706]' : 'text-[#71717A]'}>{offlineSensors}</span>
              </div>
            </button>
            <button onClick={() => navigate('/workers')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Active Workers</div>
              <div className="text-xl font-semibold font-mono tabular-nums text-[#09090B] mt-1">{activeWorkers}</div>
            </button>
            <button onClick={() => navigate('/alerts')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Active Alerts</div>
              <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${activeAlerts > 0 ? 'text-[#D97706]' : 'text-[#09090B]'}`}>
                {activeAlerts}
              </div>
            </button>
            <button onClick={() => navigate('/alerts')} className="p-4 text-left hover:bg-[#FAFAFA] transition-colors">
              <div className="text-[11px] text-[#71717A]">Critical</div>
              <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${criticalIncidents > 0 ? 'text-[#DC2626]' : 'text-[#15803D]'}`}>
                {criticalIncidents}
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workbench: Sector Status Table + Audit Ledger Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 mono-card overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B]">Underground Sector Readiness</h2>
              <p className="text-xs text-[#71717A]">Select a row to inspect live geometry and sensors in 3D</p>
            </div>
            <Link to="/zones" className="text-xs font-medium text-[#09090B] hover:underline flex items-center gap-1">
              <span>Manage zones</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#FAFAFA] text-[#52525B] border-b border-[#E4E4E7]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sector</th>
                  <th className="px-4 py-2.5 font-medium">Depth</th>
                  <th className="px-4 py-2.5 font-medium">Sensors</th>
                  <th className="px-4 py-2.5 font-medium">Crew</th>
                  <th className="px-4 py-2.5 font-medium">Fan Speed</th>
                  <th className="px-4 py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7]">
                {zones.map((z) => {
                  const zSensors = sensors.filter((s) => s.zoneId === z.zoneId);
                  const zOnline = zSensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI').length;
                  const zWorkers = workers.filter((w) => w.isInsideMine && (w.currentZoneId || w.assignedZoneId) === z.zoneId).length;
                  return (
                    <tr
                      key={z.zoneId}
                      onClick={() => navigate(`/digital-twin?zone=${z.zoneId}`)}
                      className="cursor-pointer hover:bg-[#FAFAFA] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-[#09090B]">{z.zoneId}</div>
                        <div className="text-[11px] text-[#71717A]">{z.name}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#52525B]">{z.depthMeters}m</td>
                      <td className="px-4 py-3 font-mono text-[#09090B]">
                        {zOnline}/{zSensors.length}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#09090B]">{zWorkers}</td>
                      <td className="px-4 py-3 font-mono text-[#09090B]">{z.fanSpeedPercent ?? 0}%</td>
                      <td className="px-4 py-3 text-right">
                        <StatusBadge status={z.status || 'NORMAL'} size="xs" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 mono-card overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-[#E4E4E7] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#09090B]">Recent Audit Activity</h2>
              <p className="text-xs text-[#71717A]">Authentication, role edits &amp; denied operations</p>
            </div>
            <Link to="/audit-logs" className="text-xs font-medium text-[#09090B] hover:underline flex items-center gap-1">
              <span>Full log</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[#E4E4E7] flex-1 max-h-[300px] overflow-y-auto">
            {recentAudits.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#71717A]">No recent events logged.</div>
            ) : (
              <AnimatePresence initial={false}>
                {recentAudits.map((a, idx) => (
                  <motion.div
                    key={a._id || a.auditId}
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ ...SPRING.macSoft, delay: Math.min(idx * 0.03, 0.2) }}
                    className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-[#FAFAFA]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-[#09090B]">{a.action}</span>
                        <span className="text-[10px] font-mono text-[#71717A]">{a.module}</span>
                      </div>
                      <div className="text-[11px] text-[#52525B] truncate mt-0.5">
                        {a.username} ({a.role})
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <StatusBadge status={a.status === 'SUCCESS' ? 'ONLINE' : 'CRITICAL'} label={a.status} size="xs" />
                      <div className="text-[10px] font-mono text-[#71717A] mt-1">
                        {new Date(a.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>

      {/* Grouped System Directory */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 lg:grid-cols-3 gap-4"
      >
        {DIRECTORY_GROUPS.map((section) => (
          <motion.div
            key={section.group}
            variants={staggerItem}
            whileHover={hoverLift}
            className="mono-card overflow-hidden"
          >
            <div className="px-4 py-3 bg-[#FAFAFA] border-b border-[#E4E4E7] text-xs font-semibold text-[#09090B]">
              {section.group}
            </div>
            <div className="divide-y divide-[#E4E4E7]">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    to={item.to}
                    className="group px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAFAFA] transition-colors"
                  >
                    <motion.div
                      whileHover={hoverSlideRight}
                      className="flex items-center gap-3 min-w-0"
                    >
                      <Icon className="h-4 w-4 text-[#71717A] group-hover:text-[#09090B] shrink-0 transition-transform group-hover:scale-110" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#09090B] truncate">{item.title}</div>
                        <div className="text-[11px] text-[#71717A] truncate">{item.desc}</div>
                      </div>
                    </motion.div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] group-hover:text-[#09090B] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                );
              })}
            </div>
          </motion.div>
        ))}
      </motion.div>
      </>
      )}
    </div>
  );
}
