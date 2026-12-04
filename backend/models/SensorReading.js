const mongoose = require('mongoose');

const sensorReadingSchema = new mongoose.Schema({
  sensorId: { type: String, required: true },
  zoneId: { type: String, required: true },
  category: {
    type: String,
    enum: ['METHANE', 'CO', 'TEMPERATURE', 'HUMIDITY', 'DUST', 'AIR_QUALITY'],
    required: true,
  },
  deviceId: { type: String, default: 'SIM-NODE' },
  sourceType: {
    type: String,
    enum: ['SIMULATION', 'HARDWARE'],
    required: true,
    default: 'SIMULATION',
  },
  value: { type: Number, required: true },
  rawAdc: { type: Number, required: true },
  unit: { type: String, required: true },
  status: {
    type: String,
    enum: ['NORMAL', 'WARNING', 'CRITICAL', 'OFFLINE', 'MALFUNCTION'],
    default: 'NORMAL',
  },
  calibrationMeta: {
    slope: { type: Number, default: 1 },
    intercept: { type: Number, default: 0 },
    isCalibrated: { type: Boolean, default: true },
    disclaimer: {
      type: String,
      default: 'Demo calibrated engineering unit (not certified field measurement)',
    },
  },
  timestamp: { type: Date, default: Date.now },
});

sensorReadingSchema.index({ sensorId: 1, timestamp: -1 });
sensorReadingSchema.index({ zoneId: 1, timestamp: -1 });
sensorReadingSchema.index({ category: 1, timestamp: -1 });
sensorReadingSchema.index({ timestamp: -1 });

module.exports = mongoose.model('SensorReading', sensorReadingSchema);
