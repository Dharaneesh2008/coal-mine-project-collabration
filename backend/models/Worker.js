const mongoose = require('mongoose');

const workerSchema = new mongoose.Schema(
  {
    workerId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    rfidUid: { type: String, required: true, unique: true, uppercase: true, trim: true },
    designation: { type: String, required: true, trim: true },
    assignedZoneId: { type: String, required: true },
    currentZoneId: { type: String, default: null },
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
    safetyInstructions: {
      type: [String],
      default: [
        'Carry calibrated self-rescuer unit and Cap Lamp before underground portal entry.',
        'Scan personal RC522 RFID badge at every zone checkpoint transition.',
        'Evacuate immediately to refuge chamber if CH4 >= 1500 ppm or evacuation siren sounds.',
      ],
    },
    trainingRecords: {
      type: [
        {
          title: { type: String, required: true },
          status: { type: String, enum: ['VALID', 'DUE_SOON', 'EXPIRED'], default: 'VALID' },
          completedDate: { type: String, default: '2026-08-15' },
          expiresDate: { type: String, default: '2027-08-15' },
        },
      ],
      default: [
        { title: 'Underground Gas & Self-Rescuer Drill', status: 'VALID', completedDate: '2026-08-15', expiresDate: '2027-08-15' },
        { title: 'DGMS Emergency Evacuation Certification', status: 'VALID', completedDate: '2026-09-02', expiresDate: '2027-09-02' },
        { title: 'RFID Checkpoint & Lockout-Tagout Refresher', status: 'VALID', completedDate: '2026-10-10', expiresDate: '2027-10-10' },
      ],
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

workerSchema.index({ assignedZoneId: 1, isInsideMine: 1 });
workerSchema.index({ currentZoneId: 1, isInsideMine: 1 });

module.exports = mongoose.model('Worker', workerSchema);
