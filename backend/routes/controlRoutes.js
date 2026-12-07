const express = require('express');
const ControlEvent = require('../models/ControlEvent');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const Alert = require('../models/Alert');
const SystemSetting = require('../models/SystemSetting');
const { stopSimulator, getSimulatorStatus } = require('../simulator/sensorSimulator');
const {
  authenticateJWT,
  authorizeAnyPermission,
  authorizePermission,
  applyZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { hasPermission } = require('../utils/rbacConfig');
const { emitEvent } = require('../sockets/socketManager');
const { makeId, reconcileActiveAlertsWithSensors } = require('../services/hazardEngine');
const { logAudit } = require('../services/auditService');

const router = express.Router();

// GET /api/controls
router.get(
  '/',
  authenticateJWT,
  authorizeAnyPermission([['equipment', 'view'], ['settings', 'view'], ['alerts', 'view']]),
  async (req, res, next) => {
    try {
      const { zoneId, targetType, page = 1, limit = 50 } = req.query;
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = { ...scoped.filter };
      if (targetType && targetType !== 'ALL') filter.targetType = targetType;

      const pageNum = Math.max(1, Number(page));
      const limitNum = Math.min(200, Math.max(1, Number(limit)));

      const [events, total, zones, settings] = await Promise.all([
        ControlEvent.find(filter).sort({ timestamp: -1 }).skip((pageNum - 1) * limitNum).limit(limitNum),
        ControlEvent.countDocuments(filter),
        MineZone.find(scoped.filter).sort({ zoneId: 1 }),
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
  }
);

// POST /api/controls/simulate - ventilation fan (equipment:manage) or evacuation buzzer (equipment:approve OR alerts:approve)
router.post('/simulate', authenticateJWT, async (req, res, next) => {
  try {
    const { zoneId, targetType = 'VENTILATION_FAN', action = 'ACTIVATE', value, reason } = req.body || {};
    if (!zoneId) return res.status(400).json({ error: 'zoneId is required.' });
    if (!canAccessZone(req, zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
    }

    if (targetType === 'ALARM_BUZZER') {
      const canSiren =
        req.isSuperAdmin ||
        hasPermission(req.effectivePermissions, 'equipment', 'approve') ||
        hasPermission(req.effectivePermissions, 'alerts', 'approve');
      if (!canSiren) {
        await logAudit(req, {
          action: 'ACCESS_DENIED',
          module: 'equipment',
          recordId: zoneId,
          status: 'FAILURE',
          details: 'Blocked ALARM_BUZZER evacuation trigger (missing approve permission)',
        });
        return res.status(403).json({
          error: 'Permission denied: triggering evacuation alarms requires Safety approval or Equipment approval.',
        });
      }
    } else {
      const canOperateFan = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'equipment', 'manage');
      if (!canOperateFan) {
        await logAudit(req, {
          action: 'ACCESS_DENIED',
          module: 'equipment',
          recordId: zoneId,
          status: 'FAILURE',
          details: 'Blocked equipment/fan control command (missing equipment:manage)',
        });
        return res.status(403).json({
          error: `Permission denied: role "${req.user.role}" cannot issue equipment control commands (equipment:manage required).`,
        });
      }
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

    await logAudit(req, {
      action: 'EQUIPMENT_CONTROL',
      module: 'equipment',
      recordId: zoneId,
      status: 'SUCCESS',
      details: `${targetType} ${action} (${value ?? ''}) on ${zoneId}`,
    });

    emitEvent('zone:update', zone);
    emitEvent('control:update', { event, zone });

    res.status(201).json({ event, zone });
  } catch (err) {
    next(err);
  }
});

// POST /api/controls/settings - global settings (settings:edit) or auto-safety (alerts:approve)
router.post('/settings', authenticateJWT, async (req, res, next) => {
  try {
    const { dataMode, autoSafetyEnabled, demoThresholds, hardwareCommandLock } = req.body || {};

    const changingGlobalSystem = dataMode !== undefined || hardwareCommandLock !== undefined;
    const changingSafetyEngine = autoSafetyEnabled !== undefined || demoThresholds !== undefined;

    if (changingGlobalSystem && !req.isSuperAdmin && !hasPermission(req.effectivePermissions, 'settings', 'edit')) {
      await logAudit(req, {
        action: 'ACCESS_DENIED',
        module: 'settings',
        status: 'FAILURE',
        details: 'Blocked global system mode / security lock modification (requires settings:edit)',
      });
      return res.status(403).json({ error: 'Permission denied: changing global data mode or security settings requires settings:edit.' });
    }

    if (
      changingSafetyEngine &&
      !req.isSuperAdmin &&
      !hasPermission(req.effectivePermissions, 'settings', 'edit') &&
      !hasPermission(req.effectivePermissions, 'alerts', 'approve')
    ) {
      return res.status(403).json({ error: 'Permission denied: updating Auto-Safety rules requires settings:edit or alerts:approve.' });
    }

    const updates = {};
    if (dataMode === 'SIMULATION' || dataMode === 'HARDWARE') {
      updates.dataMode = dataMode;
      updates.hardwareCommandLock = dataMode === 'HARDWARE' ? hardwareCommandLock ?? true : true;
    }
    if (typeof hardwareCommandLock === 'boolean' && dataMode === undefined) {
      updates.hardwareCommandLock = hardwareCommandLock;
    }
    if (typeof autoSafetyEnabled === 'boolean') updates.autoSafetyEnabled = autoSafetyEnabled;
    if (demoThresholds) updates.demoThresholds = demoThresholds;

    const settings = await SystemSetting.findOneAndUpdate({ key: 'GLOBAL' }, updates, { new: true });
    if (updates.dataMode) {
      await reconcileActiveAlertsWithSensors();
    }

    await logAudit(req, {
      action: 'SYSTEM_SETTINGS_UPDATE',
      module: 'settings',
      recordId: 'GLOBAL',
      status: 'SUCCESS',
      details: `Updated global settings: ${Object.keys(updates).join(', ')}`,
    });

    emitEvent('settings:update', settings);
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

// POST /api/controls/hardware-mode/activate - switch to HARDWARE / clear demo data (integrations:manage OR settings:manage)
router.post(
  '/hardware-mode/activate',
  authenticateJWT,
  authorizeAnyPermission([['integrations', 'manage'], ['settings', 'manage']]),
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

      await logAudit(req, {
        action: 'SYSTEM_HARDWARE_ACTIVATE',
        module: 'integrations',
        recordId: 'HARDWARE_MODE',
        status: 'SUCCESS',
        details: `Activated HARDWARE mode (clearDemoValues=${clearDemoValues})`,
      });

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
