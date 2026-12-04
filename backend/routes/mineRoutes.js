const express = require('express');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const Worker = require('../models/Worker');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const RfidEvent = require('../models/RfidEvent');
const SystemSetting = require('../models/SystemSetting');
const { authenticateJWT } = require('../middleware/auth');
const { getSimulatorStatus } = require('../simulator/sensorSimulator');

const router = express.Router();

// GET /api/mine/zones
router.get('/zones', authenticateJWT, async (req, res, next) => {
  try {
    const zones = await MineZone.find().sort({ zoneId: 1 });
    res.json({ zones });
  } catch (err) {
    next(err);
  }
});

// GET /api/mine/status - full overview dashboard summary from MongoDB
router.get('/status', authenticateJWT, async (req, res, next) => {
  try {
    const [zones, sensors, workers, activeAlerts, recentAlerts, recentControls, recentRfid, settings] =
      await Promise.all([
        MineZone.find().sort({ zoneId: 1 }),
        Sensor.find().sort({ sensorId: 1 }),
        Worker.find(),
        Alert.find({ status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } }).sort({ createdAt: -1 }),
        Alert.find().sort({ createdAt: -1 }).limit(10),
        ControlEvent.find().sort({ timestamp: -1 }).limit(10),
        RfidEvent.find().sort({ timestamp: -1 }).limit(10),
        SystemSetting.findOne({ key: 'GLOBAL' }),
      ]);

    const isHardwareMode = settings?.dataMode === 'HARDWARE';
    const activeSensors = isHardwareMode ? sensors.filter((s) => s.connectionStatus === 'ONLINE') : sensors;

    const byCat = (cat) => activeSensors.filter((s) => s.category === cat);
    const avg = (arr) =>
      arr.length ? Number((arr.reduce((sum, s) => sum + (s.latestValue || 0), 0) / arr.length).toFixed(2)) : 0;
    const maxVal = (arr) =>
      arr.length ? Number(Math.max(...arr.map((s) => s.latestValue || 0)).toFixed(2)) : 0;

    const activeWarnings = activeAlerts.filter((a) => a.severity === 'WARNING').length;
    const criticalIncidents = activeAlerts.filter((a) => a.severity === 'CRITICAL').length;

    let mineOperationalStatus = 'NOMINAL';
    if (criticalIncidents > 0 || zones.some((z) => z.status === 'CRITICAL')) {
      mineOperationalStatus = 'CRITICAL';
    } else if (activeWarnings > 0 || zones.some((z) => z.status === 'WARNING')) {
      mineOperationalStatus = 'WARNING';
    }

    const activeFans = zones.filter((z) => z.ventilationActive).length;
    const workersInside = workers.filter((w) => w.isInsideMine).length;
    const onlineSensors = sensors.filter((s) => s.connectionStatus === 'ONLINE').length;

    // Combined activity timeline
    const timeline = [
      ...recentAlerts.slice(0, 5).map((a) => ({
        id: a.alertId,
        type: 'ALERT',
        severity: a.severity,
        title: a.title,
        detail: a.message,
        zoneId: a.zoneId,
        timestamp: a.createdAt,
      })),
      ...recentControls.slice(0, 5).map((c) => ({
        id: c.eventId,
        type: 'CONTROL',
        severity: c.action === 'ACTIVATE' ? 'WARNING' : 'NORMAL',
        title: `${c.targetType} ${c.action} (${c.zoneId})`,
        detail: c.reason,
        zoneId: c.zoneId,
        timestamp: c.timestamp,
      })),
      ...recentRfid.slice(0, 5).map((r) => ({
        id: r.eventId,
        type: 'RFID',
        severity: 'NORMAL',
        title: `RFID ${r.action}: ${r.workerName}`,
        detail: `${r.checkpointName} (${r.zoneId})`,
        zoneId: r.zoneId,
        timestamp: r.timestamp,
      })),
    ]
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, 12);

    const payload = {
      mineOperationalStatus,
      dataMode: settings?.dataMode || 'SIMULATION',
      zones,
    };

    if (req.user.role === 'Super Admin') {
      payload.simulator = getSimulatorStatus();
      payload.kpis = {
        totalWorkers: workers.length,
        workersInside,
        totalSensors: sensors.length,
        onlineSensors,
        activeWarnings,
        criticalIncidents,
        unreadAlertsCount: activeAlerts.length,
        avgTemperature: avg(byCat('TEMPERATURE')),
        peakMethane: maxVal(byCat('METHANE')),
        peakCO: maxVal(byCat('CO')),
        avgDust: avg(byCat('DUST')),
        avgHumidity: avg(byCat('HUMIDITY')),
        activeVentilationZones: activeFans,
        totalZones: zones.length,
      };
      payload.sensors = sensors;
      payload.recentAlerts = recentAlerts;
      payload.recentRfid = recentRfid;
      payload.recentControls = recentControls;
      payload.timeline = timeline;
    } else if (req.user.role === 'Mine Administrator') {
      payload.kpis = {
        totalWorkers: workers.length,
        workersInside,
        totalSensors: sensors.length,
        onlineSensors,
        activeVentilationZones: activeFans,
        totalZones: zones.length,
      };
      payload.recentControls = recentControls;
    } else if (req.user.role === 'Safety Officer') {
      payload.kpis = {
        totalSensors: sensors.length,
        onlineSensors,
        activeWarnings,
        criticalIncidents,
        unreadAlertsCount: activeAlerts.length,
        avgTemperature: avg(byCat('TEMPERATURE')),
        peakMethane: maxVal(byCat('METHANE')),
        peakCO: maxVal(byCat('CO')),
        avgDust: avg(byCat('DUST')),
        avgHumidity: avg(byCat('HUMIDITY')),
        activeVentilationZones: activeFans,
        totalZones: zones.length,
      };
      payload.sensors = sensors;
      payload.recentAlerts = recentAlerts;
    } else {
      // Mine Supervisor: shift crew & zone readiness ONLY (no raw sensor arrays, ADC values, or gas compliance telemetry)
      payload.kpis = {
        totalWorkers: workers.length,
        workersInside,
        activeWarnings,
        criticalIncidents,
        unreadAlertsCount: activeAlerts.length,
        activeVentilationZones: activeFans,
        totalZones: zones.length,
      };
      payload.recentRfid = recentRfid;
    }

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
