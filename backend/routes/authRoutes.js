const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { authenticateJWT, authorizeRoles, getJwtSecret } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: String(email).toLowerCase().trim() });
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }

    user.lastLogin = new Date();
    await user.save();

    const token = jwt.sign(
      { sub: user._id.toString(), role: user.role, email: user.email },
      getJwtSecret(),
      { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
    );

    res.json({
      token,
      user: user.toSafeJSON(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticateJWT, async (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
});

// POST /api/auth/logout
router.post('/logout', authenticateJWT, async (req, res) => {
  res.json({ message: 'Logged out successfully.' });
});

// GET /api/auth/users - platform account directory strictly for Super Admin
router.get(
  '/users',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const users = await User.find().select('-passwordHash').sort({ role: 1, name: 1 });
      res.json({ users: users.map((u) => u.toSafeJSON()) });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/auth/users - create new operator account (Super Admin only)
router.post(
  '/users',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const { name, email, password, role, department, badgeId } = req.body || {};
      if (!name || !email || !password || !role) {
        return res.status(400).json({ error: 'name, email, password, and role are required.' });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ error: 'Password must be at least 6 characters.' });
      }
      const allowedRoles = ['Super Admin', 'Mine Administrator', 'Safety Officer', 'Mine Supervisor'];
      if (!allowedRoles.includes(role)) {
        return res.status(400).json({ error: 'Invalid role selected.' });
      }

      const passwordHash = await bcrypt.hash(String(password), 10);
      const created = await User.create({
        name: String(name).trim(),
        email: String(email).toLowerCase().trim(),
        passwordHash,
        role,
        department: String(department || 'Mine Operations').trim(),
        badgeId: badgeId ? String(badgeId).trim().toUpperCase() : undefined,
        isActive: true,
      });

      res.status(201).json({ user: created.toSafeJSON() });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      next(err);
    }
  }
);

// PATCH /api/auth/users/:id/status - toggle operator account active state (Super Admin only)
router.patch(
  '/users/:id/status',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const target = await User.findById(req.params.id);
      if (!target) return res.status(404).json({ error: 'User account not found.' });
      if (target._id.toString() === req.user._id.toString()) {
        return res.status(403).json({ error: 'Cannot deactivate your current active session.' });
      }
      if (target.role === 'Super Admin') {
        const otherActiveSuperAdmins = await User.countDocuments({
          role: 'Super Admin',
          isActive: true,
          _id: { $ne: target._id },
        });
        if (otherActiveSuperAdmins === 0) {
          return res.status(403).json({ error: 'Cannot deactivate the sole Super Admin account.' });
        }
      }
      target.isActive = typeof req.body?.isActive === 'boolean' ? req.body.isActive : !target.isActive;
      await target.save();
      res.json({ user: target.toSafeJSON() });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/auth/users/:id - remove operator account (Super Admin only)
router.delete(
  '/users/:id',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const target = await User.findById(req.params.id);
      if (!target) return res.status(404).json({ error: 'User account not found.' });
      if (target._id.toString() === req.user._id.toString()) {
        return res.status(403).json({ error: 'Cannot delete the currently signed-in account.' });
      }
      if (target.role === 'Super Admin') {
        const remainingSuperAdmins = await User.countDocuments({
          role: 'Super Admin',
          _id: { $ne: target._id },
        });
        if (remainingSuperAdmins === 0) {
          return res.status(403).json({ error: 'Cannot remove the last Super Admin account.' });
        }
      }
      await User.deleteOne({ _id: target._id });
      res.json({ message: `Removed user ${target.email}.`, id: target._id });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
