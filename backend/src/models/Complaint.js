import mongoose from 'mongoose'

const eventSchema = new mongoose.Schema({
  action: String,
  note: String,
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actorName: String,
  at: { type: Date, default: Date.now },
}, { _id: false })

const schema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  submitterName: { type: String, required: true },
  category: { type: String, required: true },
  incidentDate: { type: String, required: true },
  description: { type: String, required: true },
  privateToOwner: { type: Boolean, default: false },
  hasAttachment: { type: Boolean, default: false },
  attachment: { type: String, select: false },
  status: { type: String, required: true },
  history: [eventSchema],
}, { timestamps: true })

schema.index({ farmId: 1, branchId: 1, createdAt: -1 })
schema.index({ farmId: 1, submittedBy: 1, createdAt: -1 })
export const Complaint = mongoose.model('Complaint', schema)
