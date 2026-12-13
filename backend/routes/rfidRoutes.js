const express = require('express');
const Worker = require('../models/Worker');
const RfidEvent = require('../models/RfidEvent');
const MineZone = require('../models/MineZone');
const {
  authenticateDeviceOrAdmin,
  authenticateJWT,
  authorizeAnyPermission,
  applyZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { hasPermission } = require('../utils/rbacConfig');
const { emitEvent } = require('../sockets/socketManager');
const { makeId } = require('../services/hazardEngine');
const { logAudit } = require('../services/auditService');

const router = express.Router();

const CHECKPOINT_CATALOG = {
  'ZONE-A': { name: 'Main Portal Gate CP-A1', coords: { x: -1.2, y: 0, z: 8 } },
  'ZONE-B': { name: 'East Seam Entry CP-B1', coords: { x: 16, y: 0, z: 31 } },
  'ZONE-C': { name: 'West Airway Gate CP-C1', coords: { x: -16, y: 0, z: 30 } },
  'ZONE-D': { name: 'Substation Door CP-D1', coords: { x: 0, y: 0, z: 46 } },
  'ZONE-E': { name: 'Deep Drift Refuge CP-E1', coords: { x: 0, y: 0, z: 63 } },
};

// POST /api/rfid/scan - hardware ESP32 RC522 or authorized worker editor (workers:edit + zone access)
router.post('/scan', authenticateDeviceOrAdmin, async (req, res, next) => {
  try {
    if (req.user && !req.isSuperAdmin && !hasPermission(req.effectivePermissions, 'workers', 'edit')) {
      await logAudit(req, {
        action: 'ACCESS_DENIED',
        module: 'workers',
        status: 'FAILURE',
        details: `Blocked manual RFID dispatch — missing workers:edit`,
      });
      return res.status(403).json({
        error: `Permission denied: ${req.user.role} lacks "workers:edit" permission for RFID checkpoint dispatch.`,
      });
    }

    const { rfidUid, workerId, action, zoneId, checkpointName } = req.body;
    if (!rfidUid && !workerId) {
      return res.status(400).json({ error: 'Provide rfidUid or workerId.' });
    }

    const query = rfidUid ? { rfidUid: String(rfidUid).toUpperCase().trim() } : { workerId: String(workerId).toUpperCase().trim() };
    const worker = await Worker.findOne(query);
    if (!worker) {
      return res.status(404).json({ error: 'Worker with matching RFID/ID not found.' });
    }

    const targetZone = String(zoneId || worker.currentZoneId || worker.assignedZoneId || 'ZONE-A').toUpperCase().trim();
    const zoneExists = await MineZone.exists({ zoneId: targetZone });
    if (!zoneExists) {
      return res.status(400).json({ error: `Invalid zoneId: ${targetZone}.` });
    }

    const effectiveWorkerZone = worker.currentZoneId || worker.assignedZoneId;
    if (
      req.user &&
      (!canAccessZone(req, effectiveWorkerZone) && !canAccessZone(req, worker.assignedZoneId)) ||
      (req.user && !canAccessZone(req, targetZone))
    ) {
      return res.status(403).json({ error: `Zone access denied: cannot scan RFID for ${targetZone}.` });
    }

    const cp = CHECKPOINT_CATALOG[targetZone] || CHECKPOINT_CATALOG['ZONE-A'];
    const resolvedAction = action ? String(action).toUpperCase().trim() : worker.isInsideMine ? 'EXIT' : 'ENTRY';
    if (!['ENTRY', 'EXIT', 'CHECKPOINT'].includes(resolvedAction)) {
      return res.status(400).json({ error: `Invalid action "${resolvedAction}". Use ENTRY, EXIT, or CHECKPOINT.` });
    }
    const now = new Date();

    if (resolvedAction === 'EXIT') {
      worker.isInsideMine = false;
      worker.status = 'OUTSIDE';
      worker.currentZoneId = null;
      worker.lastCheckpoint = checkpointName || 'Surface Portal Exit Gate';
      worker.lastCheckpointCoords = { x: 0, y: 0, z: -4 };
    } else {
      worker.isInsideMine = true;
      worker.status = 'INSIDE_MINE';
      worker.currentZoneId = targetZone;
      worker.lastCheckpoint = checkpointName || cp.name;
      worker.lastCheckpointCoords = cp.coords;
    }
    worker.lastScanTime = now;
    await worker.save();

    const event = await RfidEvent.create({
      eventId: makeId('RFID'),
      workerId: worker.workerId,
      workerName: worker.name,
      rfidUid: worker.rfidUid,
      zoneId: targetZone,
      checkpointName: worker.lastCheckpoint,
      action: resolvedAction,
      sourceType: req.device ? 'HARDWARE' : 'SIMULATION',
      timestamp: now,
    });

    const zones = await MineZone.find();
    for (const z of zones) {
      z.activeWorkersCount = await Worker.countDocuments({ currentZoneId: z.zoneId, isInsideMine: true });
      await z.save();
      emitEvent('zone:update', z);
    }

    if (req.user) {
      await logAudit(req, {
        action: 'RFID_SCAN',
        module: 'workers',
        recordId: worker.workerId,
        status: 'SUCCESS',
        details: `Dispatched RFID ${resolvedAction} for ${worker.workerId} at ${targetZone}`,
      });
    }

    emitEvent('rfid:scan', { event, worker });
    emitEvent('worker:update', worker);

    res.status(201).json({ event, worker });
  } catch (err) {
    next(err);
  }
});

// GET /api/rfid/history
router.get(
  '/history',
  authenticateJWT,
  authorizeAnyPermission([['workers', 'view'], ['analytics', 'view']]),
  async (req, res, next) => {
    try {
      const { workerId, zoneId, action, page = 1, limit = 50 } = req.query;
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = scoped.filter;
      if (workerId && workerId !== 'ALL') filter.workerId = workerId;
      if (action && action !== 'ALL') filter.action = action;

      const pageNum = Math.max(1, Number(page));
      const limitNum = Math.min(200, Math.max(1, Number(limit)));
      const [events, total] = await Promise.all([
        RfidEvent.find(filter).sort({ timestamp: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
        RfidEvent.countDocuments(filter),
      ]);

      res.json({
        events,
        pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
