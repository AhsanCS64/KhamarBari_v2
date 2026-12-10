import mongoose from 'mongoose'

const cropFieldSchema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
  name: { type: String, required: true },
  nameKey: { type: String, required: true },
  areaAcres: { type: Number, required: true },
  location: { type: String, default: '' },
  notes: { type: String, default: '' },
  archived: { type: Boolean, default: false },
}, { timestamps: true })

cropFieldSchema.index({ farmId: 1, branchId: 1, nameKey: 1 }, { unique: true })
cropFieldSchema.index({ farmId: 1, archived: 1, name: 1, _id: 1 })

export const CropField = mongoose.model('CropField', cropFieldSchema)
