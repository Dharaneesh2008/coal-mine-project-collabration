const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    auditId: { type: String, required: true, unique: true },
    userId: { type: String, default: 'ANONYMOUS', index: true },
    username: { type: String, required: true, trim: true },
    role: { type: String, default: 'Unknown', trim: true },
    action: { type: String, required: true, index: true },
    module: { type: String, required: true, index: true },
    recordId: { type: String, default: null },
    status: {
      type: String,
      enum: ['SUCCESS', 'FAILURE'],
      default: 'SUCCESS',
      index: true,
    },
    details: { type: String, default: '' },
    ipAddress: { type: String, default: '' },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ module: 1, action: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
