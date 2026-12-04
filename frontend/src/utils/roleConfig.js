import {
  Activity,
  AlertTriangle,
  BarChart3,
  Box,
  Cpu,
  Database,
  FileSpreadsheet,
  HardHat,
  KeyRound,
  LayoutDashboard,
  QrCode,
  Radio,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';

export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  MINE_ADMIN: 'Mine Administrator',
  SAFETY_OFFICER: 'Safety Officer',
  MINE_SUPERVISOR: 'Mine Supervisor',
};

export const ROLE_META = {
  [ROLES.SUPER_ADMIN]: {
    badge: 'Full Admin Panel',
    homeTitle: 'Overview',
    subtitle: 'Full master access across 3D Digital Twin, all 3 operational modules, user governance, hardware & analytics',
    accentBg: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  [ROLES.MINE_ADMIN]: {
    badge: 'Mine Admin Module',
    homeTitle: 'Operations Hub',
    subtitle: 'Workforce HR registry, heavy equipment fleet, ESP32 hardware nodes & maintenance orders',
    accentBg: 'bg-[#ECFEFF] text-[#0E7490] border-[#A5F3FC]',
  },
  [ROLES.SAFETY_OFFICER]: {
    badge: 'Safety Officer Module',
    homeTitle: 'Safety Command',
    subtitle: 'Atmospheric gas compliance, hazard triage & resolution, evacuation sirens & safety audits',
    accentBg: 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]',
  },
  [ROLES.MINE_SUPERVISOR]: {
    badge: 'Supervisor Module',
    homeTitle: 'Shift Operations',
    subtitle: 'Underground crew roll-call, RFID portal check-in/out, zone exhaust fans & shift handovers',
    accentBg: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
};

export const ROLE_ALLOWED_ROUTES = {
  [ROLES.SUPER_ADMIN]: [
    '/',
    '/digital-twin',
    '/users',
    '/sensors',
    '/workers',
    '/equipment',
    '/hardware',
    '/alerts',
    '/shift-log',
    '/analytics',
    '/history',
    '/reports',
    '/settings',
    '/sensor-simulator',
    '/admin-module',
    '/safety-module',
    '/supervisor-module',
  ],
  [ROLES.MINE_ADMIN]: ['/', '/workers', '/equipment', '/hardware'],
  [ROLES.SAFETY_OFFICER]: ['/', '/sensors', '/alerts', '/history', '/reports'],
  [ROLES.MINE_SUPERVISOR]: ['/', '/shift-log'],
};

export function getRoleMeta(role) {
  return ROLE_META[role] || ROLE_META[ROLES.SUPER_ADMIN];
}

export function canAccessRoute(role, pathname) {
  const allowed = ROLE_ALLOWED_ROUTES[role] || ['/'];
  return allowed.includes(pathname);
}

// Strict Create / Edit / Remove / Control Privileges (Super Admin has ALL; other 3 strictly isolated)
export function canManageUsers(role) {
  return role === ROLES.SUPER_ADMIN;
}

export function canControlSimulator(role) {
  return role === ROLES.SUPER_ADMIN;
}

export function canSwitchDataMode(role) {
  return role === ROLES.SUPER_ADMIN;
}

export function canViewDigitalTwin(role) {
  return role === ROLES.SUPER_ADMIN;
}

export function canManageWorkers(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.MINE_ADMIN;
}

export function canDeleteWorkers(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.MINE_ADMIN;
}

export function canManageEquipment(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.MINE_ADMIN;
}

export function canProvisionDevices(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.MINE_ADMIN;
}

export function canResolveAlerts(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER;
}

export function canDeleteResolvedAlerts(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER;
}

export function canAcknowledgeAlerts(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER || role === ROLES.MINE_SUPERVISOR;
}

export function canEditAutoSafety(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER;
}

export function canTriggerEvacuation(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER;
}

export function canRfidDispatch(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.MINE_SUPERVISOR;
}

export function canDeleteOperationTask(role, task) {
  if (!task || !role) return false;
  if (role === ROLES.SUPER_ADMIN) return true;
  if (task.type === 'MAINTENANCE') return role === ROLES.MINE_ADMIN;
  if (task.type === 'INSPECTION') return role === ROLES.SAFETY_OFFICER;
  if (task.type === 'SHIFT_HANDOVER') return role === ROLES.MINE_SUPERVISOR;
  if (task.type === 'ESCALATION') {
    if (role === ROLES.SAFETY_OFFICER || role === ROLES.MINE_ADMIN) return true;
    return role === ROLES.MINE_SUPERVISOR && task.createdByRole === ROLES.MINE_SUPERVISOR;
  }
  return false;
}

export function getSidebarNavForRole(role) {
  if (role === ROLES.MINE_ADMIN) {
    return [
      { to: '/', label: 'Operations Hub', icon: LayoutDashboard, end: true },
      { to: '/workers', label: 'Workforce Registry', icon: Users },
      { to: '/equipment', label: 'Equipment Fleet', icon: Wrench },
      { to: '/hardware', label: 'ESP32 Hardware Nodes', icon: Cpu },
    ];
  }

  if (role === ROLES.SAFETY_OFFICER) {
    return [
      { to: '/', label: 'Safety Command', icon: ShieldCheck, end: true },
      { to: '/sensors', label: 'Live Gas Sensors', icon: Radio },
      { to: '/alerts', label: 'Hazard Alerts', icon: AlertTriangle },
      { to: '/history', label: 'Telemetry Logs', icon: Database },
      { to: '/reports', label: 'Compliance Reports', icon: FileSpreadsheet },
    ];
  }

  if (role === ROLES.MINE_SUPERVISOR) {
    return [
      { to: '/', label: 'Shift Operations', icon: HardHat, end: true },
      { to: '/shift-log', label: 'RFID Gate Log', icon: QrCode },
    ];
  }

  // Super Admin: Full Master Admin Panel Access Across All Modules & Systems
  return [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/digital-twin', label: '3D Digital Twin', icon: Box },
    { to: '/users', label: 'User & Role Access', icon: KeyRound },
    { to: '/sensors', label: 'Live Sensors', icon: Activity },
    { to: '/workers', label: 'Worker Monitoring', icon: Users },
    { to: '/equipment', label: 'Equipment Monitoring', icon: Wrench },
    { to: '/hardware', label: 'ESP32 Hardware', icon: Cpu },
    { to: '/alerts', label: 'Alerts & Incidents', icon: AlertTriangle },
    { to: '/shift-log', label: 'RFID Gate Log', icon: QrCode },
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/history', label: 'Historical Data', icon: Database },
    { to: '/reports', label: 'Reports', icon: FileSpreadsheet },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];
}
