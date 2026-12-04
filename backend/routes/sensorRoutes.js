const express = require('express');
const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const MineZone = require('../models/MineZone');
const SystemSetting = require('../models/SystemSetting');
const { authenticateJWT, authorizeRoles, authenticateDeviceOrAdmin } = require('../middleware/auth');
const { ingestSensorReading, ingestEsp32Payload } = require('../services/ingestionService');

const router = express.Router();

// GET /api/sensors - list all sensors (Super Admin & Safety Officer only)
router.get('/', authenticateJWT, authorizeRoles('Super Admin', 'Safety Officer'), async (req, res, next) => {
  try {
    const { zoneId, category, status, search } = req.query;
    const filter = {};
    if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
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
});

// GET /api/sensors/latest - latest reading summary (Super Admin & Safety Officer only)
router.get('/latest', authenticateJWT, authorizeRoles('Super Admin', 'Safety Officer'), async (req, res, next) => {
  try {
    const sensors = await Sensor.find().sort({ sensorId: 1 });
    res.json({ sensors, timestamp: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

// GET /api/sensors/device-state - snapshot for external simulator bench / Wokwi console
router.get('/device-state', authenticateDeviceOrAdmin, async (req, res, next) => {
  try {
    const [sensors, zones, settings] = await Promise.all([
      Sensor.find().sort({ sensorId: 1 }),
      MineZone.find().sort({ zoneId: 1 }),
      SystemSetting.findOne({ key: 'GLOBAL' }),
    ]);
    res.json({
      sensors,
      zones,
      dataMode: settings?.dataMode || 'SIMULATION',
      simulationRunning: Boolean(settings?.simulationRunning),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/sensors/history - paginated historical readings (Super Admin & Safety Officer only)
router.get('/history', authenticateJWT, authorizeRoles('Super Admin', 'Safety Officer'), async (req, res, next) => {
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

    const filter = {};
    if (sensorId && sensorId !== 'ALL') filter.sensorId = sensorId;
    if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
    if (category && category !== 'ALL') filter.category = category;
    if (sourceType && sourceType !== 'ALL') filter.sourceType = sourceType;
    if (status && status !== 'ALL') filter.status = status;
    if (search) {
      const regex = new RegExp(String(search).trim(), 'i');
      filter.$or = [{ sensorId: regex }, { zoneId: regex }, { deviceId: regex }];
    }

    if (from || to) {
      filter.timestamp = {};
      if (from) filter.timestamp.$gte = new Date(from);
      if (to) filter.timestamp.$lte = new Date(to);
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(500, Math.max(1, Number(limit)));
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
});

// POST /api/sensors/data - common ingestion endpoint for BOTH ESP32/Wokwi hardware and manual tests
router.post('/data', authenticateDeviceOrAdmin, async (req, res, next) => {
  try {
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

    // Return live actuator commands back to Wokwi ESP32
    const zones = await MineZone.find().sort({ zoneId: 1 });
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
        zoneStatus: hasCritical ? 'CRITICAL' : hasWarning ? 'WARNING' : 'NORMAL',
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/sensors/:id - single sensor details + history (Super Admin & Safety Officer only)
router.get('/:id', authenticateJWT, authorizeRoles('Super Admin', 'Safety Officer'), async (req, res, next) => {
  try {
    const sensor = await Sensor.findOne({ sensorId: req.params.id });
    if (!sensor) {
      return res.status(404).json({ error: `Sensor ${req.params.id} not found.` });
    }
    const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 40));
    const history = await SensorReading.find({ sensorId: sensor.sensorId })
      .sort({ timestamp: -1 })
      .limit(limit);

    res.json({ sensor, history: history.reverse() });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
