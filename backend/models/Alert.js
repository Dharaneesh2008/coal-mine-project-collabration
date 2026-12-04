const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema(
  {
    alertId: { type: String, required: true, unique: true },
    category: {
      type: String,
      enum: [
        'METHANE_WARNING',
        'CO_WARNING',
        'HIGH_TEMPERATURE',
        'HIGH_DUST',
        'SENSOR_MALFUNCTION',
        'COMMUNICATION_FAILURE',
      ],
      required: true,
    },
    severity: {
      type: String,
      enum: ['NORMAL', 'WARNING', 'CRITICAL'],
      required: true,
    },
    sensorId: { type: String, required: true },
    zoneId: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    triggerValue: { type: Number, default: null },
    unit: { type: String, default: '' },
    thresholdUsed: { type: Number, default: null },
    recommendedResponse: { type: String, required: true },
    status: {
      type: String,
      enum: ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED'],
      default: 'ACTIVE',
    },
    acknowledgedBy: { type: String, default: null },
    acknowledgedAt: { type: Date, default: null },
    resolvedBy: { type: String, default: null },
    resolvedAt: { type: Date, default: null },
    autoActionTaken: { type: String, default: 'None' },
    sourceType: {
      type: String,
      enum: ['SIMULATION', 'HARDWARE'],
      default: 'SIMULATION',
    },
  },
  { timestamps: true }
);

alertSchema.index({ status: 1, createdAt: -1 });
alertSchema.index({ zoneId: 1, createdAt: -1 });
alertSchema.index({ severity: 1, createdAt: -1 });

module.exports = mongoose.model('Alert', alertSchema);
