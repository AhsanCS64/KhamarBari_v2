import mongoose from 'mongoose'

const item = new mongoose.Schema({
  product: { type: String, required: true },
  cropKey: String,
  cropName: String,
  unit: { type: String, required: true },
  quantity: { type: Number, required: true },
  assigned: { type: Number, min: 0, default: 0 },
  unitPrice: { type: Number, required: true },
})
const pin = new mongoose.Schema({ lat: Number, lng: Number }, { _id: false })
const delivery = new mongoose.Schema({
  pickup: pin, dropoff: pin, driver: String, phone: String, vehicle: String, minutes: Number,
  dispatchedAt: Date, arrivedAt: Date, deliveredAt: Date,
  lastPosition: pin, positionAt: Date, revision: Number,
}, { _id: false })

const schema = new mongoose.Schema({
  farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm', required: true },
  branchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true },
  reference: { type: String, required: true },
  buyer: { type: String, required: true },
  buyerContact: String,
  deliveryLocation: String,
  delivery,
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
    product: String, cropKey: String, previous: Number, assigned: Number,
    productionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Production' },
  }],
}, { timestamps: true })
schema.index({ farmId: 1, branchId: 1, status: 1, readyBy: 1, _id: 1 })
schema.index({ farmId: 1, 'history.productionId': 1 })
export const BuyerOrder = mongoose.model('BuyerOrder', schema)
