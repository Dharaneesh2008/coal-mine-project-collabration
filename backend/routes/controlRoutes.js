const express = require('express');
const ControlEvent = require('../models/ControlEvent');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const Alert = require('../models/Alert');
const SystemSetting = require('../models/SystemSetting');
const { stopSimulator, getSimulatorStatus } = require('../simulator/sensorSimulator');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const { emitEvent } = require('../sockets/socketManager');
const { makeId, reconcileActiveAlertsWithSensors } = require('../services/hazardEngine');

const router = express.Router();

// GET /api/controls
router.get('/', authenticateJWT, async (req, res, next) => {
  try {
    const { zoneId, targetType, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
    if (targetType && targetType !== 'ALL') filter.targetType = targetType;

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));

    const [events, total, zones, settings] = await Promise.all([
      ControlEvent.find(filter).sort({ timestamp: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
      ControlEvent.countDocuments(filter),
      MineZone.find().sort({ zoneId: 1 }),
      SystemSetting.findOne({ key: 'GLOBAL' }),
    ]);

    res.json({
      events,
      zones,
      settings,
      pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.ceil(total / limitNum) },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/controls/simulate - role-scoped ventilation / emergency buzzer controls
router.post(
  '/simulate',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator', 'Safety Officer', 'Mine Supervisor'),
  async (req, res, next) => {
    try {
      const { zoneId, targetType = 'VENTILATION_FAN', action = 'ACTIVATE', value, reason } = req.body;
      if (!zoneId) return res.status(400).json({ error: 'zoneId is required.' });
      if (targetType === 'ALARM_BUZZER' && !['Super Admin', 'Safety Officer'].includes(req.user.role)) {
        return res.status(403).json({
          error: 'Privilege denied: Evacuation alarm sirens can only be activated by the Safety Officer or Super Admin.',
        });
      }

      const zone = await MineZone.findOne({ zoneId });
      if (!zone) return res.status(404).json({ error: `Zone ${zoneId} not found.` });

      const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
      const dataMode = settings?.dataMode || 'SIMULATION';

      if (targetType === 'VENTILATION_FAN') {
        if (action === 'DEACTIVATE') {
          zone.ventilationActive = false;
          zone.fanSpeedPercent = 25;
        } else if (action === 'SET_SPEED') {
          const speed = Math.max(0, Math.min(100, Number(value ?? 75)));
          zone.fanSpeedPercent = speed;
          zone.ventilationActive = speed > 30;
        } else {
          zone.ventilationActive = true;
          zone.fanSpeedPercent = Number(value ?? 100);
        }
      } else if (targetType === 'ALARM_BUZZER') {
        zone.buzzerActive = action !== 'DEACTIVATE';
      }

      await zone.save();

      // Safety rule: NEVER dispatch real hardware commands while in SIMULATION mode
      const hardwareDispatched = dataMode === 'HARDWARE' && settings?.hardwareCommandLock === false;

      const event = await ControlEvent.create({
        eventId: makeId('CTL'),
        targetType,
        targetId: `${targetType === 'VENTILATION_FAN' ? 'FAN' : 'BUZZER'}-${zoneId}`,
        zoneId,
        action,
        value: Number(value ?? (targetType === 'VENTILATION_FAN' ? zone.fanSpeedPercent : zone.buzzerActive ? 1 : 0)),
        mode: dataMode,
        triggeredBy: `${req.user.name} (${req.user.role})`,
        reason: reason || `Manual ${dataMode.toLowerCase()} control from dashboard`,
        hardwareDispatched,
      });

      emitEvent('zone:update', zone);
      emitEvent('control:update', { event, zone });

      res.status(201).json({ event, zone });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/controls/settings - update system mode (Super Admin) or auto-safety / thresholds (Safety Officer & Super Admin)
router.post(
  '/settings',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Safety Officer'),
  async (req, res, next) => {
    try {
      const { dataMode, autoSafetyEnabled, demoThresholds, hardwareCommandLock } = req.body;
      if ((dataMode !== undefined || hardwareCommandLock !== undefined) && req.user.role !== 'Super Admin') {
        return res.status(403).json({ error: 'Privilege denied: Only Super Admin can switch global system data mode.' });
      }
      const updates = {};
      if (dataMode === 'SIMULATION' || dataMode === 'HARDWARE') {
        updates.dataMode = dataMode;
        if (dataMode === 'HARDWARE') {
          updates.hardwareCommandLock = hardwareCommandLock ?? true;
        } else {
          updates.hardwareCommandLock = true; // always lock real hardware in simulation mode
        }
      }
      if (typeof autoSafetyEnabled === 'boolean') updates.autoSafetyEnabled = autoSafetyEnabled;
      if (demoThresholds) updates.demoThresholds = demoThresholds;

      const settings = await SystemSetting.findOneAndUpdate({ key: 'GLOBAL' }, updates, { new: true });
      if (updates.dataMode) {
        await reconcileActiveAlertsWithSensors();
      }
      emitEvent('settings:update', settings);
      res.json({ settings });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/controls/hardware-mode/activate - disable demo simulator & clear demo readings for Wokwi / ESP32 live data
router.post(
  '/hardware-mode/activate',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const clearDemoValues = req.body?.clearDemoValues !== false && req.body?.clearSimulatedData !== false;
      await stopSimulator();

      const settings = await SystemSetting.findOneAndUpdate(
        { key: 'GLOBAL' },
        {
          dataMode: 'HARDWARE',
          simulationRunning: false,
          hardwareCommandLock: false,
        },
        { new: true }
      );

      if (clearDemoValues) {
        await Promise.all([
          Sensor.updateMany(
            {},
            {
              $set: {
                latestValue: 0,
                latestRawAdc: 0,
                status: 'OFFLINE',
                connectionStatus: 'OFFLINE',
                sourceMode: 'HARDWARE',
                deviceId: 'AWAITING-WOKWI',
              },
            }
          ),
          MineZone.updateMany(
            {},
            {
              $set: {
                status: 'NORMAL',
                ventilationActive: false,
                fanSpeedPercent: 0,
                buzzerActive: false,
              },
            }
          ),
          SensorReading.deleteMany({}),
          Alert.deleteMany({}),
        ]);
      }

      const [sensors, zones] = await Promise.all([
        Sensor.find().sort({ sensorId: 1 }),
        MineZone.find().sort({ zoneId: 1 }),
      ]);

      emitEvent('settings:update', settings);
      emitEvent('simulation:status', getSimulatorStatus());
      emitEvent('mine:reset', { dataMode: 'HARDWARE', sensors, zones });

      res.json({
        message: 'Switched to Real-Time Hardware / Wokwi Mode. Demo sensor values cleared.',
        settings,
        simulator: getSimulatorStatus(),
        sensors,
        zones,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
