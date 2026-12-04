const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'GLOBAL' },
    dataMode: {
      type: String,
      enum: ['SIMULATION', 'HARDWARE'],
      default: 'SIMULATION',
    },
    simulationScenario: {
      type: String,
      enum: [
        'NORMAL',
        'WARNING',
        'CRITICAL',
        'MANUAL',
        'METHANE_WARNING',
        'CO_WARNING',
        'HIGH_TEMP',
        'HIGH_DUST',
        'VENTILATION_FAILURE',
        'MULTI_HAZARD',
      ],
      default: 'NORMAL',
    },
    simulationRunning: { type: Boolean, default: true },
    simulationIntervalMs: { type: Number, default: 3000, min: 1000, max: 60000 },
    autoSafetyEnabled: { type: Boolean, default: true },
    hardwareCommandLock: { type: Boolean, default: true },
    demoThresholds: {
      METHANE: { warning: { type: Number, default: 800 }, critical: { type: Number, default: 1500 }, unit: { type: String, default: 'ppm' } },
      CO: { warning: { type: Number, default: 35 }, critical: { type: Number, default: 100 }, unit: { type: String, default: 'ppm' } },
      TEMPERATURE: { warning: { type: Number, default: 34 }, critical: { type: Number, default: 40 }, unit: { type: String, default: '°C' } },
      HUMIDITY: { warning: { type: Number, default: 80 }, critical: { type: Number, default: 90 }, unit: { type: String, default: '%' } },
      DUST: { warning: { type: Number, default: 120 }, critical: { type: Number, default: 250 }, unit: { type: String, default: 'µg/m³' } },
      AIR_QUALITY: { warning: { type: Number, default: 150 }, critical: { type: Number, default: 250 }, unit: { type: String, default: 'AQI' } },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SystemSetting', systemSettingSchema);
