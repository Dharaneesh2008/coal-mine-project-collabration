const express = require('express');
const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const MineZone = require('../models/MineZone');
const Equipment = require('../models/Equipment');
const Worker = require('../models/Worker');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const RfidEvent = require('../models/RfidEvent');
const { authenticateJWT, authorizeAnyPermission, applyZoneFilter } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');

const router = express.Router();

function buildDateFilter(from, to, period) {
  if (period && !['daily', 'weekly', 'monthly'].includes(period)) {
    const err = new Error(`Invalid period "${period}". Expected daily, weekly, or monthly.`);
    err.status = 400;
    throw err;
  }
  const now = new Date();
  let start = null;
  if (from) {
    start = new Date(from);
    if (Number.isNaN(start.getTime())) {
      const err = new Error('Invalid "from" date filter.');
      err.status = 400;
      throw err;
    }
  }
  const end = to ? new Date(to) : now;
  if (Number.isNaN(end.getTime())) {
    const err = new Error('Invalid "to" date filter.');
    err.status = 400;
    throw err;
  }

  if (!start) {
    if (period === 'daily') start = new Date(now.getTime() - 24 * 3600 * 1000);
    else if (period === 'weekly') start = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    else if (period === 'monthly') start = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    else start = new Date(now.getTime() - 24 * 3600 * 1000);
  }
  if (start > end) {
    const err = new Error('"from" date cannot be after "to" date.');
    err.status = 400;
    throw err;
  }
  return { $gte: start, $lte: end };
}

// GET /api/reports/summary - analytics & zone-scoped trends (requires analytics:view OR reports:view)
router.get(
  '/summary',
  authenticateJWT,
  authorizeAnyPermission([['analytics', 'view'], ['reports', 'view']]),
  async (req, res, next) => {
    try {
      const { from, to, period = 'daily', zoneId } = req.query;
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }

      const range = buildDateFilter(from, to, period);
      const zoneClause = scoped.filter.zoneId ? { zoneId: scoped.filter.zoneId } : {};

      const readingMatch = { timestamp: range, ...zoneClause };
      const alertMatch = { createdAt: range, ...zoneClause };
      const controlMatch = { timestamp: range, ...zoneClause };
      const rfidMatch = { timestamp: range, ...zoneClause };

      const [
        categoryTrends,
        hazardFrequency,
        zoneHazards,
        ventilationHistory,
        workerActivity,
        recentReadings,
        sensorsList,
        zonesList,
        machineryList,
        workersList,
      ] = await Promise.all([
        SensorReading.aggregate([
          { $match: readingMatch },
          {
            $group: {
              _id: {
                category: '$category',
                bucket: {
                  $dateToString: { format: '%Y-%m-%d %H:%M', date: '$timestamp' },
                },
              },
              avgValue: { $avg: '$value' },
              maxValue: { $max: '$value' },
              minValue: { $min: '$value' },
            },
          },
          { $sort: { '_id.bucket': 1 } },
        ]),
        Alert.aggregate([
          { $match: alertMatch },
          { $group: { _id: { category: '$category', severity: '$severity' }, count: { $sum: 1 } } },
        ]),
        Alert.aggregate([
          { $match: alertMatch },
          { $group: { _id: '$zoneId', total: { $sum: 1 }, critical: { $sum: { $cond: [{ $eq: ['$severity', 'CRITICAL'] }, 1, 0] } }, warning: { $sum: { $cond: [{ $eq: ['$severity', 'WARNING'] }, 1, 0] } } } },
          { $sort: { _id: 1 } },
        ]),
        ControlEvent.find({ ...controlMatch, targetType: 'VENTILATION_FAN' }).sort({ timestamp: -1 }).limit(50),
        RfidEvent.aggregate([
          { $match: rfidMatch },
          { $group: { _id: { zoneId: '$zoneId', action: '$action' }, count: { $sum: 1 } } },
        ]),
        SensorReading.find(readingMatch).sort({ timestamp: -1 }).limit(120),
        Sensor.find(zoneClause),
        MineZone.find(zoneClause),
        Equipment.find(zoneClause),
        Worker.find(
          scoped.filter.zoneId
            ? { $or: [{ currentZoneId: scoped.filter.zoneId }, { assignedZoneId: scoped.filter.zoneId }] }
            : {}
        ),
      ]);

      const onlineSensors = sensorsList.filter((s) => s.connectionStatus === 'ONLINE' && s.deviceId !== 'AWAITING-WOKWI').length;
      const totalEquipment = machineryList.length + zonesList.length;
      const activeEquipment =
        machineryList.filter((m) => m.isOn && !m.fault).length +
        zonesList.filter((z) => z.ventilationActive || z.fanSpeedPercent > 0).length;
      const insideWorkers = workersList.filter((w) => w.isInsideMine).length;

      const operationalMetrics = {
        sensorAvailabilityPct: sensorsList.length ? Math.round((onlineSensors / sensorsList.length) * 100) : 100,
        onlineSensors,
        totalSensors: sensorsList.length,
        equipmentUtilizationPct: totalEquipment ? Math.round((activeEquipment / totalEquipment) * 100) : 100,
        activeEquipment,
        totalEquipment,
        workerAttendancePct: workersList.length ? Math.round((insideWorkers / workersList.length) * 100) : 0,
        insideWorkers,
        totalWorkers: workersList.length,
      };

      res.json({
        period,
        range: { from: range.$gte, to: range.$lte },
        categoryTrends,
        hazardFrequency,
        zoneHazards,
        ventilationHistory,
        workerActivity,
        sampleCount: recentReadings.length,
        operationalMetrics,
      });
    } catch (err) {
      next(err);
    }
  }
);

