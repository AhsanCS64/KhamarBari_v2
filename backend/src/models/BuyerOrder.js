import mongoose from 'mongoose'

const item = new mongoose.Schema({
  product: { type: String, required: true },
  cropKey: String,
  cropName: String,
  unit: { type: String, required: true },
  quantity: { type: Number, required: true },
  unitPrice: { type: Number, required: true },
})
const schema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  reference: { type: String, required: true },
  buyer: { type: String, required: true },
  buyerContact: String,
  deliveryLocation: String,
  orderDate: { type: String, required: true },
  deliveryDate: { type: String, required: true },
  readyBy: { type: String, required: true },
  notes: String,
  status: { type: String, required: true, default: 'draft' },
  readyOn: String,
  items: { type: [item], required: true },
  history: [{
    _id: false, action: String, actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: String, at: { type: Date, default: Date.now },
  }],
}, { timestamps: true })
schema.index({ farmId: 1, branchId: 1, status: 1, readyBy: 1, _id: 1 })
export const BuyerOrder = mongoose.model('BuyerOrder', schema)
