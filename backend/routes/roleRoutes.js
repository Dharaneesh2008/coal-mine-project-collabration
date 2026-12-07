const express = require('express');
const Role = require('../models/Role');
const User = require('../models/User');
const { authenticateJWT, authorizePermission } = require('../middleware/auth');
const {
  ACTIONS,
  MODULES,
  DEFAULT_ROLE_DEFINITIONS,
  normalizePermissionMatrix,
  getDefaultRoleDefinition,
} = require('../utils/rbacConfig');
const { logAudit } = require('../services/auditService');
const { emitEvent } = require('../sockets/socketManager');

const router = express.Router();

function makeSlug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// GET /api/roles - list all roles, assigned users summary, and module/action metadata
router.get('/', authenticateJWT, authorizePermission('roles', 'view'), async (req, res, next) => {
  try {
    const [roles, users] = await Promise.all([
      Role.find().sort({ isSuperAdmin: -1, isSystem: -1, name: 1 }),
      User.find().select('name email role status isActive badgeId assignedZones').sort({ name: 1 }),
    ]);

    const enriched = roles.map((r) => {
      const assigned = users.filter((u) => u.role === r.name).map((u) => ({
        id: u._id,
        name: u.name,
        email: u.email,
        badgeId: u.badgeId,
        status: u.status || (u.isActive ? 'ACTIVE' : 'INACTIVE'),
        assignedZones: u.assignedZones,
      }));
      return {
        ...r.toObject(),
        userCount: assigned.length,
        assignedUsers: assigned,
      };
    });

    res.json({
      roles: enriched,
      modules: MODULES,
      actions: ACTIONS,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/roles - create a new custom role
router.post('/', authenticateJWT, authorizePermission('roles', 'create'), async (req, res, next) => {
  try {
    const { name, description, badgeText, defaultZoneScope, permissions, isActive } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Role name is required.' });
    }
    const trimmedName = String(name).trim();
    if (trimmedName.toLowerCase() === 'super admin') {
      return res.status(403).json({ error: 'Cannot create a duplicate Super Admin role.' });
    }

    const role = await Role.create({
      name: trimmedName,
      slug: makeSlug(trimmedName) || `custom-${Date.now().toString(36)}`,
      badgeText: String(badgeText || trimmedName).toUpperCase().slice(0, 24),
      description: String(description || 'Custom RBAC role configured by Super Admin').trim(),
      isSystem: false,
      isSuperAdmin: false,
      isActive: typeof isActive === 'boolean' ? isActive : true,
      defaultZoneScope: defaultZoneScope === 'ASSIGNED' ? 'ASSIGNED' : 'ALL',
      permissions: normalizePermissionMatrix(permissions || {}, false),
    });

    await logAudit(req, {
      action: 'ROLE_CREATE',
      module: 'roles',
      recordId: role.name,
      status: 'SUCCESS',
      details: `Created custom role "${role.name}" (zoneScope: ${role.defaultZoneScope})`,
    });

    emitEvent('rbac:updated', { type: 'ROLE_CREATED', roleName: role.name });
    res.status(201).json({ role });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A role with this name already exists.' });
    }
    next(err);
  }
});

// PUT /api/roles/:id - edit role details, status, zone scope, or permission matrix
router.put('/:id', authenticateJWT, authorizePermission('roles', 'edit'), async (req, res, next) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ error: 'Role not found.' });

    if (role.isSuperAdmin || role.name === 'Super Admin') {
      return res.status(403).json({ error: 'The Super Admin role is permanently protected and cannot be modified or deactivated.' });
    }

    const { name, description, badgeText, defaultZoneScope, permissions, isActive } = req.body || {};
    const prevName = role.name;

    if (name && !role.isSystem && String(name).trim()) {
      role.name = String(name).trim();
      role.slug = makeSlug(role.name);
    }
    if (description !== undefined) role.description = String(description).trim();
    if (badgeText !== undefined) role.badgeText = String(badgeText).toUpperCase().slice(0, 24);
    if (defaultZoneScope === 'ALL' || defaultZoneScope === 'ASSIGNED') {
      role.defaultZoneScope = defaultZoneScope;
    }
    if (typeof isActive === 'boolean') role.isActive = isActive;
    if (permissions && typeof permissions === 'object') {
      role.permissions = normalizePermissionMatrix(permissions, false);
    }

    await role.save();

    if (prevName !== role.name) {
      await User.updateMany({ roleId: role._id }, { $set: { role: role.name } });
    }

    await logAudit(req, {
      action: 'PERMISSION_UPDATE',
      module: 'roles',
      recordId: role.name,
      status: 'SUCCESS',
      details: `Updated role "${role.name}" permissions / state (active=${role.isActive}, scope=${role.defaultZoneScope})`,
    });

    emitEvent('rbac:updated', { type: 'ROLE_UPDATED', roleName: role.name });
    res.json({ role });
  } catch (err) {
    next(err);
  }
});

