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
  MapPin,
  QrCode,
  ScrollText,
  Settings,
  Shield,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';

export const ROLES = {
  SUPER_ADMIN: 'Super Admin',
  MINE_MANAGER: 'Mine Manager',
  SAFETY_OFFICER: 'Safety Officer',
  MINE_SUPERVISOR: 'Mine Supervisor',
  IOT_ENGINEER: 'Sensor / IoT Engineer',
  WORKER: 'Worker',
  AUDITOR: 'Auditor / Viewer',
};

export const ACTIONS = ['view', 'create', 'edit', 'delete', 'export', 'approve', 'manage'];

export const ACTION_LABELS = {
  view: 'View',
  create: 'Create',
  edit: 'Edit',
  delete: 'Delete',
  export: 'Export',
  approve: 'Approve',
  manage: 'Manage',
};

export const MODULES = [
  { key: 'dashboard', label: 'Dashboard Overview' },
  { key: 'digitalTwin', label: '3D Digital Twin' },
  { key: 'mineZones', label: 'Mine Zones' },
  { key: 'sensors', label: 'Sensors & Telemetry' },
  { key: 'workers', label: 'Workers & RFID' },
  { key: 'equipment', label: 'Equipment & Fans' },
  { key: 'alerts', label: 'Alerts & Incidents' },
  { key: 'analytics', label: 'Analytics & History' },
  { key: 'reports', label: 'Reports & Exports' },
  { key: 'integrations', label: 'Hardware / ESP32' },
  { key: 'users', label: 'User Management' },
  { key: 'roles', label: 'Roles & Permissions' },
  { key: 'settings', label: 'System Settings' },
  { key: 'auditLogs', label: 'Audit Logs' },
];

export const ROLE_META = {
  [ROLES.SUPER_ADMIN]: {
    badge: 'Super Admin',
    homeTitle: 'Super Admin Control Center',
    subtitle: 'Unrestricted master control across users, roles, zones, telemetry, hardware, and audit logs',
  },
  [ROLES.MINE_MANAGER]: {
    badge: 'Mine Manager',
    homeTitle: 'Operational Command',
    subtitle: 'Full mine operations, zone assignments, workforce attendance, fleet & reports',
  },
  [ROLES.SAFETY_OFFICER]: {
    badge: 'Safety Officer',
    homeTitle: 'Safety Command',
    subtitle: 'Atmospheric safety monitoring, hazard mapping, inspections & compliance reports',
  },
  [ROLES.MINE_SUPERVISOR]: {
    badge: 'Mine Supervisor',
    homeTitle: 'Assigned Zone Operations',
    subtitle: 'Assigned mine sectors, crew RFID roll-call, zone ventilation & inspections',
  },
  [ROLES.IOT_ENGINEER]: {
    badge: 'IoT Engineer',
    homeTitle: 'Sensor & IoT Telemetry',
    subtitle: 'Sensor registration, calibration, ESP32 device connectivity & ingestion health',
  },
  [ROLES.WORKER]: {
    badge: 'Worker Portal',
    homeTitle: 'Personal Safety Portal',
    subtitle: 'Personal profile, assigned zone safety, RFID history, tasks & hazard reporting',
  },
  [ROLES.AUDITOR]: {
    badge: 'Auditor (Read-Only)',
    homeTitle: 'Compliance Audit View',
    subtitle: 'Read-only oversight of 3D Twin, historical telemetry, incidents & approved exports',
  },
};

export function getRoleMeta(userOrRole) {
  const roleName = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role;
  if (ROLE_META[roleName]) return ROLE_META[roleName];
  return {
    badge: userOrRole?.roleBadge || roleName || 'Custom Role',
    homeTitle: `${roleName || 'Operator'} Dashboard`,
    subtitle: 'Permission-driven module workspace configured by Super Admin',
  };
}

export function isSuperAdminUser(user) {
  if (!user) return false;
  return Boolean(user.isSuperAdmin || user.role === ROLES.SUPER_ADMIN);
}

export function hasPerm(user, moduleKey, action = 'view') {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  if (!moduleKey) return false;
  return Boolean(user.effectivePermissions?.[moduleKey]?.[action]);
}

