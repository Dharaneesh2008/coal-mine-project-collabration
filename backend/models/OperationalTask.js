const mongoose = require('mongoose');

const operationalTaskSchema = new mongoose.Schema(
  {
    taskId: { type: String, required: true, unique: true, index: true },
    type: {
      type: String,
      enum: ['MAINTENANCE', 'INSPECTION', 'SHIFT_HANDOVER', 'ESCALATION'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    notes: { type: String, default: '' },
    zoneId: { type: String, default: 'ZONE-A', index: true },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: ['OPEN', 'IN_PROGRESS', 'COMPLETED'],
      default: 'OPEN',
      index: true,
    },
    targetRole: {
      type: String,
      enum: [
        'Super Admin',
        'Mine Manager',
        'Mine Administrator',
        'Safety Officer',
        'Mine Supervisor',
        'Sensor / IoT Engineer',
        'Worker',
        'Auditor / Viewer',
        'ALL',
      ],
      default: 'ALL',
    },
    relatedSensorId: { type: String, default: null },
    relatedAlertId: { type: String, default: null },
    createdBy: { type: String, required: true },
    createdByRole: { type: String, required: true },
    completedBy: { type: String, default: null },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('OperationalTask', operationalTaskSchema);
