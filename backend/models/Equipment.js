const mongoose = require('mongoose');

const equipmentSchema = new mongoose.Schema(
  {
    equipmentId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['CONTINUOUS_MINER', 'MINING_VEHICLE', 'CONVEYOR_BELT', 'CONTROL_PANEL', 'PUMP_STATION', 'ROOF_BOLTER'],
      default: 'MINING_VEHICLE',
    },
    zoneId: { type: String, required: true, index: true },
    operatingMode: { type: String, default: 'OPERATIONAL' },
    isOn: { type: Boolean, default: true },
    fault: { type: Boolean, default: false },
    createdBy: { type: String, default: 'System Seed' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Equipment', equipmentSchema);
