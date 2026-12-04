const mongoose = require('mongoose');

const deviceSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    zoneId: { type: String, required: true },
    hardwareType: { type: String, default: 'ESP32-WROOM-32' },
    firmwareVersion: { type: String, default: '1.0.0-sim' },
    mode: {
      type: String,
      enum: ['SIMULATION', 'HARDWARE'],
      default: 'HARDWARE',
    },
    status: {
      type: String,
      enum: ['ONLINE', 'OFFLINE', 'PROVISIONED'],
      default: 'PROVISIONED',
    },
    apiKeyHash: { type: String, required: true },
    lastCommunication: { type: Date, default: null },
    ipAddress: { type: String, default: '0.0.0.0' },
    supportedSensors: [{ type: String }],
    registeredBy: { type: String, default: 'System Seed' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Device', deviceSchema);
