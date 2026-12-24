const express = require('express');
const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const MineZone = require('../models/MineZone');
const SystemSetting = require('../models/SystemSetting');
const {
  authenticateJWT,
  authorizeAnyPermission,
  authorizePermission,
  authenticateDeviceOrAdmin,
  applyZoneFilter,
  canAccessZone,
} = require('../middleware/auth');
const { ingestSensorReading, ingestEsp32Payload } = require('../services/ingestionService');
const { can } = require('../utils/rbacConfig');
const { logAudit } = require('../services/auditService');
const { emitEvent } = require('../sockets/socketManager');

const router = express.Router();

// GET /api/sensors - list sensors (zone-filtered if role is zone-scoped)
router.get(
  '/',
  authenticateJWT,
  authorizeAnyPermission([['sensors', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
    try {
      const { zoneId, category, status, search } = req.query;
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = scoped.filter;
      if (category && category !== 'ALL') filter.category = category;
      if (status && status !== 'ALL') filter.status = status;
      if (search) {
        const regex = new RegExp(String(search).trim(), 'i');
        filter.$or = [{ sensorId: regex }, { name: regex }, { hardwareModel: regex }, { 'location.label': regex }];
      }

      const sensors = await Sensor.find(filter).sort({ sensorId: 1 });
      res.json({ sensors, count: sensors.length });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/sensors/latest
router.get(
  '/latest',
  authenticateJWT,
  authorizeAnyPermission([['sensors', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
    try {
      const scoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
      }
      const sensors = await Sensor.find(scoped.filter).sort({ sensorId: 1 });
      res.json({ sensors, timestamp: new Date().toISOString() });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/sensors/device-state - snapshot for external simulator bench / Wokwi console
router.get('/device-state', authenticateDeviceOrAdmin, async (req, res, next) => {
  try {
    if (req.user && !can(req, 'sensors', 'view') && !can(req, 'integrations', 'view')) {
      return res.status(403).json({ error: 'Permission denied to read device telemetry snapshot.' });
    }
    const zoneFilter = req.device && req.device.zoneId && req.device.zoneId !== 'ALL' ? { zoneId: req.device.zoneId } : {};
    const [sensors, zones, settings] = await Promise.all([
      Sensor.find(zoneFilter).sort({ sensorId: 1 }),
      MineZone.find(zoneFilter).sort({ zoneId: 1 }),
      SystemSetting.findOne({ key: 'GLOBAL' }),
    ]);
    res.json({
      sensors,
      zones,
      dataMode: settings?.dataMode || 'SIMULATION',
      simulationRunning: Boolean(settings?.simulationRunning),
      hardwareCommandLock: settings?.hardwareCommandLock ?? true,
      hardwareLocked: (settings?.dataMode || 'SIMULATION') === 'HARDWARE' && settings?.hardwareCommandLock !== false,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/sensors/history - paginated historical readings
router.get(
  '/history',
  authenticateJWT,
  authorizeAnyPermission([['sensors', 'view'], ['analytics', 'view']]),
  async (req, res, next) => {
    try {
      const {
        sensorId,
        zoneId,
        category,
        sourceType,
        status,
        from,
        to,
        search,
        sort = 'desc',
        page = 1,
        limit = 50,
      } = req.query;

      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }
      const filter = scoped.filter;
      if (sensorId && sensorId !== 'ALL') filter.sensorId = sensorId;
      if (category && category !== 'ALL') filter.category = category;
      if (sourceType && sourceType !== 'ALL') filter.sourceType = sourceType;
      if (status && status !== 'ALL') filter.status = status;
      if (search) {
        const regex = new RegExp(String(search).trim(), 'i');
        filter.$or = [{ sensorId: regex }, { zoneId: regex }, { deviceId: regex }];
      }

      if (from || to) {
        filter.timestamp = {};
        if (from) {
          const fromDate = new Date(from);
          if (Number.isNaN(fromDate.getTime())) {
            return res.status(400).json({ error: 'Invalid "from" date filter.' });
          }
          filter.timestamp.$gte = fromDate;
        }
        if (to) {
          const toDate = new Date(to);
          if (Number.isNaN(toDate.getTime())) {
            return res.status(400).json({ error: 'Invalid "to" date filter.' });
          }
          filter.timestamp.$lte = toDate;
        }
      }

      const parsedPage = Number(page);
      const parsedLimit = Number(limit);
      if (!Number.isFinite(parsedPage) || parsedPage < 1 || !Number.isFinite(parsedLimit) || parsedLimit < 1) {
        return res.status(400).json({ error: 'page and limit must be positive numbers.' });
      }
      const pageNum = Math.max(1, parsedPage);
      const limitNum = Math.min(500, Math.max(1, parsedLimit));
      const skip = (pageNum - 1) * limitNum;
      const sortDir = sort === 'asc' ? 1 : -1;

      const [readings, total] = await Promise.all([
        SensorReading.find(filter).sort({ timestamp: sortDir }).skip(skip).limit(limitNum),
        SensorReading.countDocuments(filter),
      ]);

      res.json({
        readings,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/sensors - register a new sensor node (sensors:create -> Super Admin / IoT Engineer)
router.post('/', authenticateJWT, authorizePermission('sensors', 'create'), async (req, res, next) => {
  try {
    const { sensorId, name, category, hardwareModel, zoneId, unit, warningThreshold, criticalThreshold, locationLabel, calibration } = req.body || {};
    if (!sensorId || !name || !category || !hardwareModel || !zoneId) {
      return res.status(400).json({ error: 'sensorId, name, category, hardwareModel, and zoneId are required.' });
    }
    const normalizedZone = String(zoneId).toUpperCase().trim();
    if (!['METHANE', 'CO', 'TEMPERATURE', 'HUMIDITY', 'DUST', 'AIR_QUALITY'].includes(category)) {
      return res.status(400).json({ error: `Invalid sensor category: ${category}.` });
    }
    const zoneExists = await MineZone.exists({ zoneId: normalizedZone });
    if (!zoneExists) {
      return res.status(400).json({ error: `Invalid zoneId: ${normalizedZone}.` });
    }
    if (!canAccessZone(req, normalizedZone)) {
      return res.status(403).json({ error: `Not authorized for zone ${normalizedZone}.` });
    }

    const warnNum = Number(warningThreshold ?? 100);
    const critNum = Number(criticalThreshold ?? 250);
    const slopeNum = Number(calibration?.slope ?? 1);
    const interceptNum = Number(calibration?.intercept ?? 0);
    const baselineNum = Number(calibration?.baselineAdc ?? 400);
    if (![warnNum, critNum, slopeNum, interceptNum, baselineNum].every(Number.isFinite)) {
      return res.status(400).json({ error: 'Sensor thresholds and calibration values must be finite numbers.' });
    }
    if (warnNum >= critNum) {
      return res.status(400).json({ error: 'warningThreshold must be strictly less than criticalThreshold.' });
    }

    const defaultUnits = {
      METHANE: 'ppm',
      CO: 'ppm',
      TEMPERATURE: '°C',
      HUMIDITY: '%',
      DUST: 'µg/m³',
      AIR_QUALITY: 'AQI',
    };

    const sensor = await Sensor.create({
      sensorId: String(sensorId).toUpperCase().trim(),
      name: String(name).trim(),
      category,
      hardwareModel,
      zoneId: String(zoneId).toUpperCase().trim(),
      unit: unit || defaultUnits[category] || 'units',
      latestValue: 0,
      latestRawAdc: 0,
      status: 'OFFLINE',
      connectionStatus: 'OFFLINE',
      sourceMode: 'HARDWARE',
      deviceId: 'AWAITING-WOKWI',
      calibration: {
        slope: slopeNum,
        intercept: interceptNum,
        baselineAdc: baselineNum,
        isCalibrated: calibration?.isCalibrated ?? true,
      },
      thresholds: {
        warning: warnNum,
        critical: critNum,
      },
      location: { label: String(locationLabel || `${zoneId} Tunnel Node`).trim() },
      lastUpdated: new Date(),
    });

    await logAudit(req, {
      action: 'SENSOR_CREATE',
      module: 'sensors',
      recordId: sensor.sensorId,
      status: 'SUCCESS',
      details: `Registered sensor ${sensor.sensorId} (${sensor.hardwareModel}) in ${sensor.zoneId}`,
    });

    emitEvent('sensor:update', { sensor });
    res.status(201).json({ sensor });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: `Sensor ID already exists.` });
    }
    next(err);
  }
});

// PUT /api/sensors/:id - configure calibration, thresholds, or metadata (sensors:edit -> Super Admin / IoT Engineer)
router.put('/:id', authenticateJWT, authorizePermission('sensors', 'edit'), async (req, res, next) => {
  try {
    const sensor = await Sensor.findOne({ sensorId: req.params.id });
    if (!sensor) return res.status(404).json({ error: `Sensor ${req.params.id} not found.` });
    if (!canAccessZone(req, sensor.zoneId)) {
      return res.status(403).json({ error: `Zone access denied for ${sensor.zoneId}.` });
    }

    const { name, zoneId, hardwareModel, locationLabel, warningThreshold, criticalThreshold, calibration, connectionStatus, deviceId, status } = req.body || {};
    if (name !== undefined) sensor.name = String(name).trim();
    if (zoneId !== undefined) {
      const normalizedZone = String(zoneId).toUpperCase().trim();
      const zoneExists = await MineZone.exists({ zoneId: normalizedZone });
      if (!zoneExists) {
        return res.status(400).json({ error: `Invalid zoneId: ${normalizedZone}.` });
      }
      if (!canAccessZone(req, normalizedZone)) {
        return res.status(403).json({ error: `Zone access denied for ${normalizedZone}.` });
      }
      sensor.zoneId = normalizedZone;
    }
    if (hardwareModel !== undefined) sensor.hardwareModel = hardwareModel;
    if (locationLabel !== undefined) sensor.location = { ...sensor.location, label: String(locationLabel).trim() };
    if (deviceId !== undefined) sensor.deviceId = String(deviceId).trim();
    if (connectionStatus !== undefined) {
      if (!['ONLINE', 'OFFLINE', 'INTERMITTENT'].includes(connectionStatus)) {
        return res.status(400).json({ error: `Invalid connectionStatus: ${connectionStatus}.` });
      }
      sensor.connectionStatus = connectionStatus;
    }
    if (status !== undefined) {
      if (!['NORMAL', 'WARNING', 'CRITICAL', 'OFFLINE', 'MALFUNCTION'].includes(status)) {
        return res.status(400).json({ error: `Invalid sensor status: ${status}.` });
      }
      sensor.status = status;
    }
    if (warningThreshold !== undefined || criticalThreshold !== undefined) {
      const nextWarn = warningThreshold !== undefined ? Number(warningThreshold) : sensor.thresholds.warning;
      const nextCrit = criticalThreshold !== undefined ? Number(criticalThreshold) : sensor.thresholds.critical;
      if (!Number.isFinite(nextWarn) || !Number.isFinite(nextCrit) || nextWarn >= nextCrit) {
        return res.status(400).json({ error: 'Thresholds must be finite numbers with warning < critical.' });
      }
      sensor.thresholds = {
        ...sensor.thresholds,
        warning: nextWarn,
        critical: nextCrit,
      };
    }
    if (calibration !== undefined) {
      if (!calibration || typeof calibration !== 'object' || Array.isArray(calibration)) {
        return res.status(400).json({ error: 'calibration must be an object.' });
      }
      const nextSlope = calibration.slope !== undefined ? Number(calibration.slope) : sensor.calibration.slope;
      const nextIntercept = calibration.intercept !== undefined ? Number(calibration.intercept) : sensor.calibration.intercept;
      const nextBaseline = calibration.baselineAdc !== undefined ? Number(calibration.baselineAdc) : sensor.calibration.baselineAdc;
      if (![nextSlope, nextIntercept, nextBaseline].every(Number.isFinite)) {
        return res.status(400).json({ error: 'Calibration slope, intercept, and baselineAdc must be finite numbers.' });
      }
      sensor.calibration = {
        ...sensor.calibration,
        slope: nextSlope,
        intercept: nextIntercept,
        baselineAdc: nextBaseline,
        isCalibrated: calibration.isCalibrated !== undefined ? Boolean(calibration.isCalibrated) : sensor.calibration.isCalibrated,
      };
    }

    await sensor.save();

    await logAudit(req, {
      action: calibration ? 'SENSOR_CALIBRATE' : 'SENSOR_UPDATE',
      module: 'sensors',
      recordId: sensor.sensorId,
      status: 'SUCCESS',
      details: `Updated configuration/calibration for ${sensor.sensorId} (${sensor.zoneId})`,
    });

    emitEvent('sensor:update', { sensor });
    res.json({ sensor });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/sensors/:id - remove custom sensor node (sensors:delete)
router.delete('/:id', authenticateJWT, authorizePermission('sensors', 'delete'), async (req, res, next) => {
  try {
    const sensor = await Sensor.findOneAndDelete({ sensorId: req.params.id });
    if (!sensor) return res.status(404).json({ error: `Sensor ${req.params.id} not found.` });

    await logAudit(req, {
      action: 'SENSOR_DELETE',
      module: 'sensors',
      recordId: sensor.sensorId,
      status: 'SUCCESS',
      details: `Removed sensor node ${sensor.sensorId} from ${sensor.zoneId}`,
    });

    res.json({ message: `Removed sensor ${sensor.sensorId}.`, sensorId: sensor.sensorId });
  } catch (err) {
    next(err);
  }
});

// POST /api/sensors/data - common ingestion endpoint for ESP32/Wokwi hardware and manual tests
router.post('/data', authenticateDeviceOrAdmin, async (req, res, next) => {
  try {
    if (req.user && !can(req, 'integrations', 'manage') && !can(req, 'sensors', 'edit') && !can(req, 'settings', 'manage')) {
      return res.status(403).json({ error: 'Permission denied to manually ingest sensor telemetry.' });
    }

    const payload = req.body;
    const hasMeasurements =
      payload &&
      (payload.sensorId ||
        payload.zoneId ||
        Array.isArray(payload.sensors) ||
        payload.temperature !== undefined ||
        payload.humidity !== undefined ||
        payload.methane !== undefined ||
        payload.methaneRaw !== undefined ||
        payload.carbonMonoxide !== undefined ||
        payload.carbonMonoxideRaw !== undefined ||
        payload.dust !== undefined ||
        payload.airQuality !== undefined);

    if (!hasMeasurements) {
      return res.status(400).json({ error: 'Payload must include sensorId, zoneId, or sensor measurements.' });
    }

    if (req.device && req.device.zoneId && req.device.zoneId !== 'ALL') {
      const targetZone = String(payload.zoneId || '').toUpperCase().trim();
      if (targetZone && targetZone !== req.device.zoneId) {
        return res.status(403).json({ error: `Device ${req.device.deviceId} is restricted to zone ${req.device.zoneId}.` });
      }
      payload.zoneId = req.device.zoneId;
    }

    const sourceType = req.device ? 'HARDWARE' : payload.sourceType || 'HARDWARE';

    let results;
    if (payload.sensorId && (payload.value !== undefined || payload.rawAdc !== undefined)) {
      const result = await ingestSensorReading({
        sensorId: payload.sensorId,
        value: payload.value,
        rawAdc: payload.rawAdc,
        sourceType,
        deviceId: payload.deviceId || req.device?.deviceId || 'ESP32-WOKWI-01',
        timestamp: payload.timestamp,
      });
      results = [result];
    } else {
      results = await ingestEsp32Payload(payload, sourceType);
    }

    if (results.length === 0) {
      return res.status(400).json({ error: 'No matching sensors or measurements found in payload.' });
    }

    const [zones, settings] = await Promise.all([
      MineZone.find().sort({ zoneId: 1 }),
      SystemSetting.findOne({ key: 'GLOBAL' }),
    ]);
    const hardwareLocked = (settings?.dataMode || 'SIMULATION') === 'HARDWARE' && settings?.hardwareCommandLock !== false;
    // Fail-safe: hardwareCommandLock blocks manual downward/shutdown overrides,
    // never silencing an active hazard alarm or stopping required emergency ventilation.
    const fanActive = zones.some((z) => z.ventilationActive);
    const buzzerActive = zones.some((z) => z.buzzerActive);
    const fanSpeedPercent = zones.reduce((max, z) => Math.max(max, z.fanSpeedPercent || 0), 0);
    const hasCritical = zones.some((z) => z.status === 'CRITICAL');
    const hasWarning = zones.some((z) => z.status === 'WARNING');

    res.status(201).json({
      message: `Ingested ${results.length} sensor reading(s) successfully.`,
      sourceType,
      count: results.length,
      controls: {
        fanActive,
        fanSpeedPercent,
        buzzerActive,
        hardwareLocked,
        zoneStatus: hasCritical ? 'CRITICAL' : hasWarning ? 'WARNING' : 'NORMAL',
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/sensors/:id - single sensor details + recent history
router.get(
  '/:id',
  authenticateJWT,
  authorizeAnyPermission([['sensors', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
    try {
      const sensor = await Sensor.findOne({ sensorId: req.params.id });
      if (!sensor) {
        return res.status(404).json({ error: `Sensor ${req.params.id} not found.` });
      }
      if (!canAccessZone(req, sensor.zoneId)) {
        return res.status(403).json({ error: `Zone access denied for ${sensor.zoneId}.` });
      }

      const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 40));
      const history = await SensorReading.find({ sensorId: sensor.sensorId })
        .sort({ timestamp: -1 })
        .limit(limit);

      res.json({ sensor, history: history.reverse() });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