export function hasAnyPerm(user, pairs = []) {
  if (!user) return false;
  if (isSuperAdminUser(user)) return true;
  return pairs.some(([mod, act]) => hasPerm(user, mod, act));
}

export function getAllowedZones(user) {
  if (!user || isSuperAdminUser(user)) return ['ALL'];
  if (Array.isArray(user.allowedZones) && user.allowedZones.length > 0) return user.allowedZones;
  if (Array.isArray(user.assignedZones) && user.assignedZones.length > 0) return user.assignedZones;
  return ['ALL'];
}

export function isZoneRestricted(user) {
  if (!user || isSuperAdminUser(user)) return false;
  const zones = getAllowedZones(user);
  return Boolean(user.zoneScoped) && !zones.includes('ALL');
}

export function isWorkerRole(user) {
  return user?.role === ROLES.WORKER;
}

export function getSidebarNavForUser(user) {
  if (!user) return [];

  if (user.role === ROLES.WORKER && !isSuperAdminUser(user)) {
    const items = [{ to: '/', label: 'My Safety Portal', icon: HardHat, end: true }];
    if (hasPerm(user, 'alerts', 'view') && user.customPermissions?.alerts?.view === true) {
      items.push({ to: '/alerts', label: 'Zone Hazards', icon: AlertTriangle });
    }
    return items;
  }

  const nav = [];
  const superAdmin = isSuperAdminUser(user);

  if (superAdmin) {
    nav.push({ to: '/', label: 'Super Admin Control', icon: Shield, end: true });
    nav.push({ to: '/overview', label: 'Mine Overview', icon: LayoutDashboard });
  } else if (hasPerm(user, 'dashboard', 'view')) {
    nav.push({ to: '/', label: getRoleMeta(user).homeTitle, icon: LayoutDashboard, end: true });
  }

  if (hasPerm(user, 'digitalTwin', 'view')) {
    nav.push({ to: '/digital-twin', label: '3D Digital Twin', icon: Box });
  }
  if (hasPerm(user, 'mineZones', 'view')) {
    nav.push({ to: '/zones', label: 'Mine Zones', icon: MapPin });
  }
  if (hasPerm(user, 'sensors', 'view')) {
    nav.push({ to: '/sensors', label: 'Sensors & Telemetry', icon: Activity });
  }
  if (hasPerm(user, 'workers', 'view')) {
    nav.push({ to: '/workers', label: 'Workers Registry', icon: Users });
  }
  if (hasPerm(user, 'equipment', 'view')) {
    nav.push({ to: '/equipment', label: 'Equipment & Fans', icon: Wrench });
  }
  if (hasPerm(user, 'alerts', 'view')) {
    nav.push({ to: '/alerts', label: 'Alerts & Incidents', icon: AlertTriangle });
  }
  if (hasPerm(user, 'workers', 'edit')) {
    nav.push({ to: '/shift-log', label: 'RFID Checkpoint Log', icon: QrCode });
  }
  if (hasPerm(user, 'analytics', 'view')) {
    nav.push({ to: '/analytics', label: 'Analytics', icon: BarChart3 });
    nav.push({ to: '/history', label: 'Historical Data', icon: Database });
  }
  if (hasPerm(user, 'reports', 'view')) {
    nav.push({ to: '/reports', label: 'Reports & Exports', icon: FileSpreadsheet });
  }
  if (hasPerm(user, 'integrations', 'view')) {
    nav.push({ to: '/hardware', label: 'ESP32 Integrations', icon: Cpu });
  }
  if (hasPerm(user, 'users', 'view')) {
    nav.push({ to: '/users', label: 'User Management', icon: KeyRound });
  }
  if (hasPerm(user, 'roles', 'view')) {
    nav.push({ to: '/roles', label: 'Roles & Permissions', icon: ShieldCheck });
  }
  if (hasPerm(user, 'auditLogs', 'view')) {
    nav.push({ to: '/audit-logs', label: 'Audit Logs', icon: ScrollText });
  }
  if (hasPerm(user, 'settings', 'view')) {
    nav.push({ to: '/settings', label: 'System Settings', icon: Settings });
  }

  return nav;
}
