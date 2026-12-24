const express = require('express');
const Worker = require('../models/Worker');
const MineZone = require('../models/MineZone');
const RfidEvent = require('../models/RfidEvent');
const Alert = require('../models/Alert');
const OperationalTask = require('../models/OperationalTask');
const Sensor = require('../models/Sensor');
const {
  authenticateJWT,
  authorizePermission,
  authorizeAnyPermission,
  applyWorkerZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');
const { logAudit } = require('../services/auditService');

const router = express.Router();

const ZONE_DEFAULT_COORDS = {
  'ZONE-A': { label: 'Main Portal Gate', x: -1.2, y: 0, z: 8 },
  'ZONE-B': { label: 'East Seam Entry CP-B1', x: 14, y: 0, z: 30 },
  'ZONE-C': { label: 'West Airway Gate CP-C1', x: -14, y: 0, z: 29 },
  'ZONE-D': { label: 'Substation Door CP-D1', x: -1.5, y: 0, z: 45 },
  'ZONE-E': { label: 'Deep Drift Gate CP-E1', x: -1.4, y: 0, z: 60 },
};

const ZONE_EVACUATION_ROUTES = {
  'ZONE-A': {
    primaryExit: 'Surface Portal Main Haulage Drift',
    musterPoint: 'Surface Safety Yard Assembly Point',
    travelTimeMin: 3,
  },
  'ZONE-B': {
    primaryExit: 'East Extraction Drift -> Main Portal',
    musterPoint: 'East Hoist Shaft Collar / Surface Yard',
    travelTimeMin: 6,
  },
  'ZONE-C': {
    primaryExit: 'West Airway Drift -> Surface Portal',
    musterPoint: 'Washery Yard Emergency Muster Pad',
    travelTimeMin: 5,
  },
  'ZONE-D': {
    primaryExit: 'Substation Haulage Drift -> Deep Refuge / Portal',
    musterPoint: 'Fire-Safe Door / Refuge Chamber E',
    travelTimeMin: 6,
  },
  'ZONE-E': {
    primaryExit: 'Deep Seam Refuge Chamber & East Hoist Shaft',
    musterPoint: 'Pressurized Refuge Bay E (72h Oxygen Supply)',
    travelTimeMin: 2,
  },
};

async function syncZoneWorkerCounts() {
  const zones = await MineZone.find();
  for (const z of zones) {
    const count = await Worker.countDocuments({ currentZoneId: z.zoneId, isInsideMine: true });
    z.activeWorkersCount = count;
    await z.save();
  }
}

async function findLinkedWorker(user) {
  if (user.linkedWorkerId) {
    const w = await Worker.findOne({ workerId: user.linkedWorkerId });
    if (w) return w;
  }
  if (user.badgeId && user.badgeId.startsWith('WRK-')) {
    const w = await Worker.findOne({ workerId: user.badgeId });
    if (w) return w;
  }
  return null;
}

// GET /api/workers/me - personal Worker portal data ONLY (cannot see other workers)
router.get('/me', authenticateJWT, async (req, res, next) => {
  try {
    const worker = await findLinkedWorker(req.user);
    if (!worker) {
      return res.status(404).json({ error: 'No worker dossier linked to this account.' });
    }

    const effectiveZoneId = worker.currentZoneId || worker.assignedZoneId;
    const [zone, rfidHistory, personalAlerts, assignedTasks, zoneSensors, sectorHeadcount] = await Promise.all([
      MineZone.findOne({ zoneId: effectiveZoneId }),
      RfidEvent.find({ workerId: worker.workerId }).sort({ timestamp: -1 }).limit(25),
      Alert.find({ zoneId: effectiveZoneId, status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } })
        .sort({ createdAt: -1 })
        .limit(10)
        .select('alertId severity title message zoneId status createdAt recommendedResponse'),
      OperationalTask.find({ zoneId: effectiveZoneId }).sort({ createdAt: -1 }).limit(15),
      Sensor.find({ zoneId: effectiveZoneId })
        .sort({ sensorId: 1 })
        .select('sensorId name category latestValue unit status thresholds lastUpdated'),
      Worker.countDocuments({ currentZoneId: effectiveZoneId, isInsideMine: true }),
    ]);

    res.json({
      profile: worker,
      zone,
      rfidHistory,
      safetyNotifications: personalAlerts,
      assignedTasks,
      zoneSensors,
      sectorHeadcount,
      evacuationRoute: ZONE_EVACUATION_ROUTES[effectiveZoneId] || ZONE_EVACUATION_ROUTES['ZONE-A'],
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/workers/me - update permitted personal contact info ONLY
router.put('/me', authenticateJWT, async (req, res, next) => {
  try {
    const worker = await findLinkedWorker(req.user);
    if (!worker) {
      return res.status(404).json({ error: 'No worker dossier linked to this account.' });
    }

    const { contactPhone, emergencyContact } = req.body || {};
    if (contactPhone !== undefined) worker.contactPhone = String(contactPhone).trim();
    if (emergencyContact !== undefined) worker.emergencyContact = String(emergencyContact).trim();
    await worker.save();

    await logAudit(req, {
      action: 'WORKER_SELF_UPDATE',
      module: 'workers',
      recordId: worker.workerId,
      status: 'SUCCESS',
      details: `Worker updated personal emergency/contact details for ${worker.workerId}`,
    });

    emitEvent('worker:update', worker);
    res.json({ profile: worker });
  } catch (err) {
    next(err);
  }
});

const VALID_WORKER_STATUSES = ['INSIDE_MINE', 'OUTSIDE', 'ON_BREAK', 'EMERGENCY_EVAC'];

// GET /api/workers - list workers (zone-scoped for Mine Supervisor; Worker role rejected with 403)
router.get(
  '/',
  authenticateJWT,
  authorizeAnyPermission([['workers', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
    try {
      const { zoneId, status, inside, search } = req.query;
      if (status && status !== 'ALL' && !VALID_WORKER_STATUSES.includes(status)) {
        return res.status(400).json({ error: `Invalid worker status filter: ${status}` });
      }
      const scoped = applyWorkerZoneFilter(req, {}, zoneId);
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = scoped.filter;
      if (status && status !== 'ALL') filter.status = status;
      if (inside === 'true') filter.isInsideMine = true;
      if (inside === 'false') filter.isInsideMine = false;
      if (search) {
        const regex = new RegExp(String(search).trim(), 'i');
        filter.$and = [
          ...(filter.$and || []),
          { $or: [{ workerId: regex }, { name: regex }, { rfidUid: regex }, { designation: regex }] },
        ];
      }

      const docs = await Worker.find(filter).sort({ workerId: 1 });
      const canEditWorkers = req.isSuperAdmin || req.effectivePermissions?.workers?.edit;

      // Redact phone fields for read-only reviewers / safety viewers if not permitted to edit workers
      const workers = !canEditWorkers
        ? docs.map((w) => ({
            _id: w._id,
            workerId: w.workerId,
            name: w.name,
            rfidUid: w.rfidUid,
            designation: w.designation,
            assignedZoneId: w.assignedZoneId,
            currentZoneId: w.currentZoneId,
            isInsideMine: w.isInsideMine,
            status: w.status,
            lastCheckpoint: w.lastCheckpoint,
            lastCheckpointCoords: w.lastCheckpointCoords,
            lastScanTime: w.lastScanTime,
            trainingRecords: w.trainingRecords,
          }))
        : docs;

      res.json({ workers, count: workers.length });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/workers/:id - worker detail + RFID history
router.get(
  '/:id',
  authenticateJWT,
  authorizeAnyPermission([['workers', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
    try {
      const worker = await Worker.findOne({
        $or: [{ workerId: req.params.id }, ...(req.params.id.match(/^[0-9a-fA-F]{24}$/) ? [{ _id: req.params.id }] : [])],
      });
      if (!worker) return res.status(404).json({ error: 'Worker not found.' });
      if (!canAccessZone(req, worker.currentZoneId || worker.assignedZoneId) && !canAccessZone(req, worker.assignedZoneId)) {
        return res.status(403).json({ error: `Zone access denied for worker in ${worker.currentZoneId || worker.assignedZoneId}.` });
      }

      const rfidHistory = await RfidEvent.find({ workerId: worker.workerId }).sort({ timestamp: -1 }).limit(30);
      res.json({ worker, rfidHistory });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/workers - create worker record (workers:create)
router.post('/', authenticateJWT, authorizePermission('workers', 'create'), async (req, res, next) => {
  try {
    const { workerId, name, rfidUid, designation, assignedZoneId, contactPhone, emergencyContact } = req.body;
    if (!workerId || !name || !rfidUid || !designation || !assignedZoneId || !contactPhone) {
      return res.status(400).json({ error: 'All required worker fields must be provided.' });
    }
    const normalizedZoneId = String(assignedZoneId).toUpperCase().trim();
    const zoneExists = await MineZone.exists({ zoneId: normalizedZoneId });
    if (!zoneExists) {
      return res.status(400).json({ error: `Invalid assignedZoneId: ${normalizedZoneId}.` });
    }
    if (!canAccessZone(req, normalizedZoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${normalizedZoneId}.` });
    }

    const cp = ZONE_DEFAULT_COORDS[normalizedZoneId] || ZONE_DEFAULT_COORDS['ZONE-A'];
    const worker = await Worker.create({
      workerId: String(workerId).trim().toUpperCase(),
      name: String(name).trim(),
      rfidUid: String(rfidUid).trim().toUpperCase(),
      designation: String(designation).trim(),
      assignedZoneId: normalizedZoneId,
      currentZoneId: null,
      contactPhone: String(contactPhone).trim(),
      emergencyContact: emergencyContact || '',
      status: 'OUTSIDE',
      isInsideMine: false,
      lastCheckpoint: 'Surface Portal Gate',
      lastCheckpointCoords: { x: 0, y: 0, z: -4 },
      isDemo: false,
    });

    await logAudit(req, {
      action: 'WORKER_CREATE',
      module: 'workers',
      recordId: worker.workerId,
      status: 'SUCCESS',
      details: `Registered worker ${worker.workerId} (${worker.name}) in ${worker.assignedZoneId}`,
    });

    emitEvent('worker:update', worker);
    res.status(201).json({ worker, checkpointHint: cp.label });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Worker ID or RFID UID already exists.' });
    }
    next(err);
  }
});

// PUT /api/workers/:id - edit worker record (workers:edit)
router.put('/:id', authenticateJWT, authorizePermission('workers', 'edit'), async (req, res, next) => {
  try {
    const existing = await Worker.findOne({ workerId: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Worker not found.' });
    if (!canAccessZone(req, existing.currentZoneId || existing.assignedZoneId) && !canAccessZone(req, existing.assignedZoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${existing.currentZoneId || existing.assignedZoneId}.` });
    }

    const allowed = ['name', 'rfidUid', 'designation', 'assignedZoneId', 'contactPhone', 'emergencyContact', 'status'];
    const updates = {};
    for (const k of allowed) {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    }
    if (updates.name !== undefined) {
      updates.name = String(updates.name).trim();
      if (!updates.name) return res.status(400).json({ error: 'Worker name cannot be empty.' });
    }
    if (updates.designation !== undefined) {
      updates.designation = String(updates.designation).trim();
      if (!updates.designation) return res.status(400).json({ error: 'Worker designation cannot be empty.' });
    }
    if (updates.contactPhone !== undefined) {
      updates.contactPhone = String(updates.contactPhone).trim();
      if (!updates.contactPhone) return res.status(400).json({ error: 'Contact phone cannot be empty.' });
    }
    if (updates.rfidUid !== undefined) {
      updates.rfidUid = String(updates.rfidUid).toUpperCase().trim();
      if (!updates.rfidUid) return res.status(400).json({ error: 'RFID UID cannot be empty.' });
    }
    if (updates.emergencyContact !== undefined) {
      updates.emergencyContact = String(updates.emergencyContact).trim();
    }
    if (updates.assignedZoneId !== undefined) {
      const normalizedZoneId = String(updates.assignedZoneId).toUpperCase().trim();
      const zoneExists = await MineZone.exists({ zoneId: normalizedZoneId });
      if (!zoneExists) {
        return res.status(400).json({ error: `Invalid assignedZoneId: ${normalizedZoneId}.` });
      }
      if (!canAccessZone(req, normalizedZoneId)) {
        return res.status(403).json({ error: `Zone access denied for ${normalizedZoneId}.` });
      }
      updates.assignedZoneId = normalizedZoneId;
    }
    if (updates.status !== undefined) {
      const normalizedStatus = String(updates.status).toUpperCase().trim();
      if (!VALID_WORKER_STATUSES.includes(normalizedStatus)) {
        return res.status(400).json({ error: `Invalid worker status: ${updates.status}.` });
      }
      updates.status = normalizedStatus;
      updates.isInsideMine = normalizedStatus === 'INSIDE_MINE' || normalizedStatus === 'EMERGENCY_EVAC';
      if (normalizedStatus === 'OUTSIDE' || normalizedStatus === 'ON_BREAK') {
        updates.currentZoneId = null;
      } else if (!existing.currentZoneId) {
        updates.currentZoneId = updates.assignedZoneId || existing.assignedZoneId;
      }
    }

    const worker = await Worker.findOneAndUpdate({ workerId: req.params.id }, updates, { new: true, runValidators: true });
    await syncZoneWorkerCounts();

    await logAudit(req, {
      action: 'WORKER_UPDATE',
      module: 'workers',
      recordId: worker.workerId,
      status: 'SUCCESS',
      details: `Updated worker ${worker.workerId} (${worker.assignedZoneId})`,
    });

    emitEvent('worker:update', worker);
    res.json({ worker });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Worker ID or RFID UID already exists.' });
    }
    next(err);
  }
});

// DELETE /api/workers/:id - delete worker record (workers:delete)
router.delete('/:id', authenticateJWT, authorizePermission('workers', 'delete'), async (req, res, next) => {
  try {
    const existing = await Worker.findOne({ workerId: req.params.id });
    if (!existing) return res.status(404).json({ error: 'Worker not found.' });
    if (!canAccessZone(req, existing.currentZoneId || existing.assignedZoneId) && !canAccessZone(req, existing.assignedZoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${existing.currentZoneId || existing.assignedZoneId}.` });
    }

    await Worker.deleteOne({ _id: existing._id });
    await syncZoneWorkerCounts();

    await logAudit(req, {
      action: 'WORKER_DELETE',
      module: 'workers',
      recordId: existing.workerId,
      status: 'SUCCESS',
      details: `Deleted worker ${existing.workerId} (${existing.name})`,
    });

    emitEvent('worker:deleted', { workerId: existing.workerId });
    res.json({ message: `Worker ${existing.workerId} removed.`, workerId: existing.workerId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
