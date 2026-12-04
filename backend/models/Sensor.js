const mongoose = require('mongoose');

const sensorSchema = new mongoose.Schema(
  {
    sensorId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['METHANE', 'CO', 'TEMPERATURE', 'HUMIDITY', 'DUST', 'AIR_QUALITY'],
      required: true,
    },
    hardwareModel: {
      type: String,
      enum: ['MQ-4', 'MQ-7', 'DHT22', 'PMS5003', 'MQ-135'],
      required: true,
    },
    zoneId: { type: String, required: true, index: true },
    unit: { type: String, required: true },
    rawUnit: { type: String, default: 'ADC (12-bit)' },
    latestValue: { type: Number, default: 0 },
    latestRawAdc: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['NORMAL', 'WARNING', 'CRITICAL', 'OFFLINE', 'MALFUNCTION'],
      default: 'NORMAL',
    },
    connectionStatus: {
      type: String,
      enum: ['ONLINE', 'OFFLINE', 'INTERMITTENT'],
      default: 'ONLINE',
    },
    sourceMode: {
      type: String,
      enum: ['SIMULATION', 'HARDWARE'],
      default: 'SIMULATION',
    },
    deviceId: { type: String, default: 'SIM-NODE' },
    calibration: {
      slope: { type: Number, default: 1 },
      intercept: { type: Number, default: 0 },
      baselineAdc: { type: Number, default: 400 },
      isCalibrated: { type: Boolean, default: true },
      note: {
        type: String,
        default: 'Demo calibration curve for simulation/testing only; not field-certified.',
      },
    },
    thresholds: {
      warning: { type: Number, required: true },
      critical: { type: Number, required: true },
      note: {
        type: String,
        default: 'Configurable demonstration threshold only — not a statutory regulatory limit.',
      },
    },
    location: {
      label: { type: String, required: true },
      coordinates: {
        x: { type: Number, default: 0 },
        y: { type: Number, default: 0 },
        z: { type: Number, default: 0 },
      },
    },
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Sensor', sensorSchema);
