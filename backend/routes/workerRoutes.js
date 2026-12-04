const express = require('express');
const Worker = require('../models/Worker');
const MineZone = require('../models/MineZone');
const RfidEvent = require('../models/RfidEvent');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');

const router = express.Router();

const ZONE_DEFAULT_COORDS = {
  'ZONE-A': { label: 'Main Portal Gate', x: -1.2, y: 0, z: 8 },
  'ZONE-B': { label: 'East Seam Entry CP-B1', x: 14, y: 0, z: 30 },
  'ZONE-C': { label: 'West Airway Gate CP-C1', x: -14, y: 0, z: 29 },
  'ZONE-D': { label: 'Substation Door CP-D1', x: -1.5, y: 0, z: 45 },
  'ZONE-E': { label: 'Deep Drift Gate CP-E1', x: -1.4, y: 0, z: 60 },
};

async function syncZoneWorkerCounts() {
  const zones = await MineZone.find();
  for (const z of zones) {
    const count = await Worker.countDocuments({ assignedZoneId: z.zoneId, isInsideMine: true });
    z.activeWorkersCount = count;
    await z.save();
  }
}

// GET /api/workers - HR personnel registry (Mine Admin & Super Admin full; Supervisor shift roll-call redacted; Safety Officer blocked)
router.get(
  '/',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator', 'Mine Supervisor'),
  async (req, res, next) => {
    try {
      const { zoneId, status, inside, search } = req.query;
      const filter = {};
      if (zoneId && zoneId !== 'ALL') filter.assignedZoneId = zoneId;
      if (status && status !== 'ALL') filter.status = status;
      if (inside === 'true') filter.isInsideMine = true;
      if (inside === 'false') filter.isInsideMine = false;
      if (search) {
        const regex = new RegExp(String(search).trim(), 'i');
        filter.$or = [{ workerId: regex }, { name: regex }, { rfidUid: regex }, { designation: regex }];
      }

      const docs = await Worker.find(filter).sort({ workerId: 1 });
      const workers =
        req.user.role === 'Mine Supervisor'
          ? docs.map((w) => ({
              _id: w._id,
              workerId: w.workerId,
              name: w.name,
              rfidUid: w.rfidUid,
              designation: w.designation,
              assignedZoneId: w.assignedZoneId,
              isInsideMine: w.isInsideMine,
              status: w.status,
              lastCheckpoint: w.lastCheckpoint,
              lastScanTime: w.lastScanTime,
            }))
          : docs;

      res.json({ workers, count: workers.length });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/workers/:id - full worker HR & checkpoint dossier (Super Admin & Mine Administrator)
router.get(
  '/:id',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const worker = await Worker.findOne({
        $or: [{ workerId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
      });
      if (!worker) return res.status(404).json({ error: 'Worker not found.' });

      const rfidHistory = await RfidEvent.find({ workerId: worker.workerId }).sort({ timestamp: -1 }).limit(30);
      res.json({ worker, rfidHistory });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/workers - HR registration by Super Admin or Mine Administrator
router.post(
  '/',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const { workerId, name, rfidUid, designation, assignedZoneId, contactPhone, emergencyContact } = req.body;
      if (!workerId || !name || !rfidUid || !designation || !assignedZoneId || !contactPhone) {
        return res.status(400).json({ error: 'All required worker fields must be provided.' });
      }

      const cp = ZONE_DEFAULT_COORDS[assignedZoneId] || ZONE_DEFAULT_COORDS['ZONE-A'];
      const worker = await Worker.create({
        workerId: String(workerId).trim().toUpperCase(),
        name: String(name).trim(),
        rfidUid: String(rfidUid).trim().toUpperCase(),
        designation: String(designation).trim(),
        assignedZoneId,
        contactPhone: String(contactPhone).trim(),
        emergencyContact: emergencyContact || '',
        status: 'OUTSIDE',
        isInsideMine: false,
        lastCheckpoint: 'Surface Portal Gate',
        lastCheckpointCoords: { x: 0, y: 0, z: -4 },
        isDemo: false,
      });

      emitEvent('worker:update', worker);
      res.status(201).json({ worker, checkpointHint: cp.label });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ error: 'Worker ID or RFID UID already exists.' });
      }
      next(err);
    }
  }
);

// PUT /api/workers/:id - HR update by Super Admin or Mine Administrator
router.put(
  '/:id',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const allowed = ['name', 'rfidUid', 'designation', 'assignedZoneId', 'contactPhone', 'emergencyContact', 'status'];
      const updates = {};
      for (const k of allowed) {
        if (req.body[k] !== undefined) updates[k] = req.body[k];
      }
      if (updates.status) {
        updates.isInsideMine = updates.status === 'INSIDE_MINE';
      }

      const worker = await Worker.findOneAndUpdate({ workerId: req.params.id }, updates, { new: true });
      if (!worker) return res.status(404).json({ error: 'Worker not found.' });

      await syncZoneWorkerCounts();
      emitEvent('worker:update', worker);
      res.json({ worker });
    } catch (err) {
      next(err);
    }
  }
);

// DELETE /api/workers/:id - HR removal by Super Admin or Mine Administrator
router.delete(
  '/:id',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const worker = await Worker.findOneAndDelete({ workerId: req.params.id });
      if (!worker) return res.status(404).json({ error: 'Worker not found.' });

      await syncZoneWorkerCounts();
      emitEvent('worker:deleted', { workerId: worker.workerId });
      res.json({ message: `Worker ${worker.workerId} removed.`, workerId: worker.workerId });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
