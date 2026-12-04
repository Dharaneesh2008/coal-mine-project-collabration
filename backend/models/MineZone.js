const mongoose = require('mongoose');

const mineZoneSchema = new mongoose.Schema(
  {
    zoneId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    sector: { type: String, required: true, trim: true },
    depthMeters: { type: Number, required: true },
    status: {
      type: String,
      enum: ['NORMAL', 'WARNING', 'CRITICAL'],
      default: 'NORMAL',
    },
    ventilationActive: { type: Boolean, default: false },
    fanSpeedPercent: { type: Number, default: 25, min: 0, max: 100 },
    buzzerActive: { type: Boolean, default: false },
    activeWorkersCount: { type: Number, default: 0 },
    coordinates: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
      z: { type: Number, default: 0 },
    },
    description: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MineZone', mineZoneSchema);
