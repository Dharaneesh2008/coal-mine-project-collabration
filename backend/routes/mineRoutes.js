const express = require('express');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const Worker = require('../models/Worker');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const RfidEvent = require('../models/RfidEvent');
const SystemSetting = require('../models/SystemSetting');
const User = require('../models/User');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');
const { authenticateJWT, authorizeAnyPermission, applyZoneFilter, applyWorkerZoneFilter } = require('../middleware/auth');
const { getSimulatorStatus } = require('../simulator/sensorSimulator');
const { getDatabaseMode } = require('../config/db');
const { hasPermission } = require('../utils/rbacConfig');

const router = express.Router();

// GET /api/mine/zones - zone-scoped zones list
router.get(
  '/zones',
  authenticateJWT,
  authorizeAnyPermission([['mineZones', 'view'], ['dashboard', 'view'], ['digitalTwin', 'view']]),
  async (req, res, next) => {
  try {
    const scoped = applyZoneFilter(req, {}, req.query.zoneId, 'zoneId');
    if (!scoped.allowed) {
      return res.status(403).json({ error: `Zone access denied for ${req.query.zoneId}.` });
    }
    const zones = await MineZone.find(scoped.filter).sort({ zoneId: 1 });
    res.json({ zones });
  } catch (err) {
    next(err);
  }
});

// GET /api/mine/status - dynamic permission-aware & zone-scoped executive dashboard state
router.get('/status', authenticateJWT, async (req, res, next) => {
  try {
    const zoneScoped = applyZoneFilter(req, {}, null, 'zoneId');
    const workerZoneScoped = applyWorkerZoneFilter(req, {}, null);

    const canSeeSensors = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'sensors', 'view') || hasPermission(req.effectivePermissions, 'digitalTwin', 'view');
    const canSeeWorkers = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'workers', 'view') || hasPermission(req.effectivePermissions, 'digitalTwin', 'view');
    const canSeeAlerts = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'alerts', 'view') || hasPermission(req.effectivePermissions, 'dashboard', 'view');
    const canSeeUsers = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'users', 'view');
    const canSeeRoles = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'roles', 'view');

    const [zones, sensors, workers, activeAlerts, recentAlerts, recentControls, recentRfid, settings] =
      await Promise.all([
        MineZone.find(zoneScoped.filter).sort({ zoneId: 1 }),
        Sensor.find(zoneScoped.filter).sort({ sensorId: 1 }),
        canSeeWorkers ? Worker.find(workerZoneScoped.filter) : Promise.resolve([]),
        Alert.find({ ...zoneScoped.filter, status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } }).sort({ createdAt: -1 }),
        canSeeAlerts ? Alert.find(zoneScoped.filter).sort({ createdAt: -1 }).limit(10) : Promise.resolve([]),
        ControlEvent.find(zoneScoped.filter).sort({ timestamp: -1 }).limit(10),
        canSeeWorkers ? RfidEvent.find(zoneScoped.filter).sort({ timestamp: -1 }).limit(10) : Promise.resolve([]),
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
    const onlineSensors = sensors.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI').length;
    const offlineSensors = sensors.length - onlineSensors;

    const canSeeEquipment = req.isSuperAdmin || hasPermission(req.effectivePermissions, 'equipment', 'view');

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
      ...(canSeeEquipment ? recentControls.slice(0, 5) : []).map((c) => ({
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
      hardwareCommandLock: settings?.hardwareCommandLock ?? true,
      hardwareLocked: (settings?.dataMode || 'SIMULATION') === 'HARDWARE' && settings?.hardwareCommandLock !== false,
      zones,
      kpis: {
        totalZones: zones.length,
        activeVentilationZones: activeFans,
        totalSensors: sensors.length,
        onlineSensors,
        offlineSensors,
        activeWarnings,
        criticalIncidents,
        unreadAlertsCount: activeAlerts.length,
      },
    };

    if (canSeeWorkers) {
      payload.kpis.totalWorkers = workers.length;
      payload.kpis.workersInside = workersInside;
      payload.recentRfid = recentRfid;
    }

    if (canSeeSensors) {
      payload.sensors = sensors;
      payload.kpis.avgTemperature = avg(byCat('TEMPERATURE'));
      payload.kpis.peakMethane = maxVal(byCat('METHANE'));
      payload.kpis.peakCO = maxVal(byCat('CO'));
      payload.kpis.avgDust = avg(byCat('DUST'));
      payload.kpis.avgHumidity = avg(byCat('HUMIDITY'));
    }

    if (canSeeAlerts) {
      payload.recentAlerts = recentAlerts;
    }

    if (req.isSuperAdmin || hasPermission(req.effectivePermissions, 'settings', 'view')) {
      payload.simulator = getSimulatorStatus();
    }

    if (req.isSuperAdmin || hasPermission(req.effectivePermissions, 'equipment', 'view')) {
      payload.recentControls = recentControls;
    }

    payload.timeline = timeline;

    if (req.isSuperAdmin || canSeeUsers || canSeeRoles) {
      const [totalUsers, activeUsers, totalRoles, recentAuditCount] = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ isActive: true, status: { $nin: ['INACTIVE', 'SUSPENDED'] } }),
        Role.countDocuments({ isActive: true }),
        AuditLog.countDocuments(),
      ]);
      payload.rbacSummary = {
        totalUsers,
        activeUsers,
        inactiveUsers: Math.max(0, totalUsers - activeUsers),
        totalRoles,
        recentAuditCount,
        systemHealth: {
          apiStatus: 'HEALTHY',
          databaseMode: getDatabaseMode(),
          uptimeSeconds: Math.round(process.uptime()),
          memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        },
      };
    }

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
