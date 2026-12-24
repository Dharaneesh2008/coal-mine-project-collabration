const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Role = require('../models/Role');
const Device = require('../models/Device');
const { mergePermissions, can, getDefaultRoleDefinition } = require('../utils/rbacConfig');
const { logAudit } = require('../services/auditService');

const DEV_JWT_FALLBACK = 'mine_twin_dev_jwt_secret_change_in_production_2026';
const DEV_ESP32_FALLBACK = 'esp32-dev-ingest-key-2026';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (
    process.env.NODE_ENV === 'production' &&
    (!secret || secret.length < 16 || secret.includes('replace_with') || secret === DEV_JWT_FALLBACK)
  ) {
    throw new Error('JWT_SECRET must be set to a strong production secret when NODE_ENV=production.');
  }
  return secret || DEV_JWT_FALLBACK;
}

async function resolveUserAuthContext(user) {
  let roleDoc = await Role.findOne({ name: user.role });
  if (!roleDoc && user.roleId) {
    roleDoc = await Role.findById(user.roleId);
  }
  const fallbackDef = getDefaultRoleDefinition(user.role);
  const isSuperAdmin = Boolean(roleDoc?.isSuperAdmin || user.role === 'Super Admin');
  const roleActive = roleDoc ? roleDoc.isActive !== false : true;
  const effectivePermissions = mergePermissions(
    roleDoc?.permissions || fallbackDef?.permissions || {},
    user.customPermissions || null,
    isSuperAdmin
  );
  const rawZones = Array.isArray(user.assignedZones) && user.assignedZones.length > 0 ? user.assignedZones : ['ALL'];
  const zoneScoped = !isSuperAdmin && (roleDoc?.defaultZoneScope === 'ASSIGNED' || (!rawZones.includes('ALL') && rawZones.length > 0));
  const allowedZones = isSuperAdmin || rawZones.includes('ALL') ? ['ALL'] : rawZones;

  return {
    roleDoc,
    roleActive,
    isSuperAdmin,
    effectivePermissions,
    zoneScoped,
    allowedZones,
  };
}

async function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive || user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
      return res.status(401).json({ error: 'User account inactive, suspended, or not found.' });
    }

    const ctx = await resolveUserAuthContext(user);
    if (!ctx.roleActive) {
      return res.status(403).json({ error: `Role "${user.role}" is currently deactivated.` });
    }

    req.user = user;
    req.roleDoc = ctx.roleDoc;
    req.isSuperAdmin = ctx.isSuperAdmin;
    req.effectivePermissions = ctx.effectivePermissions;
    req.zoneScoped = ctx.zoneScoped;
    req.allowedZones = ctx.allowedZones;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function authorizePermission(moduleKey, action) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (can(req, moduleKey, action)) {
      return next();
    }

    await logAudit(req, {
      action: 'ACCESS_DENIED',
      module: moduleKey,
      recordId: req.params?.id || req.params?.zoneId || null,
      status: 'FAILURE',
      details: `Blocked ${req.method} ${req.originalUrl} — missing ${moduleKey}:${action}`,
    });

    return res.status(403).json({
      error: `Permission denied: your role (${req.user.role}) lacks "${moduleKey}:${action}" permission.`,
      requiredPermission: `${moduleKey}:${action}`,
    });
  };
}

function authorizeAnyPermission(checks) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    for (const [mod, act] of checks) {
      if (can(req, mod, act)) return next();
    }

    const summary = checks.map(([m, a]) => `${m}:${a}`).join(' OR ');
    await logAudit(req, {
      action: 'ACCESS_DENIED',
      module: checks[0]?.[0] || 'auth',
      recordId: req.params?.id || null,
      status: 'FAILURE',
      details: `Blocked ${req.method} ${req.originalUrl} — requires ${summary}`,
    });

    return res.status(403).json({
      error: `Permission denied: requires ${summary}.`,
    });
  };
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.isSuperAdmin || allowedRoles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
    });
  };
}

