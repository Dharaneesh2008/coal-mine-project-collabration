const express = require('express');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const Worker = require('../models/Worker');
const User = require('../models/User');
const {
  authenticateJWT,
  authorizeAnyPermission,
  authorizePermission,
  applyZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { logAudit } = require('../services/auditService');
const { emitEvent } = require('../sockets/socketManager');

const router = express.Router();

// GET /api/zones - list mine zones with operational supervisor/worker coverage
router.get(
  '/',
  authenticateJWT,
  authorizeAnyPermission([['mineZones', 'view'], ['dashboard', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
    try {
      const scoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied: not assigned to ${req.query.zoneId}.` });
      }

      const [zones, sensors, workers, supervisors] = await Promise.all([
        MineZone.find(scoped.filter).sort({ zoneId: 1 }),
        Sensor.find(scoped.filter),
        Worker.find(
          scoped.filter.zoneId
            ? { $or: [{ currentZoneId: scoped.filter.zoneId }, { assignedZoneId: scoped.filter.zoneId }] }
            : {}
        ),
        User.find({ role: { $in: ['Mine Supervisor', 'Mine Manager', 'Safety Officer'] } }).select('name email role assignedZones badgeId'),
      ]);

      const enriched = zones.map((z) => {
        const zoneSensors = sensors.filter((s) => s.zoneId === z.zoneId);
        const assignedWorkers = workers.filter((w) => w.assignedZoneId === z.zoneId);
        const activeInsideWorkers = workers.filter(
          (w) => w.isInsideMine && (w.currentZoneId || w.assignedZoneId) === z.zoneId
        );
        const assignedSupervisors = supervisors.filter(
          (u) => u.assignedZones?.includes('ALL') || u.assignedZones?.includes(z.zoneId)
        );
        return {
          ...z.toObject(),
          sensorCount: zoneSensors.length,
          onlineSensors: zoneSensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI').length,
          assignedWorkersTotal: assignedWorkers.length,
          activeWorkersCount: activeInsideWorkers.length,
          assignedSupervisors: assignedSupervisors.filter((u) => u.role === 'Mine Supervisor'),
        };
      });

      res.json({ zones: enriched, count: enriched.length });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/zones - create a new mine zone (mineZones:create)
router.post('/', authenticateJWT, authorizePermission('mineZones', 'create'), async (req, res, next) => {
  try {
    const { zoneId, name, sector, depthMeters, description, fanSpeedPercent } = req.body || {};
    if (!zoneId || !name || !sector || depthMeters === undefined) {
      return res.status(400).json({ error: 'zoneId, name, sector, and depthMeters are required.' });
    }
    const parsedDepth = Number(depthMeters);
    const parsedFan = Number(fanSpeedPercent ?? 30);
    if (!Number.isFinite(parsedDepth) || parsedDepth < 0) {
      return res.status(400).json({ error: 'depthMeters must be a non-negative finite number.' });
    }
    if (!Number.isFinite(parsedFan) || parsedFan < 0 || parsedFan > 100) {
      return res.status(400).json({ error: 'fanSpeedPercent must be between 0 and 100.' });
    }

    const zone = await MineZone.create({
      zoneId: String(zoneId).toUpperCase().trim(),
      name: String(name).trim(),
      sector: String(sector).trim(),
      depthMeters: parsedDepth,
      description: String(description || '').trim(),
      fanSpeedPercent: parsedFan,
    });

    await logAudit(req, {
      action: 'ZONE_CREATE',
      module: 'mineZones',
      recordId: zone.zoneId,
      status: 'SUCCESS',
      details: `Created mine zone ${zone.zoneId} (${zone.name})`,
    });

    emitEvent('zone:update', zone);
    res.status(201).json({ zone });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Zone ID already exists.' });
    }
    next(err);
  }
});

// PUT /api/zones/:zoneId - update zone config / operational assignments
router.put('/:zoneId', authenticateJWT, authorizePermission('mineZones', 'edit'), async (req, res, next) => {
  try {
    const targetZoneId = String(req.params.zoneId).toUpperCase().trim();
    if (!canAccessZone(req, targetZoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${targetZoneId}.` });
    }

    const { name, sector, depthMeters, description, fanSpeedPercent, ventilationActive } = req.body || {};
    const updates = {};
    if (name !== undefined) updates.name = String(name).trim();
    if (sector !== undefined) updates.sector = String(sector).trim();
    if (depthMeters !== undefined) {
      const parsedDepth = Number(depthMeters);
      if (!Number.isFinite(parsedDepth) || parsedDepth < 0) {
        return res.status(400).json({ error: 'depthMeters must be a non-negative finite number.' });
      }
      updates.depthMeters = parsedDepth;
    }
    if (description !== undefined) updates.description = String(description).trim();
    if (fanSpeedPercent !== undefined) {
      const parsedFan = Number(fanSpeedPercent);
      if (!Number.isFinite(parsedFan) || parsedFan < 0 || parsedFan > 100) {
        return res.status(400).json({ error: 'fanSpeedPercent must be between 0 and 100.' });
      }
      updates.fanSpeedPercent = parsedFan;
    }
    if (fanSpeedPercent !== undefined && typeof ventilationActive !== 'boolean') {
      updates.ventilationActive = updates.fanSpeedPercent > 30;
    }
    if (typeof ventilationActive === 'boolean') updates.ventilationActive = ventilationActive;

    const zone = await MineZone.findOneAndUpdate({ zoneId: targetZoneId }, updates, { new: true });
    if (!zone) return res.status(404).json({ error: `Zone ${targetZoneId} not found.` });

    await logAudit(req, {
      action: 'ZONE_UPDATE',
      module: 'mineZones',
      recordId: zone.zoneId,
      status: 'SUCCESS',
      details: `Updated mine zone ${zone.zoneId} configuration`,
    });

    emitEvent('zone:update', zone);
    res.json({ zone });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/zones/:zoneId - delete custom empty mine zone (mineZones:delete)
router.delete('/:zoneId', authenticateJWT, authorizePermission('mineZones', 'delete'), async (req, res, next) => {
  try {
    const targetZoneId = String(req.params.zoneId).toUpperCase().trim();
    if (['ZONE-A', 'ZONE-B', 'ZONE-C', 'ZONE-D', 'ZONE-E'].includes(targetZoneId)) {
      return res.status(403).json({ error: 'Core 3D Twin sectors ZONE-A through ZONE-E cannot be deleted.' });
    }
    const attachedSensors = await Sensor.countDocuments({ zoneId: targetZoneId });
    if (attachedSensors > 0) {
      return res.status(409).json({ error: `Reassign or remove ${attachedSensors} sensor(s) before deleting ${targetZoneId}.` });
    }
    const deleted = await MineZone.findOneAndDelete({ zoneId: targetZoneId });
    if (!deleted) return res.status(404).json({ error: `Zone ${targetZoneId} not found.` });

    await logAudit(req, {
      action: 'ZONE_DELETE',
      module: 'mineZones',
      recordId: targetZoneId,
      status: 'SUCCESS',
      details: `Deleted mine zone ${targetZoneId}`,
    });

    res.json({ message: `Deleted zone ${targetZoneId}.`, zoneId: targetZoneId });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
