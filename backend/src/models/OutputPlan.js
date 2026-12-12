import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  product: { type: String, required: true },
  date: { type: String, required: true },
  quantity: { type: Number, required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true })
schema.index({ farmId: 1, branchId: 1, product: 1, date: 1 }, { unique: true })
export const OutputPlan = mongoose.model('OutputPlan', schema)
