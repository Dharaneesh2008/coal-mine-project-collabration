const ACTIONS = ['view', 'create', 'edit', 'delete', 'export', 'approve', 'manage'];

const MODULES = [
  { key: 'dashboard', label: 'Dashboard Overview', description: 'KPI metrics, zone health cards, and operational summaries' },
  { key: 'digitalTwin', label: '3D Digital Twin', description: 'Interactive 3D cutaway coal mine spatial twin & inspector' },
  { key: 'mineZones', label: 'Mine Zones & Assignments', description: 'Mine sectors, depth configs, and zone operational assignments' },
  { key: 'sensors', label: 'Sensors & Telemetry', description: 'Gas sensors, live telemetry, calibration, and thresholds' },
  { key: 'workers', label: 'Workers & RFID Attendance', description: 'Worker directory, attendance tracking, and RFID portal checkpoints' },
  { key: 'equipment', label: 'Equipment & Ventilation', description: 'Machinery assets, exhaust fans, and ventilation controls' },
  { key: 'alerts', label: 'Alerts & Incidents', description: 'Hazard notifications, incident creation, resolution & inspections' },
  { key: 'analytics', label: 'Analytics & History', description: 'Historical sensor logs, trends, and communication charts' },
  { key: 'reports', label: 'Reports & Exports', description: 'Operational, compliance, and CSV/printable reports' },
  { key: 'integrations', label: 'ESP32 & Hardware Gateway', description: 'ESP32/Wokwi node registration, API keys, and ingestion health' },
  { key: 'users', label: 'User Management', description: 'User accounts, activation/suspension, zone & password management' },
  { key: 'roles', label: 'Roles & Permissions', description: 'Custom roles and module-level permission matrix management' },
  { key: 'settings', label: 'System Settings & Mode', description: 'Global system mode (Simulation vs Hardware), security & simulator controls' },
  { key: 'auditLogs', label: 'Audit Logs', description: 'Immutable security, login, CRUD, and export audit trail' },
];

const MODULE_KEYS = MODULES.map((m) => m.key);

function emptyActionSet(val = false) {
  return ACTIONS.reduce((acc, act) => {
    acc[act] = Boolean(val);
    return acc;
  }, {});
}

function allowActions(...allowed) {
  const base = emptyActionSet(false);
  for (const act of allowed) {
    if (ACTIONS.includes(act)) base[act] = true;
  }
  return base;
}

function buildMatrix(overrides = {}, allTrue = false) {
  const matrix = {};
  for (const mod of MODULE_KEYS) {
    if (allTrue) {
      matrix[mod] = emptyActionSet(true);
    } else if (overrides[mod]) {
      matrix[mod] = { ...emptyActionSet(false), ...overrides[mod] };
    } else {
      matrix[mod] = emptyActionSet(false);
    }
  }
  return matrix;
}

const IMMUTABLE_AUDIT_ACTIONS = new Set(['create', 'edit', 'delete']);