// POST /api/roles/:id/duplicate - clone an existing role into a customizable role
router.post('/:id/duplicate', authenticateJWT, authorizePermission('roles', 'create'), async (req, res, next) => {
  try {
    const source = await Role.findById(req.params.id);
    if (!source) return res.status(404).json({ error: 'Source role not found.' });

    const newName = String(req.body?.name || `${source.name} Copy`).trim();
    const copy = await Role.create({
      name: newName,
      slug: `${makeSlug(newName)}-${Date.now().toString(36).slice(-4)}`,
      badgeText: String(req.body?.badgeText || newName).toUpperCase().slice(0, 24),
      description: `Cloned from ${source.name}: ${source.description}`,
      isSystem: false,
      isSuperAdmin: false,
      isActive: true,
      defaultZoneScope: source.defaultZoneScope,
      permissions: normalizePermissionMatrix(source.permissions || {}, Boolean(source.isSuperAdmin)),
    });

    await logAudit(req, {
      action: 'ROLE_DUPLICATE',
      module: 'roles',
      recordId: copy.name,
      status: 'SUCCESS',
      details: `Duplicated "${source.name}" into "${copy.name}"`,
    });

    res.status(201).json({ role: copy });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Target role name already exists. Provide a unique name.' });
    }
    next(err);
  }
});

// POST /api/roles/:id/reset-default - reset system role permissions to factory defaults
router.post('/:id/reset-default', authenticateJWT, authorizePermission('roles', 'manage'), async (req, res, next) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ error: 'Role not found.' });

    const def = getDefaultRoleDefinition(role.name);
    if (!def) {
      return res.status(400).json({ error: 'Only built-in system roles have factory defaults to reset.' });
    }

    role.permissions = def.permissions;
    role.defaultZoneScope = def.defaultZoneScope;
    role.isActive = true;
    await role.save();

    await logAudit(req, {
      action: 'ROLE_RESET_DEFAULT',
      module: 'roles',
      recordId: role.name,
      status: 'SUCCESS',
      details: `Reset role "${role.name}" permissions to factory default.`,
    });

    emitEvent('rbac:updated', { type: 'ROLE_RESET', roleName: role.name });
    res.json({ role, message: `Reset "${role.name}" permissions to default.` });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/roles/:id - delete a non-system custom role
router.delete('/:id', authenticateJWT, authorizePermission('roles', 'delete'), async (req, res, next) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ error: 'Role not found.' });
    if (role.isSystem || role.isSuperAdmin) {
      return res.status(403).json({ error: 'Built-in system roles and Super Admin cannot be deleted.' });
    }

    const assignedUsers = await User.countDocuments({ role: role.name });
    if (assignedUsers > 0) {
      return res.status(409).json({ error: `Cannot delete role "${role.name}": ${assignedUsers} user(s) still assigned.` });
    }

    await Role.deleteOne({ _id: role._id });

    await logAudit(req, {
      action: 'ROLE_DELETE',
      module: 'roles',
      recordId: role.name,
      status: 'SUCCESS',
      details: `Deleted custom role "${role.name}"`,
    });

    res.json({ message: `Deleted role "${role.name}".`, id: role._id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
