const mongoose = require('mongoose');

const controlEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  targetType: {
    type: String,
    enum: ['VENTILATION_FAN', 'ALARM_BUZZER', 'EMERGENCY_RELAY'],
    required: true,
  },
  targetId: { type: String, required: true },
  zoneId: { type: String, required: true },
  action: {
    type: String,
    enum: ['ACTIVATE', 'DEACTIVATE', 'SET_SPEED'],
    required: true,
  },
  value: { type: Number, default: 100 },
  mode: {
    type: String,
    enum: ['SIMULATION', 'HARDWARE'],
    required: true,
    default: 'SIMULATION',
  },
  triggeredBy: { type: String, required: true },
  reason: { type: String, required: true },
  alertId: { type: String, default: null },
  hardwareDispatched: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now },
});

controlEventSchema.index({ timestamp: -1 });
controlEventSchema.index({ zoneId: 1, timestamp: -1 });

module.exports = mongoose.model('ControlEvent', controlEventSchema);
