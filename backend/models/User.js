const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      required: true,
      default: 'Auditor / Viewer',
      trim: true,
    },
    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      default: null,
    },
    department: { type: String, default: 'Mine Safety & Operations' },
    badgeId: { type: String, trim: true },
    phone: { type: String, default: '', trim: true },
    assignedZones: {
      type: [String],
      default: ['ALL'],
    },
    linkedWorkerId: {
      type: String,
      default: null,
      trim: true,
    },
    customPermissions: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED'],
      default: 'ACTIVE',
    },
    isActive: { type: Boolean, default: true },
    lastLogin: { type: Date, default: null },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  const effectiveStatus = this.status || (this.isActive ? 'ACTIVE' : 'INACTIVE');
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    roleId: this.roleId,
    department: this.department,
    badgeId: this.badgeId,
    phone: this.phone || '',
    assignedZones: Array.isArray(this.assignedZones) && this.assignedZones.length > 0 ? this.assignedZones : ['ALL'],
    linkedWorkerId: this.linkedWorkerId || null,
    customPermissions: this.customPermissions || null,
    status: effectiveStatus,
    isActive: effectiveStatus === 'ACTIVE' && this.isActive !== false,
    lastLogin: this.lastLogin,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model('User', userSchema);
