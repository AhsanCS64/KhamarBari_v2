import mongoose from 'mongoose'

const schema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  submitterName: { type: String, required: true },
  payload: { type: mongoose.Schema.Types.Mixed, required: true },
  status: { type: String, enum: ['pending', 'approved', 'returned'], default: 'pending' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewNote: String,
  reviewedOn: Date,
  productionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Production' },
}, { timestamps: true })
schema.index({ farmId: 1, branchId: 1, status: 1, createdAt: -1 })
export const ProductionSubmission = mongoose.model('ProductionSubmission', schema)
