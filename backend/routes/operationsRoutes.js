const express = require('express');
const OperationalTask = require('../models/OperationalTask');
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

// GET /api/operations - permission- and zone-scoped operational tasks & inspections
router.get(
  '/',
  authenticateJWT,
  authorizeAnyPermission([['alerts', 'view'], ['dashboard', 'view'], ['mineZones', 'view']]),
  async (req, res, next) => {
    try {
      const { type, zoneId, status } = req.query;
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = scoped.filter;
      if (type && type !== 'ALL') filter.type = type;
      if (status && status !== 'ALL') filter.status = status;

      const tasks = await OperationalTask.find(filter).sort({ createdAt: -1 }).limit(100);
      res.json({ tasks, count: tasks.length });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/operations - create task/inspection/handover/escalation (alerts:create)
router.post('/', authenticateJWT, authorizePermission('alerts', 'create'), async (req, res, next) => {
  try {
    const { type, title, notes, zoneId, priority, targetRole, relatedSensorId, relatedAlertId } = req.body || {};
    if (!type || !title) {
      return res.status(400).json({ error: 'type and title are required.' });
    }
    const targetZone = zoneId || (req.allowedZones?.[0] !== 'ALL' ? req.allowedZones?.[0] : 'ZONE-A');
    if (!canAccessZone(req, targetZone)) {
      return res.status(403).json({ error: `Zone access denied: cannot create record in ${targetZone}.` });
    }

    const task = await OperationalTask.create({
      taskId: makeId('OP'),
      type,
      title: String(title).trim(),
      notes: String(notes || '').trim(),
      zoneId: targetZone,
      priority: priority || 'MEDIUM',
      status: 'OPEN',
      targetRole: targetRole || req.user.role,
      relatedSensorId: relatedSensorId || null,
      relatedAlertId: relatedAlertId || null,
      createdBy: req.user.name,
      createdByRole: req.user.role,
    });

    await logAudit(req, {
      action: 'OPERATION_CREATE',
      module: 'alerts',
      recordId: task.taskId,
      status: 'SUCCESS',
      details: `Created ${task.type} "${task.title}" (${task.zoneId})`,
    });

    emitEvent('operations:update', { action: 'created', task });
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/operations/:id - update inspection / task status (alerts:edit)
router.patch('/:id', authenticateJWT, authorizePermission('alerts', 'edit'), async (req, res, next) => {
  try {
    const { status, notes, priority } = req.body || {};
    const task = await OperationalTask.findOne({ taskId: req.params.id });
    if (!task) return res.status(404).json({ error: 'Operational task not found.' });
    if (!canAccessZone(req, task.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${task.zoneId}.` });
    }

    if (status) {
      task.status = status;
      if (status === 'COMPLETED') {
        task.completedBy = `${req.user.name} (${req.user.role})`;
        task.completedAt = new Date();
      } else {
        task.completedBy = null;
        task.completedAt = null;
      }
    }
    if (notes !== undefined) task.notes = String(notes).trim();
    if (priority) task.priority = priority;

    await task.save();

    await logAudit(req, {
      action: 'OPERATION_UPDATE',
      module: 'alerts',
      recordId: task.taskId,
      status: 'SUCCESS',
      details: `Updated ${task.type} ${task.taskId} to ${task.status}`,
    });

    emitEvent('operations:update', { action: 'updated', task });
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/operations/:id - remove operational / inspection record (alerts:delete)
router.delete('/:id', authenticateJWT, authorizePermission('alerts', 'delete'), async (req, res, next) => {
  try {
    const task = await OperationalTask.findOne({ taskId: req.params.id });
    if (!task) return res.status(404).json({ error: 'Operational task not found.' });
    if (!canAccessZone(req, task.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${task.zoneId}.` });
    }

    await OperationalTask.deleteOne({ _id: task._id });

    await logAudit(req, {
      action: 'OPERATION_DELETE',
      module: 'alerts',
      recordId: task.taskId,
      status: 'SUCCESS',
      details: `Deleted ${task.type} ${task.taskId}`,
    });

    emitEvent('operations:update', { action: 'deleted', taskId: task.taskId });
    res.json({ message: 'Operational record deleted.', taskId: task.taskId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