function canAccessZone(req, zoneId) {
  if (!req || req.isSuperAdmin || !req.zoneScoped) return true;
  if (!req.allowedZones || req.allowedZones.includes('ALL')) return true;
  if (!zoneId || zoneId === 'ALL') return false;
  return req.allowedZones.includes(zoneId);
}

function applyZoneFilter(req, filter = {}, requestedZone = null, fieldName = 'zoneId') {
  if (req.isSuperAdmin || !req.zoneScoped || req.allowedZones.includes('ALL')) {
    if (requestedZone && requestedZone !== 'ALL') filter[fieldName] = requestedZone;
    return { allowed: true, filter };
  }

  if (requestedZone && requestedZone !== 'ALL') {
    if (!req.allowedZones.includes(requestedZone)) {
      return { allowed: false, filter };
    }
    filter[fieldName] = requestedZone;
    return { allowed: true, filter };
  }

  filter[fieldName] = { $in: req.allowedZones };
  return { allowed: true, filter };
}

function applyWorkerZoneFilter(req, filter = {}, requestedZone = null) {
  const nextFilter = { ...filter };
  const targetZone = requestedZone && requestedZone !== 'ALL' ? String(requestedZone).toUpperCase().trim() : null;

  if (req.isSuperAdmin || !req.zoneScoped || req.allowedZones.includes('ALL')) {
    if (targetZone) {
      nextFilter.$and = [
        ...(nextFilter.$and || []),
        { $or: [{ currentZoneId: targetZone }, { currentZoneId: null, assignedZoneId: targetZone }] },
      ];
    }
    return { allowed: true, filter: nextFilter };
  }

  if (targetZone) {
    if (!req.allowedZones.includes(targetZone)) {
      return { allowed: false, filter: nextFilter };
    }
    nextFilter.$and = [
      ...(nextFilter.$and || []),
      { $or: [{ currentZoneId: targetZone }, { currentZoneId: null, assignedZoneId: targetZone }] },
    ];
    return { allowed: true, filter: nextFilter };
  }

  nextFilter.$and = [
    ...(nextFilter.$and || []),
    {
      $or: [
        { currentZoneId: { $in: req.allowedZones } },
        { currentZoneId: null, assignedZoneId: { $in: req.allowedZones } },
      ],
    },
  ];
  return { allowed: true, filter: nextFilter };
}

async function authenticateDeviceOrAdmin(req, res, next) {
  const deviceKey = req.headers['x-device-key'] || req.body?.apiKey || req.query?.apiKey;
  const deviceId = req.body?.deviceId || req.headers['x-device-id'] || req.query?.deviceId;

  if (deviceKey && deviceId) {
    const normalizedDeviceId = String(deviceId).trim().toUpperCase();
    const device = await Device.findOne({ deviceId: normalizedDeviceId });
    if (!device) {
      return res.status(401).json({ error: `Unknown ESP32 device: ${normalizedDeviceId}` });
    }
    const hashValid = await bcrypt.compare(String(deviceKey), device.apiKeyHash);
    const isSeededWokwi = normalizedDeviceId === 'ESP32-WOKWI-01';
    const envIngestKey = process.env.ESP32_INGEST_KEY;
    const validProdWokwiKey = Boolean(isSeededWokwi && envIngestKey && !envIngestKey.includes('replace_with') && deviceKey === envIngestKey);
    const validDevWokwiKey = Boolean(isSeededWokwi && process.env.NODE_ENV !== 'production' && deviceKey === (envIngestKey || DEV_ESP32_FALLBACK));
    if (!hashValid && !validProdWokwiKey && !validDevWokwiKey) {
      return res.status(401).json({ error: 'Invalid device API key.' });
    }
    req.device = device;
    return next();
  }

  return authenticateJWT(req, res, next);
}

module.exports = {
  getJwtSecret,
  resolveUserAuthContext,
  authenticateJWT,
  authorizePermission,
  authorizeAnyPermission,
  authorizeRoles,
  canAccessZone,
  applyZoneFilter,
  applyWorkerZoneFilter,
  authenticateDeviceOrAdmin,
};
