const mongoose = require('mongoose');

const workerSchema = new mongoose.Schema(
  {
    workerId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    rfidUid: { type: String, required: true, unique: true, uppercase: true, trim: true },
    designation: { type: String, required: true, trim: true },
    assignedZoneId: { type: String, required: true },
    contactPhone: { type: String, required: true, trim: true },
    emergencyContact: { type: String, default: '' },
    status: {
      type: String,
      enum: ['INSIDE_MINE', 'OUTSIDE', 'ON_BREAK', 'EMERGENCY_EVAC'],
      default: 'OUTSIDE',
    },
    isInsideMine: { type: Boolean, default: false },
    lastCheckpoint: { type: String, default: 'Main Portal Gate' },
    lastCheckpointCoords: {
      x: { type: Number, default: 0 },
      y: { type: Number, default: 0 },
      z: { type: Number, default: 0 },
    },
    lastScanTime: { type: Date, default: null },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

workerSchema.index({ assignedZoneId: 1, isInsideMine: 1 });

module.exports = mongoose.model('Worker', workerSchema);
