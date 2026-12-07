const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    badgeText: { type: String, default: 'CUSTOM ROLE', trim: true },
    description: { type: String, default: '', trim: true },
    isSystem: { type: Boolean, default: false },
    isSuperAdmin: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    defaultZoneScope: {
      type: String,
      enum: ['ALL', 'ASSIGNED'],
      default: 'ALL',
    },
    permissions: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Role', roleSchema);
