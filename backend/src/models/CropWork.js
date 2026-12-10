import mongoose from 'mongoose'

export const CROP_WORK_TYPES = ['irrigation', 'fertilizing', 'weeding', 'inspection', 'other']

const cropWorkSchema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  cycleId: { type: mongoose.Schema.Types.ObjectId, ref: 'CropCycle', required: true },
  type: { type: String, enum: CROP_WORK_TYPES, required: true },
  date: { type: String, required: true },
  notes: { type: String, default: '' },
}, { timestamps: true })

cropWorkSchema.index({ farmId: 1, cycleId: 1, date: -1, _id: -1 })

export const CropWork = mongoose.model('CropWork', cropWorkSchema)
