const express = require('express');
const Alert = require('../models/Alert');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');

const router = express.Router();

// GET /api/alerts - Super Admin (summary), Safety Officer (full queue), Mine Supervisor (unresolved shift alerts only)
router.get(
  '/',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Safety Officer', 'Mine Supervisor'),
  async (req, res, next) => {
    try {
      const { severity, status, zoneId, category, search, page = 1, limit = 50 } = req.query;
      const filter = {};
      if (severity && severity !== 'ALL') filter.severity = severity;
      if (req.user.role === 'Mine Supervisor') {
        filter.status = { $in: ['ACTIVE', 'ACKNOWLEDGED'] };
      } else if (status && status !== 'ALL') {
        filter.status = status;
      }
      if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
      if (category && category !== 'ALL') filter.category = category;
      if (search) {
        const regex = new RegExp(String(search).trim(), 'i');
        filter.$or = [{ alertId: regex }, { title: regex }, { message: regex }, { sensorId: regex }];
      }

      const pageNum = Math.max(1, Number(page));
      const limitNum = Math.min(200, Math.max(1, Number(limit)));

      const [alerts, total] = await Promise.all([
        Alert.find(filter).sort({ createdAt: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
        Alert.countDocuments(filter),
      ]);

      res.json({
        alerts,
        pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/alerts/history - Safety Officer & Super Admin only
router.get(
  '/history',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Safety Officer'),
  async (req, res, next) => {
    try {
      const alerts = await Alert.find().sort({ createdAt: -1 }).limit(200);
      res.json({ alerts, count: alerts.length });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/alerts/:id/acknowledge - Super Admin, Safety Officer & Mine Supervisor
router.post(
  '/:id/acknowledge',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Safety Officer', 'Mine Supervisor'),
  async (req, res, next) => {
    try {
      const alert = await Alert.findOne({
        $or: [{ alertId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
      });
      if (!alert) return res.status(404).json({ error: 'Alert not found.' });

      alert.status = 'ACKNOWLEDGED';
      alert.acknowledgedBy = `${req.user.name} (${req.user.role})`;
      alert.acknowledgedAt = new Date();
      await alert.save();

      emitEvent('alert:update', alert);
      res.json({ alert });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/alerts/:id/resolve - Super Admin & Safety Officer ONLY
router.post(
  '/:id/resolve',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Safety Officer'),
  async (req, res, next) => {
    try {
      const alert = await Alert.findOne({
        $or: [{ alertId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
      });
      if (!alert) return res.status(404).json({ error: 'Alert not found.' });

      alert.status = 'RESOLVED';
      if (!alert.acknowledgedBy) {
        alert.acknowledgedBy = `${req.user.name} (${req.user.role})`;
        alert.acknowledgedAt = new Date();
      }
      alert.resolvedBy = `${req.user.name} (${req.user.role})`;
      alert.resolvedAt = new Date();
      await alert.save();

      emitEvent('alert:update', alert);
      res.json({ alert });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/alerts/:id - purge resolved alert log (Super Admin & Safety Officer ONLY)
router.delete(
  '/:id',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Safety Officer'),
  async (req, res, next) => {
    try {
      const alert = await Alert.findOne({
        $or: [{ alertId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
      });
      if (!alert) return res.status(404).json({ error: 'Alert not found.' });
      if (alert.status !== 'RESOLVED') {
        return res.status(400).json({ error: 'Only RESOLVED incident records can be removed.' });
      }
      await Alert.deleteOne({ _id: alert._id });
      emitEvent('alert:deleted', { alertId: alert.alertId });
      res.json({ message: `Removed resolved alert ${alert.alertId}.`, alertId: alert.alertId });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
