const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');
const {
  authenticateJWT,
  authorizePermission,
  getJwtSecret,
  resolveUserAuthContext,
} = require('../middleware/auth');
const { logAudit } = require('../services/auditService');
const { emitEvent } = require('../sockets/socketManager');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      await logAudit(
        { headers: req.headers, ip: req.ip, user: { name: normalizedEmail, role: 'Unknown' } },
        { action: 'LOGIN_FAILED', module: 'auth', status: 'FAILURE', details: `Unknown email login attempt: ${normalizedEmail}` }
      );
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    if (!user.isActive || user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
      await logAudit(
        { headers: req.headers, ip: req.ip, user },
        { action: 'LOGIN_FAILED', module: 'auth', recordId: user._id.toString(), status: 'FAILURE', details: `Blocked login for ${user.status || 'INACTIVE'} account.` }
      );
      return res.status(403).json({ error: `Account is currently ${user.status || 'inactive'}. Contact Super Admin.` });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      await logAudit(
        { headers: req.headers, ip: req.ip, user },
        { action: 'LOGIN_FAILED', module: 'auth', recordId: user._id.toString(), status: 'FAILURE', details: 'Incorrect password.' }
      );
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const authCtx = await resolveUserAuthContext(user);
    if (!authCtx.roleActive) {
      return res.status(403).json({ error: `Role "${user.role}" is deactivated. Contact Super Admin.` });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = jwt.sign(
      { sub: user._id.toString(), role: user.role, email: user.email },
      getJwtSecret(),
      { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
    );

    await logAudit(
      { headers: req.headers, ip: req.ip, user },
      { action: 'LOGIN', module: 'auth', recordId: user._id.toString(), status: 'SUCCESS', details: `Signed in as ${user.role}` }
    );

    res.json({
      token,
      user: {
        ...user.toSafeJSON(),
        effectivePermissions: authCtx.effectivePermissions,
        isSuperAdmin: authCtx.isSuperAdmin,
        zoneScoped: authCtx.zoneScoped,
        allowedZones: authCtx.allowedZones,
        roleBadge: authCtx.roleDoc?.badgeText || user.role.toUpperCase(),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me - always recomputes latest DB role & custom permissions
router.get('/me', authenticateJWT, async (req, res) => {
  res.json({
    user: {
      ...req.user.toSafeJSON(),
      effectivePermissions: req.effectivePermissions,
      isSuperAdmin: req.isSuperAdmin,
      zoneScoped: req.zoneScoped,
      allowedZones: req.allowedZones,
      roleBadge: req.roleDoc?.badgeText || req.user.role.toUpperCase(),
    },
  });
});

// POST /api/auth/logout
router.post('/logout', authenticateJWT, async (req, res) => {
  await logAudit(req, {
    action: 'LOGOUT',
    module: 'auth',
    recordId: req.user._id.toString(),
    status: 'SUCCESS',
    details: 'Operator signed out cleanly.',
  });
  res.json({ message: 'Logged out successfully.' });
});

// GET /api/auth/users - search & filter users (requires users:view)
router.get('/users', authenticateJWT, authorizePermission('users', 'view'), async (req, res, next) => {
  try {
    const { role, status, search } = req.query;
    const filter = {};
    if (role && role !== 'ALL') filter.role = role;
    if (status && status !== 'ALL') {
      if (status === 'ACTIVE') {
        filter.$or = [{ status: 'ACTIVE' }, { status: { $exists: false }, isActive: true }];
      } else {
        filter.status = status;
      }
    }
    if (search) {
      const regex = new RegExp(String(search).trim(), 'i');
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ name: regex }, { email: regex }, { badgeId: regex }, { department: regex }] },
      ];
    }

    const [users, recentLogs] = await Promise.all([
      User.find(filter).select('-passwordHash').sort({ role: 1, name: 1 }),
      AuditLog.find({ action: { $in: ['LOGIN', 'USER_UPDATE', 'PERMISSION_UPDATE', 'ROLE_UPDATE'] } })
        .sort({ createdAt: -1 })
        .limit(100),
    ]);

    const mapped = [];
    for (const u of users) {
      const ctx = await resolveUserAuthContext(u);
      const userLogs = recentLogs.filter((l) => l.userId === u._id.toString()).slice(0, 5);
      mapped.push({
        ...u.toSafeJSON(),
        effectivePermissions: ctx.effectivePermissions,
        isSuperAdmin: ctx.isSuperAdmin,
        recentActivity: userLogs,
      });
    }

    res.json({ users: mapped, count: mapped.length });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/users - create operator with role default permissions & optional overrides
router.post('/users', authenticateJWT, authorizePermission('users', 'create'), async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role,
      department,
      badgeId,
      phone,
      assignedZones,
      linkedWorkerId,
      customPermissions,
      status = 'ACTIVE',
    } = req.body || {};

    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'name, email, password, and role are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const roleDoc = await Role.findOne({ name: role });
    if (!roleDoc) {
      return res.status(400).json({ error: `Role "${role}" does not exist.` });
    }
    if ((roleDoc.isSuperAdmin || role === 'Super Admin') && !req.isSuperAdmin) {
      return res.status(403).json({ error: 'Only an existing Super Admin can create a Super Admin account.' });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const normalizedStatus = ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status) ? status : 'ACTIVE';
    const zonesList = Array.isArray(assignedZones) && assignedZones.length > 0 ? assignedZones : roleDoc.defaultZoneScope === 'ASSIGNED' ? ['ZONE-A'] : ['ALL'];

    const created = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash,
      role: roleDoc.name,
      roleId: roleDoc._id,
      department: String(department || 'Mine Operations').trim(),
      badgeId: badgeId ? String(badgeId).trim().toUpperCase() : undefined,
      phone: String(phone || '').trim(),
      assignedZones: zonesList,
      linkedWorkerId: linkedWorkerId ? String(linkedWorkerId).trim().toUpperCase() : null,
      customPermissions: customPermissions && typeof customPermissions === 'object' ? customPermissions : null,
      status: normalizedStatus,
      isActive: normalizedStatus === 'ACTIVE',
    });

    await logAudit(req, {
      action: 'USER_CREATE',
      module: 'users',
      recordId: created.email,
      status: 'SUCCESS',
      details: `Created user "${created.name}" (${created.email}) as role "${created.role}"`,
    });

    const ctx = await resolveUserAuthContext(created);
    res.status(201).json({
      user: {
        ...created.toSafeJSON(),
        effectivePermissions: ctx.effectivePermissions,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    next(err);
  }
});

// PUT /api/auth/users/:id - edit user details, role, assigned zones, custom permissions, status
router.put('/users/:id', authenticateJWT, authorizePermission('users', 'edit'), async (req, res, next) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User account not found.' });

    const isTargetSuper = target.role === 'Super Admin';
    if (isTargetSuper && !req.isSuperAdmin) {
      return res.status(403).json({ error: 'Only Super Admin can modify a Super Admin account.' });
    }

    const {
      name,
      email,
      role,
      department,
      badgeId,
      phone,
      assignedZones,
      linkedWorkerId,
      customPermissions,
      status,
      password,
    } = req.body || {};

    if (role && role !== target.role) {
      if (isTargetSuper) {
        const otherActiveSupers = await User.countDocuments({
          role: 'Super Admin',
          isActive: true,
          _id: { $ne: target._id },
        });
        if (otherActiveSupers === 0) {
          return res.status(403).json({ error: 'Cannot downgrade the final active Super Admin account.' });
        }
      }
      const nextRoleDoc = await Role.findOne({ name: role });
      if (!nextRoleDoc) return res.status(400).json({ error: `Role "${role}" does not exist.` });
      if (nextRoleDoc.isSuperAdmin && !req.isSuperAdmin) {
        return res.status(403).json({ error: 'Only Super Admin can promote users to Super Admin.' });
      }
      target.role = nextRoleDoc.name;
      target.roleId = nextRoleDoc._id;
    }

    if (status && ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(status)) {
      if (target._id.toString() === req.user._id.toString() && status !== 'ACTIVE') {
        return res.status(403).json({ error: 'Cannot deactivate or suspend your currently signed-in account.' });
      }
      if (target.role === 'Super Admin' && status !== 'ACTIVE') {
        const otherActiveSupers = await User.countDocuments({
          role: 'Super Admin',
          isActive: true,
          _id: { $ne: target._id },
        });
        if (otherActiveSupers === 0) {
          return res.status(403).json({ error: 'Cannot deactivate the final Super Admin account.' });
        }
      }
      target.status = status;
      target.isActive = status === 'ACTIVE';
    }

    if (name !== undefined) target.name = String(name).trim();
    if (email !== undefined) target.email = String(email).toLowerCase().trim();
    if (department !== undefined) target.department = String(department).trim();
    if (badgeId !== undefined) target.badgeId = String(badgeId).trim().toUpperCase();
    if (phone !== undefined) target.phone = String(phone).trim();
    if (Array.isArray(assignedZones) && assignedZones.length > 0) target.assignedZones = assignedZones;
    if (linkedWorkerId !== undefined) target.linkedWorkerId = linkedWorkerId ? String(linkedWorkerId).trim().toUpperCase() : null;
    if (customPermissions !== undefined) target.customPermissions = customPermissions;
    if (password && String(password).length >= 6) {
      target.passwordHash = await bcrypt.hash(String(password), 10);
    }

    await target.save();

    await logAudit(req, {
      action: 'USER_UPDATE',
      module: 'users',
      recordId: target.email,
      status: 'SUCCESS',
      details: `Updated user ${target.email} (role=${target.role}, status=${target.status}, zones=${target.assignedZones.join(',')})`,
    });

    emitEvent('rbac:updated', { type: 'USER_UPDATED', userId: target._id.toString() });
    const ctx = await resolveUserAuthContext(target);
    res.json({
      user: {
        ...target.toSafeJSON(),
        effectivePermissions: ctx.effectivePermissions,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Email already used by another account.' });
    }
    next(err);
  }
});

// PATCH /api/auth/users/:id/status - activate, deactivate, or suspend user
router.patch('/users/:id/status', authenticateJWT, authorizePermission('users', 'edit'), async (req, res, next) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User account not found.' });
    if (target.role === 'Super Admin' && !req.isSuperAdmin) {
      return res.status(403).json({ error: 'Only Super Admin can change a Super Admin account status.' });
    }
    if (target._id.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: 'Cannot deactivate your current active session.' });
    }
    if (target.role === 'Super Admin') {
      const otherActive = await User.countDocuments({
        role: 'Super Admin',
        isActive: true,
        _id: { $ne: target._id },
      });
      if (otherActive === 0) {
        return res.status(403).json({ error: 'Cannot deactivate the sole Super Admin account.' });
      }
    }

    let nextStatus;
    if (req.body?.status && ['ACTIVE', 'INACTIVE', 'SUSPENDED'].includes(req.body.status)) {
      nextStatus = req.body.status;
    } else if (typeof req.body?.isActive === 'boolean') {
      nextStatus = req.body.isActive ? 'ACTIVE' : 'SUSPENDED';
    } else {
      nextStatus = target.isActive ? 'SUSPENDED' : 'ACTIVE';
    }

    target.status = nextStatus;
    target.isActive = nextStatus === 'ACTIVE';
    await target.save();

    await logAudit(req, {
      action: 'USER_STATUS_CHANGE',
      module: 'users',
      recordId: target.email,
      status: 'SUCCESS',
      details: `Changed ${target.email} status to ${nextStatus}`,
    });

    emitEvent('rbac:updated', { type: 'USER_STATUS', userId: target._id.toString() });
    res.json({ user: target.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/users/:id/reset-password - secure password reset
router.post('/users/:id/reset-password', authenticateJWT, authorizePermission('users', 'edit'), async (req, res, next) => {
  try {
    const { newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters.' });
    }
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User account not found.' });
    if (target.role === 'Super Admin' && !req.isSuperAdmin) {
      return res.status(403).json({ error: 'Only Super Admin can reset a Super Admin password.' });
    }

    target.passwordHash = await bcrypt.hash(String(newPassword), 10);
    await target.save();

    await logAudit(req, {
      action: 'PASSWORD_RESET',
      module: 'users',
      recordId: target.email,
      status: 'SUCCESS',
      details: `Reset password for ${target.email}`,
    });

    res.json({ message: `Password updated for ${target.email}.` });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/auth/users/:id - delete user account (protect self & final Super Admin)
router.delete('/users/:id', authenticateJWT, authorizePermission('users', 'delete'), async (req, res, next) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User account not found.' });
    if (target.role === 'Super Admin' && !req.isSuperAdmin) {
      return res.status(403).json({ error: 'Cannot delete a Super Admin account.' });
    }
    if (target._id.toString() === req.user._id.toString()) {
      return res.status(403).json({ error: 'Cannot delete the currently signed-in account.' });
    }
    if (target.role === 'Super Admin') {
      const remainingSuperAdmins = await User.countDocuments({
        role: 'Super Admin',
        _id: { $ne: target._id },
      });
      if (remainingSuperAdmins === 0) {
        return res.status(403).json({ error: 'Cannot remove the final Super Admin account.' });
      }
    }

    await User.deleteOne({ _id: target._id });

    await logAudit(req, {
      action: 'USER_DELETE',
      module: 'users',
      recordId: target.email,
      status: 'SUCCESS',
      details: `Deleted account ${target.email} (${target.role})`,
    });

    res.json({ message: `Removed user ${target.email}.`, id: target._id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
