import mongoose from 'mongoose'

export const CROP_STATUSES = ['planned', 'growing', 'completed', 'cancelled']

const cropCycleSchema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
  fieldId: { type: mongoose.Schema.Types.ObjectId, ref: 'CropField', required: true },
  fieldName: { type: String, required: true },
  areaAcres: { type: Number, required: true },
  cropName: { type: String, required: true },
  cropKey: { type: String, required: true },
  variety: { type: String, default: '' },
  status: { type: String, enum: CROP_STATUSES, default: 'planned' },
  plannedPlantingOn: { type: String, default: null },
  plantedOn: { type: String, default: null },
  expectedHarvestOn: { type: String, default: null },
  closedOn: { type: String, default: null },
  targetKg: { type: Number, default: null },
  notes: { type: String, default: '' },
}, { timestamps: true })

cropCycleSchema.index({ farmId: 1, fieldId: 1 }, { unique: true, partialFilterExpression: { status: 'growing' } })
cropCycleSchema.index({ farmId: 1, branchId: 1, status: 1, expectedHarvestOn: 1 })
cropCycleSchema.index({ farmId: 1, fieldId: 1, status: 1 })

export const CropCycle = mongoose.model('CropCycle', cropCycleSchema)