const DEFAULT_ROLE_DEFINITIONS = [
  {
    name: 'Super Admin',
    slug: 'super-admin',
    badgeText: 'SUPER ADMIN',
    description: 'Unrestricted master governance across all modules, users, roles, zones, telemetry, hardware, and system security (audit logs remain strictly immutable).',
    isSystem: true,
    isSuperAdmin: true,
    isActive: true,
    defaultZoneScope: 'ALL',
    permissions: buildMatrix({ auditLogs: allowActions('view', 'export', 'approve', 'manage') }, true),
  },
  {
    name: 'Mine Manager',
    slug: 'mine-manager',
    badgeText: 'MINE MANAGER',
    description: 'Operational mine management across zones, 3D Digital Twin, sensors, worker attendance, equipment, alerts, and reports.',
    isSystem: true,
    isSuperAdmin: false,
    isActive: true,
    defaultZoneScope: 'ALL',
    permissions: buildMatrix({
      dashboard: allowActions('view', 'export'),
      digitalTwin: allowActions('view'),
      mineZones: allowActions('view', 'edit', 'manage'),
      sensors: allowActions('view', 'export'),
      workers: allowActions('view', 'edit', 'export'),
      equipment: allowActions('view', 'create', 'edit', 'approve', 'manage'),
      alerts: allowActions('view', 'create', 'edit', 'approve'),
      analytics: allowActions('view', 'export'),
      reports: allowActions('view', 'export'),
      integrations: allowActions('view'),
    }),
  },
  {
    name: 'Safety Officer',
    slug: 'safety-officer',
    badgeText: 'SAFETY OFFICER',
    description: 'Atmospheric safety monitoring, hazard mapping in 3D Twin, incident triage/resolution, inspections, and compliance reports.',
    isSystem: true,
    isSuperAdmin: false,
    isActive: true,
    defaultZoneScope: 'ALL',
    permissions: buildMatrix({
      dashboard: allowActions('view'),
      digitalTwin: allowActions('view'),
      mineZones: allowActions('view'),
      sensors: allowActions('view'),
      workers: allowActions('view'),
      equipment: allowActions('view', 'approve'),
      // Matches RBAC spec: can view, create, edit, approve/resolve & export incidents, cannot delete by default
      alerts: allowActions('view', 'create', 'edit', 'approve', 'export'),
      analytics: allowActions('view'),
      reports: allowActions('view', 'export'),
    }),
  },
  {
    name: 'Mine Supervisor',
    slug: 'mine-supervisor',
    badgeText: 'SUPERVISOR',
    description: 'Assigned mine-zone management for crew RFID roll-call, zone equipment & fans, inspections, and hazard reporting.',
    isSystem: true,
    isSuperAdmin: false,
    isActive: true,
    defaultZoneScope: 'ASSIGNED',
    permissions: buildMatrix({
      dashboard: allowActions('view'),
      digitalTwin: allowActions('view'),
      mineZones: allowActions('view'),
      sensors: allowActions('view'),
      workers: allowActions('view', 'edit'),
      equipment: allowActions('view', 'manage'),
      alerts: allowActions('view', 'create', 'edit'),
      analytics: allowActions('view'),
    }),
  },
  {
    name: 'Sensor / IoT Engineer',
    slug: 'sensor-iot-engineer',
    badgeText: 'IOT ENGINEER',
    description: 'Technical sensor lifecycle management, calibration, ESP32 device connectivity, technical alerts, and ingestion monitoring.',
    isSystem: true,
    isSuperAdmin: false,
    isActive: true,
    defaultZoneScope: 'ALL',
    permissions: buildMatrix({
      dashboard: allowActions('view'),
      digitalTwin: allowActions('view'),
      mineZones: allowActions('view'),
      sensors: allowActions('view', 'create', 'edit', 'delete', 'manage'),
      equipment: allowActions('view'), // Cannot issue unsafe real-world equipment actuation commands
      alerts: allowActions('view', 'create', 'edit'),
      analytics: allowActions('view', 'export'),
      integrations: allowActions('view', 'create', 'edit', 'delete', 'manage'),
    }),
  },
  {
    name: 'Worker',
    slug: 'worker',
    badgeText: 'WORKER PORTAL',
    description: 'Personal worker dashboard: assigned zone, personal RFID checkpoint attendance, tasks, safety training, and hazard alerts.',
    isSystem: true,
    isSuperAdmin: false,
    isActive: true,
    defaultZoneScope: 'ASSIGNED',
    permissions: buildMatrix({
      dashboard: allowActions('view'),
      mineZones: allowActions('view'),
      alerts: allowActions('view', 'create'), // Personal safety alerts & emergency hazard report
    }),
  },
  {
    name: 'Auditor / Viewer',
    slug: 'auditor-viewer',
    badgeText: 'AUDITOR (READ-ONLY)',
    description: 'Strict read-only compliance review across approved dashboards, 3D Twin, telemetry history, incidents, and authorized exports.',
    isSystem: true,
    isSuperAdmin: false,
    isActive: true,
    defaultZoneScope: 'ALL',
    permissions: buildMatrix({
      dashboard: allowActions('view'),
      digitalTwin: allowActions('view'),
      mineZones: allowActions('view'),
      sensors: allowActions('view'),
      workers: allowActions('view'),
      equipment: allowActions('view'),
      alerts: allowActions('view'),
      analytics: allowActions('view', 'export'),
      reports: allowActions('view', 'export'),
    }),
  },
];

function normalizePermissionMatrix(rawPerms = {}, forceAllTrue = false) {
  const normalized = {};
  for (const mod of MODULE_KEYS) {
    normalized[mod] = {};
    const src = rawPerms?.[mod] || {};
    for (const act of ACTIONS) {
      if (mod === 'auditLogs' && IMMUTABLE_AUDIT_ACTIONS.has(act)) {
        normalized[mod][act] = false;
      } else {
        normalized[mod][act] = forceAllTrue ? true : Boolean(src[act]);
      }
    }
  }
  return normalized;
}

function mergePermissions(rolePerms = {}, customPerms = null, isSuperAdmin = false) {
  if (isSuperAdmin) {
    return normalizePermissionMatrix({}, true);
  }
  const merged = normalizePermissionMatrix(rolePerms, false);
  if (!customPerms || typeof customPerms !== 'object') {
    return merged;
  }
  for (const mod of MODULE_KEYS) {
    if (customPerms[mod] && typeof customPerms[mod] === 'object') {
      for (const act of ACTIONS) {
        if (mod === 'auditLogs' && IMMUTABLE_AUDIT_ACTIONS.has(act)) {
          merged[mod][act] = false;
        } else if (typeof customPerms[mod][act] === 'boolean') {
          merged[mod][act] = customPerms[mod][act];
        }
      }
    }
  }
  return merged;
}

function hasPermission(effectivePerms, moduleKey, action, isSuperAdmin = false) {
  if (!moduleKey || !action) return false;
  if (moduleKey === 'auditLogs' && IMMUTABLE_AUDIT_ACTIONS.has(action)) return false;
  if (isSuperAdmin) return true;
  if (!effectivePerms) return false;
  return Boolean(effectivePerms?.[moduleKey]?.[action]);
}

function can(userOrCtx, moduleKey, action) {
  if (!userOrCtx || !moduleKey || !action) return false;
  const isSuper = Boolean(userOrCtx.isSuperAdmin || userOrCtx.roleDoc?.isSuperAdmin || userOrCtx.role === 'Super Admin');
  const perms = userOrCtx.effectivePermissions || userOrCtx.permissions || userOrCtx;
  return hasPermission(perms, moduleKey, action, isSuper);
}

function getDefaultRoleDefinition(roleName) {
  return DEFAULT_ROLE_DEFINITIONS.find((r) => r.name === roleName) || null;
}

module.exports = {
  ACTIONS,
  MODULES,
  MODULE_KEYS,
  IMMUTABLE_AUDIT_ACTIONS,
  DEFAULT_ROLE_DEFINITIONS,
  normalizePermissionMatrix,
  mergePermissions,
  hasPermission,
  can,
  getDefaultRoleDefinition,
};
