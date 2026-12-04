const express = require('express');
const SensorReading = require('../models/SensorReading');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const RfidEvent = require('../models/RfidEvent');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

function buildDateFilter(from, to, period) {
  const now = new Date();
  let start = from ? new Date(from) : null;
  const end = to ? new Date(to) : now;

  if (!start) {
    if (period === 'daily') start = new Date(now.getTime() - 24 * 3600 * 1000);
    else if (period === 'weekly') start = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
    else if (period === 'monthly') start = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
    else start = new Date(now.getTime() - 24 * 3600 * 1000);
  }
  return { $gte: start, $lte: end };
}

// GET /api/reports/summary - Super Admin & Safety Officer ONLY
router.get('/summary', authenticateJWT, authorizeRoles('Super Admin', 'Safety Officer'), async (req, res, next) => {
  try {
    const { from, to, period = 'daily', zoneId } = req.query;
    const range = buildDateFilter(from, to, period);

    const readingMatch = { timestamp: range };
    const alertMatch = { createdAt: range };
    const controlMatch = { timestamp: range };
    const rfidMatch = { timestamp: range };

    if (zoneId && zoneId !== 'ALL') {
      readingMatch.zoneId = zoneId;
      alertMatch.zoneId = zoneId;
      controlMatch.zoneId = zoneId;
      rfidMatch.zoneId = zoneId;
    }

    const [
      categoryTrends,
      hazardFrequency,
      zoneHazards,
      ventilationHistory,
      workerActivity,
      recentReadings,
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
    ]);

    res.json({
      period,
      range: { from: range.$gte, to: range.$lte },
      categoryTrends,
      hazardFrequency,
      zoneHazards,
      ventilationHistory,
      workerActivity,
      sampleCount: recentReadings.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/reports/export - CSV export (Super Admin & Safety Officer ONLY)
router.get('/export', authenticateJWT, authorizeRoles('Super Admin', 'Safety Officer'), async (req, res, next) => {
  try {
    const { type = 'readings', from, to, zoneId } = req.query;
    const range = buildDateFilter(from, to, 'weekly');

    let csv = '';
    if (type === 'alerts') {
      const filter = { createdAt: range };
      if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
      const rows = await Alert.find(filter).sort({ createdAt: -1 }).limit(1000);
      csv = 'alertId,createdAt,zoneId,sensorId,category,severity,triggerValue,unit,status,autoActionTaken\n';
      for (const r of rows) {
        csv += `"${r.alertId}","${r.createdAt.toISOString()}","${r.zoneId}","${r.sensorId}","${r.category}","${r.severity}","${r.triggerValue ?? ''}","${r.unit}","${r.status}","${String(r.autoActionTaken).replace(/"/g, '""')}"\n`;
      }
    } else {
      const filter = { timestamp: range };
      if (zoneId && zoneId !== 'ALL') filter.zoneId = zoneId;
      const rows = await SensorReading.find(filter).sort({ timestamp: -1 }).limit(2000);
      csv = 'timestamp,sensorId,zoneId,category,value,rawAdc,unit,status,sourceType,deviceId\n';
      for (const r of rows) {
        csv += `"${r.timestamp.toISOString()}","${r.sensorId}","${r.zoneId}","${r.category}",${r.value},${r.rawAdc},"${r.unit}","${r.status}","${r.sourceType}","${r.deviceId}"\n`;
      }
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="minetwin-${type}-report.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
