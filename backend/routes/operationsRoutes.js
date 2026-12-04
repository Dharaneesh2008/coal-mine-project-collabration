const express = require('express');
const OperationalTask = require('../models/OperationalTask');
const { authenticateJWT } = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');
const { makeId } = require('../services/hazardEngine');

const router = express.Router();

const ROLE_ALLOWED_TYPES = {
  'Mine Administrator': ['MAINTENANCE', 'ESCALATION'],
  'Safety Officer': ['INSPECTION', 'ESCALATION'],
  'Mine Supervisor': ['SHIFT_HANDOVER', 'ESCALATION'],
};

const CREATE_PRIVILEGES = {
  MAINTENANCE: ['Super Admin', 'Mine Administrator'],
  INSPECTION: ['Super Admin', 'Safety Officer'],
  SHIFT_HANDOVER: ['Super Admin', 'Mine Supervisor'],
  ESCALATION: ['Super Admin', 'Mine Supervisor', 'Mine Administrator'],
};

const UPDATE_PRIVILEGES = {
  MAINTENANCE: ['Super Admin', 'Mine Administrator'],
  INSPECTION: ['Super Admin', 'Safety Officer'],
  SHIFT_HANDOVER: ['Super Admin', 'Mine Supervisor'],
  ESCALATION: ['Super Admin', 'Safety Officer', 'Mine Administrator'],
};

const DELETE_PRIVILEGES = {
  MAINTENANCE: ['Super Admin', 'Mine Administrator'],
  INSPECTION: ['Super Admin', 'Safety Officer'],
  SHIFT_HANDOVER: ['Super Admin', 'Mine Supervisor'],
  ESCALATION: ['Super Admin', 'Safety Officer', 'Mine Administrator', 'Mine Supervisor'],
};

// GET /api/operations - role-scoped workflow list
router.get('/', authenticateJWT, async (req, res, next) => {
  try {
    const { type, zoneId, status } = req.query;
    const filter = {};
    const roleTypes = ROLE_ALLOWED_TYPES[req.user.role];

    if (roleTypes) {
      if (type && type !== 'ALL') {
        if (!roleTypes.includes(type)) {
          return res.status(403).json({ error: `Role ${req.user.role} does not have read access to ${type} workflows.` });
        }
        filter.type = type;
      } else {
        filter.type = { $in: roleTypes };
      }
    } else if (type && type !== 'ALL') {
      filter.type = type;
    }

    if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
    if (status && status !== 'ALL') filter.status = status;

    const tasks = await OperationalTask.find(filter).sort({ createdAt: -1 }).limit(100);
    res.json({ tasks, count: tasks.length });
  } catch (err) {
    next(err);
  }
});

// POST /api/operations - strictly role-enforced creation
router.post('/', authenticateJWT, async (req, res, next) => {
  try {
    const { type, title, notes, zoneId, priority, targetRole, relatedSensorId, relatedAlertId } = req.body;
    if (!type || !title) {
      return res.status(400).json({ error: 'type and title are required.' });
    }

    const allowedCreators = CREATE_PRIVILEGES[type] || [];
    if (!allowedCreators.includes(req.user.role)) {
      return res.status(403).json({
        error: `Privilege denied: ${req.user.role} cannot create ${type} records. Allowed: ${allowedCreators.join(', ')}.`,
      });
    }

    const task = await OperationalTask.create({
      taskId: makeId('OP'),
      type,
      title: String(title).trim(),
      notes: String(notes || '').trim(),
      zoneId: zoneId || 'ZONE-A',
      priority: priority || 'MEDIUM',
      status: 'OPEN',
      targetRole: targetRole || (type === 'ESCALATION' ? 'Safety Officer' : req.user.role),
      relatedSensorId: relatedSensorId || null,
      relatedAlertId: relatedAlertId || null,
      createdBy: req.user.name,
      createdByRole: req.user.role,
    });

    emitEvent('operations:update', { action: 'created', task });
    res.status(201).json({ task });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/operations/:id - strictly role-enforced status updates
router.patch('/:id', authenticateJWT, async (req, res, next) => {
  try {
    const { status, notes, priority } = req.body;
    const task = await OperationalTask.findOne({ taskId: req.params.id });
    if (!task) return res.status(404).json({ error: 'Operational task not found.' });

    const allowedUpdaters = UPDATE_PRIVILEGES[task.type] || [];
    if (!allowedUpdaters.includes(req.user.role)) {
      return res.status(403).json({
        error: `Privilege denied: ${req.user.role} cannot modify ${task.type} workflows.`,
      });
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
    emitEvent('operations:update', { action: 'updated', task });
    res.json({ task });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/operations/:id - strictly role-enforced deletion
router.delete('/:id', authenticateJWT, async (req, res, next) => {
  try {
    const task = await OperationalTask.findOne({ taskId: req.params.id });
    if (!task) return res.status(404).json({ error: 'Operational task not found.' });

    const allowedDeleters = DELETE_PRIVILEGES[task.type] || [];
    const supervisorOwnEscalation =
      task.type === 'ESCALATION' && req.user.role === 'Mine Supervisor' && task.createdByRole !== 'Mine Supervisor';

    if (!allowedDeleters.includes(req.user.role) || supervisorOwnEscalation) {
      return res.status(403).json({
        error: `Privilege denied: ${req.user.role} cannot remove this ${task.type} record.`,
      });
    }

    await OperationalTask.deleteOne({ _id: task._id });
    emitEvent('operations:update', { action: 'deleted', taskId: task.taskId });
    res.json({ message: 'Operational record deleted.', taskId: task.taskId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
