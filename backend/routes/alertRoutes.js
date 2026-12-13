const express = require('express');
const Alert = require('../models/Alert');
const {
  authenticateJWT,
  authorizeAnyPermission,
  authorizePermission,
  applyZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');
const { makeId } = require('../services/hazardEngine');
const { logAudit } = require('../services/auditService');

const router = express.Router();

const VALID_ALERT_CATEGORIES = [
  'METHANE_WARNING',
  'CO_WARNING',
  'HIGH_TEMPERATURE',
  'HIGH_DUST',
  'SENSOR_MALFUNCTION',
  'COMMUNICATION_FAILURE',
];

// GET /api/alerts - zone-filtered when user role has ASSIGNED zone scope
router.get(
  '/',
  authenticateJWT,
  authorizeAnyPermission([['alerts', 'view'], ['dashboard', 'view']]),
  async (req, res, next) => {
    try {
      const { severity, status, zoneId, category, search, page = 1, limit = 50 } = req.query;
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = scoped.filter;
      if (severity && severity !== 'ALL') filter.severity = severity;
      if (status && status !== 'ALL') filter.status = status;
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

// GET /api/alerts/history
router.get(
  '/history',
  authenticateJWT,
  authorizeAnyPermission([['alerts', 'view'], ['analytics', 'view']]),
  async (req, res, next) => {
    try {
      const scoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
      }
      const alerts = await Alert.find(scoped.filter).sort({ createdAt: -1 }).limit(200);
      res.json({ alerts, count: alerts.length });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/alerts/report - manual hazard / incident creation (alerts:create + zone access)
router.post('/report', authenticateJWT, authorizePermission('alerts', 'create'), async (req, res, next) => {
  try {
    const { title, message, zoneId, severity = 'WARNING', category = 'SENSOR_MALFUNCTION', sensorId = 'MANUAL-REPORT' } = req.body || {};
    if (!title || !zoneId) {
      return res.status(400).json({ error: 'title and zoneId are required.' });
    }
    const targetZone = String(zoneId).toUpperCase().trim();
    if (!canAccessZone(req, targetZone)) {
      return res.status(403).json({ error: `Zone access denied: cannot report hazard for ${targetZone}.` });
    }
    const CATEGORY_ALIASES = {
      SAFETY: 'SENSOR_MALFUNCTION',
      GAS: 'METHANE_WARNING',
      GAS_LEAK: 'METHANE_WARNING',
      VENTILATION: 'COMMUNICATION_FAILURE',
      EQUIPMENT: 'SENSOR_MALFUNCTION',
    };
    const resolvedCategory = CATEGORY_ALIASES[category] || category;
    if (!VALID_ALERT_CATEGORIES.includes(resolvedCategory)) {
      return res.status(400).json({ error: `Invalid alert category: ${category}.` });
    }
    if (!['NORMAL', 'WARNING', 'CRITICAL'].includes(severity)) {
      return res.status(400).json({ error: `Invalid alert severity: ${severity}. Expected NORMAL, WARNING, or CRITICAL.` });
    }

    const mappedCategory = resolvedCategory;
    const mappedSeverity = severity;

    const created = await Alert.create({
      alertId: makeId('ALT'),
      category: mappedCategory,
      severity: mappedSeverity,
      sensorId: String(sensorId || 'MANUAL-REPORT').trim(),
      zoneId: targetZone,
      title: String(title).trim(),
      message: String(message || `Reported by ${req.user.name} (${req.user.role}) in ${targetZone}`).trim(),
      recommendedResponse: 'Review field conditions, inspect zone ventilation, and confirm personnel safety.',
      status: 'ACTIVE',
      autoActionTaken: `Manual Incident Reported (${req.user.role})`,
      sourceType: 'HARDWARE',
    });

    await logAudit(req, {
      action: 'INCIDENT_CREATE',
      module: 'alerts',
      recordId: created.alertId,
      status: 'SUCCESS',
      details: `Reported ${mappedSeverity} hazard "${created.title}" in ${targetZone}`,
    });

    emitEvent('alert:new', created);
    res.status(201).json({ alert: created });
  } catch (err) {
    next(err);
  }
});

// POST /api/alerts/:id/acknowledge - requires alerts:edit
router.post('/:id/acknowledge', authenticateJWT, authorizePermission('alerts', 'edit'), async (req, res, next) => {
  try {
    const alert = await Alert.findOne({
      $or: [{ alertId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
    });
    if (!alert) return res.status(404).json({ error: 'Alert not found.' });
    if (!canAccessZone(req, alert.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${alert.zoneId}.` });
    }

    alert.status = 'ACKNOWLEDGED';
    alert.acknowledgedBy = `${req.user.name} (${req.user.role})`;
    alert.acknowledgedAt = new Date();
    await alert.save();

    await logAudit(req, {
      action: 'INCIDENT_ACKNOWLEDGE',
      module: 'alerts',
      recordId: alert.alertId,
      status: 'SUCCESS',
      details: `Acknowledged ${alert.alertId} (${alert.zoneId})`,
    });

    emitEvent('alert:update', alert);
    res.json({ alert });
  } catch (err) {
    next(err);
  }
});

// POST /api/alerts/:id/resolve - requires alerts:approve
router.post('/:id/resolve', authenticateJWT, authorizePermission('alerts', 'approve'), async (req, res, next) => {
  try {
    const alert = await Alert.findOne({
      $or: [{ alertId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
    });
    if (!alert) return res.status(404).json({ error: 'Alert not found.' });
    if (!canAccessZone(req, alert.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${alert.zoneId}.` });
    }

    alert.status = 'RESOLVED';
    if (!alert.acknowledgedBy) {
      alert.acknowledgedBy = `${req.user.name} (${req.user.role})`;
      alert.acknowledgedAt = new Date();
    }
    alert.resolvedBy = `${req.user.name} (${req.user.role})`;
    alert.resolvedAt = new Date();
    await alert.save();

    await logAudit(req, {
      action: 'INCIDENT_APPROVE_RESOLVE',
      module: 'alerts',
      recordId: alert.alertId,
      status: 'SUCCESS',
      details: `Resolved alert ${alert.alertId} (${alert.zoneId})`,
    });

    emitEvent('alert:update', alert);
    res.json({ alert });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/alerts/:id - strictly enforced alerts:delete permission
router.delete('/:id', authenticateJWT, authorizePermission('alerts', 'delete'), async (req, res, next) => {
  try {
    const alert = await Alert.findOne({
      $or: [{ alertId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
    });
    if (!alert) return res.status(404).json({ error: 'Alert not found.' });
    if (!canAccessZone(req, alert.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${alert.zoneId}.` });
    }

    await Alert.deleteOne({ _id: alert._id });

    await logAudit(req, {
      action: 'INCIDENT_DELETE',
      module: 'alerts',
      recordId: alert.alertId,
      status: 'SUCCESS',
      details: `Deleted incident record ${alert.alertId} (${alert.zoneId})`,
    });

    emitEvent('alert:deleted', { alertId: alert.alertId });
    res.json({ message: `Deleted alert ${alert.alertId}.`, alertId: alert.alertId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
