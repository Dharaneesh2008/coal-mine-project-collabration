const mongoose = require('mongoose');

const rfidEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  workerId: { type: String, required: true },
  workerName: { type: String, required: true },
  rfidUid: { type: String, required: true },
  zoneId: { type: String, required: true },
  checkpointName: { type: String, required: true },
  action: {
    type: String,
    enum: ['ENTRY', 'EXIT', 'CHECKPOINT'],
    required: true,
  },
  sourceType: {
    type: String,
    enum: ['SIMULATION', 'HARDWARE'],
    default: 'SIMULATION',
  },
  note: {
    type: String,
    default: 'Discrete RFID checkpoint scan (last known checkpoint, not continuous tracking).',
  },
  timestamp: { type: Date, default: Date.now },
});

rfidEventSchema.index({ timestamp: -1 });
rfidEventSchema.index({ workerId: 1, timestamp: -1 });
rfidEventSchema.index({ zoneId: 1, timestamp: -1 });

module.exports = mongoose.model('RfidEvent', rfidEventSchema);
