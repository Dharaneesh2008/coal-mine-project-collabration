const express = require('express');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const Worker = require('../models/Worker');
const Equipment = require('../models/Equipment');
const SystemSetting = require('../models/SystemSetting');
const {
  authenticateJWT,
  authorizeAnyPermission,
  authorizePermission,
  applyZoneFilter,
  applyWorkerZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { getSimulatorStatus } = require('../simulator/sensorSimulator');
const { logAudit } = require('../services/auditService');

const router = express.Router();

function normalizeSensor(s) {
  return {
    ...s.toObject(),
    type: s.category.toLowerCase(),
    value: s.latestValue,
    source: (s.sourceMode || 'SIMULATION').toLowerCase(),
    timestamp: s.lastUpdated ? new Date(s.lastUpdated).toISOString() : new Date().toISOString(),
  };
}

// GET /api/digital-twin/zones
router.get(
  '/zones',
  authenticateJWT,
  authorizeAnyPermission([['digitalTwin', 'view'], ['mineZones', 'view'], ['dashboard', 'view']]),
  async (req, res, next) => {
    try {
      const scoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
      }
      const zones = await MineZone.find(scoped.filter).sort({ zoneId: 1 });
      res.json({ zones, count: zones.length, timestamp: new Date().toISOString() });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/digital-twin/sensors
router.get(
  '/sensors',
  authenticateJWT,
  authorizeAnyPermission([['digitalTwin', 'view'], ['sensors', 'view']]),
  async (req, res, next) => {
    try {
      const scoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
      }
      const docs = await Sensor.find(scoped.filter).sort({ sensorId: 1 });
      const sensors = docs.map(normalizeSensor);
      res.json({ sensors, count: sensors.length, timestamp: new Date().toISOString() });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/digital-twin/workers
router.get(
  '/workers',
  authenticateJWT,
  authorizeAnyPermission([['digitalTwin', 'view'], ['workers', 'view']]),
  async (req, res, next) => {
    try {
      const scoped = applyWorkerZoneFilter(req, {}, req.query.zoneId);
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
      }
      const workers = await Worker.find(scoped.filter).sort({ workerId: 1 });
      res.json({
        workers,
        insideCount: workers.filter((w) => w.isInsideMine).length,
        count: workers.length,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/digital-twin/equipment - zone-filtered equipment inventory
router.get(
  '/equipment',
  authenticateJWT,
  authorizeAnyPermission([['digitalTwin', 'view'], ['equipment', 'view']]),
  async (req, res, next) => {
    try {
      const zoneScoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
      if (!zoneScoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
      }

      const [zones, settings, dbMachinery] = await Promise.all([
        MineZone.find(zoneScoped.filter).sort({ zoneId: 1 }),
        SystemSetting.findOne({ key: 'GLOBAL' }),
        Equipment.find(zoneScoped.filter).sort({ equipmentId: 1 }),
      ]);

      const sim = getSimulatorStatus();
      const ventFault = sim.scenario === 'VENTILATION_FAILURE';
      const dataMode = settings?.dataMode || 'SIMULATION';

      const fans = zones.map((z) => ({
        equipmentId: `FAN-${z.zoneId}`,
        name: `Main Exhaust Fan (${z.name})`,
        type: 'VENTILATION_FAN',
        zoneId: z.zoneId,
        isOn: ventFault ? false : z.ventilationActive || z.fanSpeedPercent > 0,
        fault: ventFault,
        fanSpeedPercent: ventFault ? 0 : z.fanSpeedPercent,
        operatingMode: dataMode === 'SIMULATION' ? (settings?.autoSafetyEnabled ? 'AUTO_SIMULATED' : 'MANUAL_SIMULATED') : 'HARDWARE_LINKED',
        simulated: dataMode === 'SIMULATION',
        status: ventFault ? 'CRITICAL' : z.ventilationActive ? 'BOOST' : 'NOMINAL',
      }));

      const zoneMap = Object.fromEntries(zones.map((z) => [z.zoneId, z]));
      const machinery = dbMachinery.map((eq) => {
        const z = zoneMap[eq.zoneId];
        const zoneStatus = z?.status || 'NORMAL';
        const isFaulted = eq.fault || (eq.type === 'CONVEYOR_BELT' && ventFault);
        return {
          equipmentId: eq.equipmentId,
          name: eq.name,
          type: eq.type,
          zoneId: eq.zoneId,
          isOn: eq.type === 'CONTINUOUS_MINER' ? eq.isOn && zoneStatus !== 'CRITICAL' : eq.type === 'CONVEYOR_BELT' ? eq.isOn && !ventFault : eq.isOn,
          fault: isFaulted,
          operatingMode: eq.operatingMode,
          simulated: dataMode === 'SIMULATION',
          status: isFaulted ? 'WARNING' : zoneStatus,
        };
      });

      const rfidCheckpoints = zones.map((z) => ({
        equipmentId: `RFID-${z.zoneId}`,
        name: `RC522 Checkpoint Gate (${z.zoneId})`,
        type: 'RFID_CHECKPOINT',
        zoneId: z.zoneId,
        isOn: true,
        simulated: dataMode === 'SIMULATION',
        status: 'ONLINE',
      }));

      res.json({
        fans,
        machinery,
        rfidCheckpoints,
        equipment: [...fans, ...machinery, ...rfidCheckpoints],
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/digital-twin/equipment - create machinery asset (equipment:create)
router.post('/equipment', authenticateJWT, authorizePermission('equipment', 'create'), async (req, res, next) => {
  try {
    const { equipmentId, name, type, zoneId, operatingMode } = req.body || {};
    if (!equipmentId || !name || !zoneId) {
      return res.status(400).json({ error: 'equipmentId, name, and zoneId are required.' });
    }
    const normalizedZoneId = String(zoneId).toUpperCase().trim();
    const zoneExists = await MineZone.exists({ zoneId: normalizedZoneId });
    if (!zoneExists) {
      return res.status(400).json({ error: `Invalid zoneId: ${normalizedZoneId}.` });
    }
    const validTypes = ['CONTINUOUS_MINER', 'MINING_VEHICLE', 'CONVEYOR_BELT', 'CONTROL_PANEL', 'PUMP_STATION', 'ROOF_BOLTER'];
    const resolvedType = type || 'MINING_VEHICLE';
    if (!validTypes.includes(resolvedType)) {
      return res.status(400).json({ error: `Invalid equipment type: ${resolvedType}.` });
    }
    if (!canAccessZone(req, normalizedZoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${normalizedZoneId}.` });
    }

    const created = await Equipment.create({
      equipmentId: String(equipmentId).toUpperCase().trim(),
      name: String(name).trim(),
      type: resolvedType,
      zoneId: normalizedZoneId,
      operatingMode: operatingMode || 'OPERATIONAL',
      isOn: true,
      createdBy: req.user.name,
    });

    await logAudit(req, {
      action: 'EQUIPMENT_CREATE',
      module: 'equipment',
      recordId: created.equipmentId,
      status: 'SUCCESS',
      details: `Added equipment ${created.equipmentId} (${created.zoneId})`,
    });

    res.status(201).json({ equipment: created });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Equipment ID already exists.' });
    }
    next(err);
  }
});

// DELETE /api/digital-twin/equipment/:equipmentId - remove machinery asset (equipment:delete)
router.delete('/equipment/:equipmentId', authenticateJWT, authorizePermission('equipment', 'delete'), async (req, res, next) => {
  try {
    const id = String(req.params.equipmentId).toUpperCase().trim();
    const existing = await Equipment.findOne({ equipmentId: id });
    if (!existing) {
      return res.status(404).json({ error: `Equipment asset ${id} not found.` });
    }
    if (!canAccessZone(req, existing.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${existing.zoneId}.` });
    }

    await Equipment.deleteOne({ _id: existing._id });

    await logAudit(req, {
      action: 'EQUIPMENT_DELETE',
      module: 'equipment',
      recordId: id,
      status: 'SUCCESS',
      details: `Removed equipment ${id} (${existing.zoneId})`,
    });

    res.json({ message: `Removed equipment ${id}.`, equipmentId: id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
