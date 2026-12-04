const express = require('express');
const Worker = require('../models/Worker');
const RfidEvent = require('../models/RfidEvent');
const MineZone = require('../models/MineZone');
const { authenticateDeviceOrAdmin, authenticateJWT, authorizeRoles } = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');
const { makeId } = require('../services/hazardEngine');

const router = express.Router();

const CHECKPOINT_CATALOG = {
  'ZONE-A': { name: 'Main Portal Gate CP-A1', coords: { x: -1.2, y: 0, z: 8 } },
  'ZONE-B': { name: 'East Seam Entry CP-B1', coords: { x: 16, y: 0, z: 31 } },
  'ZONE-C': { name: 'West Airway Gate CP-C1', coords: { x: -16, y: 0, z: 30 } },
  'ZONE-D': { name: 'Substation Door CP-D1', coords: { x: 0, y: 0, z: 46 } },
  'ZONE-E': { name: 'Deep Drift Refuge CP-E1', coords: { x: 0, y: 0, z: 63 } },
};

// POST /api/rfid/scan - hardware ESP32 RC522 or Mine Supervisor / Super Admin ONLY
router.post('/scan', authenticateDeviceOrAdmin, async (req, res, next) => {
  try {
    if (req.user && !['Super Admin', 'Mine Supervisor'].includes(req.user.role)) {
      return res.status(403).json({
        error: `Privilege denied: ${req.user.role} cannot dispatch manual RFID gate check-ins. Reserved for Mine Supervisor or hardware reader.`,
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

    const targetZone = zoneId || worker.assignedZoneId || 'ZONE-A';
    const cp = CHECKPOINT_CATALOG[targetZone] || CHECKPOINT_CATALOG['ZONE-A'];
    const resolvedAction = action || (worker.isInsideMine ? 'EXIT' : 'ENTRY');
    const now = new Date();

    if (resolvedAction === 'EXIT') {
      worker.isInsideMine = false;
      worker.status = 'OUTSIDE';
      worker.lastCheckpoint = checkpointName || 'Surface Portal Exit Gate';
      worker.lastCheckpointCoords = { x: 0, y: 0, z: -4 };
    } else {
      worker.isInsideMine = true;
      worker.status = 'INSIDE_MINE';
      worker.assignedZoneId = targetZone;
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

    // Update zone worker counts
    const zones = await MineZone.find();
    for (const z of zones) {
      z.activeWorkersCount = await Worker.countDocuments({ assignedZoneId: z.zoneId, isInsideMine: true });
      await z.save();
      emitEvent('zone:update', z);
    }

    emitEvent('rfid:scan', { event, worker });
    emitEvent('worker:update', worker);

    res.status(201).json({ event, worker });
  } catch (err) {
    next(err);
  }
});

// GET /api/rfid/history - Mine Supervisor, Mine Administrator & Super Admin (Safety Officer blocked)
router.get('/history', authenticateJWT, authorizeRoles('Super Admin', 'Mine Administrator', 'Mine Supervisor'), async (req, res, next) => {
  try {
    const { workerId, zoneId, action, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (workerId && workerId !== 'ALL') filter.workerId = workerId;
    if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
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
});

module.exports = router;
