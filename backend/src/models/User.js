import mongoose from 'mongoose'
import { servicesFor, STAFF_ROLES } from '../utils/access.js'

const userSchema = new mongoose.Schema(
  {
    farmId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Farm',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    contact: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^01[3-9]\d{8}$/,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
    },
    avatar: { type: String, default: null },
    roleTitle: { type: String, trim: true, default: '' },
    bio: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required() { return this.status === 'active' } },
    setupTokenHash: { type: String, default: null, select: false },
    setupExpiresAt: { type: Date, default: null, select: false },
    authVersion: { type: Number, default: 0 },
    accessHistory: [{
      _id: false,
      actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      action: String,
      role: String,
      branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' },
      at: { type: Date, default: Date.now },
    }],
    role: {
      type: String,
      enum: ['owner', 'admin', ...STAFF_ROLES],
      default: 'owner',
      index: true,
    },
    branchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Branch',
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'pending'],
      default: 'active',
    },
  },
  { timestamps: true }
)

userSchema.index({ farmId: 1, role: 1 })
userSchema.index({ setupTokenHash: 1 }, { unique: true, partialFilterExpression: { setupTokenHash: { $type: 'string' } } })

userSchema.methods.toPublic = function () {
  return {
    id: this._id,
    farmId: this.farmId,
    name: this.name,
    contact: this.contact,
    email: this.email,
    avatar: this.avatar,
    roleTitle: this.roleTitle,
    bio: this.bio,
    role: this.role,
    permissions: servicesFor(this.role),
    branchId: this.branchId,
    status: this.status,
    createdAt: this.createdAt,
  }
}

export const User = mongoose.model('User', userSchema)