// GET /api/reports/export - CSV export (requires reports:export OR analytics:export)
router.get(
  '/export',
  authenticateJWT,
  authorizeAnyPermission([['reports', 'export'], ['analytics', 'export']]),
  async (req, res, next) => {
    try {
      const { type = 'readings', from, to, zoneId } = req.query;
      if (!['readings', 'alerts'].includes(type)) {
        return res.status(400).json({ error: `Invalid export type "${type}". Expected readings or alerts.` });
      }
      const scoped = applyZoneFilter(req, {}, zoneId, 'zoneId');
      if (!scoped.allowed) {
        return res.status(403).json({ error: `Zone access denied for ${zoneId}.` });
      }

      const range = buildDateFilter(from, to, 'weekly');
      const zoneClause = scoped.filter.zoneId ? { zoneId: scoped.filter.zoneId } : {};

      let csv = '';
      if (type === 'alerts') {
        const rows = await Alert.find({ createdAt: range, ...zoneClause }).sort({ createdAt: -1 }).limit(1000);
        csv = 'alertId,createdAt,zoneId,sensorId,category,severity,triggerValue,unit,status,autoActionTaken\n';
        for (const r of rows) {
          csv += `"${r.alertId}","${r.createdAt.toISOString()}","${r.zoneId}","${r.sensorId}","${r.category}","${r.severity}","${r.triggerValue ?? ''}","${r.unit}","${r.status}","${String(r.autoActionTaken).replace(/"/g, '""')}"\n`;
        }
      } else {
        const rows = await SensorReading.find({ timestamp: range, ...zoneClause }).sort({ timestamp: -1 }).limit(2000);
        csv = 'timestamp,sensorId,zoneId,category,value,rawAdc,unit,status,sourceType,deviceId\n';
        for (const r of rows) {
          csv += `"${r.timestamp.toISOString()}","${r.sensorId}","${r.zoneId}","${r.category}",${r.value},${r.rawAdc},"${r.unit}","${r.status}","${r.sourceType}","${r.deviceId}"\n`;
        }
      }

      await logAudit(req, {
        action: 'REPORT_EXPORT',
        module: 'reports',
        recordId: `${type}:${zoneId || 'ALL'}`,
        status: 'SUCCESS',
        details: `Exported ${type} CSV report (zone=${zoneId || 'ALL'})`,
      });

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="minetwin-${type}-report.csv"`);
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
