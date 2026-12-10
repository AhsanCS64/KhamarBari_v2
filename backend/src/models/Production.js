import mongoose from 'mongoose'

const productionSchema = new mongoose.Schema(
  {
    farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true, index: true },
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null, index: true },
    type: { type: String, required: true },
    retiredAnimal: { type: Boolean, default: false },
    animalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Animal', default: null },
    enclosureId: { type: mongoose.Schema.Types.ObjectId, ref: 'Enclosure', default: null },
    enclosureName: { type: String, trim: true },
    cropCycleId: { type: mongoose.Schema.Types.ObjectId, ref: 'CropCycle', default: null },
    cropKey: { type: String, default: null },
    cropName: { type: String },
    cropFieldName: { type: String },
    animalName: { type: String, trim: true },
    speciesId: { type: String, trim: true },
    meatType: { type: String, trim: true },
    meatYieldKg: { type: Number, min: 0, default: null },
    harvestedHeads: { type: Number, min: 1, default: null },
    date: { type: String, required: true },
    session: { type: String, default: null },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, required: true },
    quality: { type: String, trim: true },
    recorder: { type: String, trim: true },
    notes: { type: String },
  },
  { timestamps: true }
)
productionSchema.index({ farmId: 1, date: -1, _id: -1 })
productionSchema.index({ farmId: 1, branchId: 1, date: -1, _id: -1 })
productionSchema.index({ farmId: 1, branchId: 1, type: 1, cropKey: 1 })
productionSchema.index({ farmId: 1, cropCycleId: 1, date: -1, _id: -1 },
  { partialFilterExpression: { cropCycleId: { $type: 'objectId' } } })
productionSchema.index({ farmId: 1, createdAt: -1, _id: -1 })

export const Production = mongoose.model('Production', productionSchema)
