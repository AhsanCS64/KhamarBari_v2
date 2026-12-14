import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { z } from 'zod'
import { BuyerOrder } from '../models/BuyerOrder.js'
import { Branch } from '../models/Branch.js'
import { OutputPlan } from '../models/OutputPlan.js'
import { CropCycle } from '../models/CropCycle.js'
import { Sale } from '../models/Sale.js'
import { checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { objectId, pageQuery } from './recordFilters.js'
import { cropDate, cropKey } from './cropRecords.js'
import { checkStock, cropStock, lockStock, STOCK_UNITS } from './productionStock.js'
import { branchForecast, stockKey } from './orderForecast.js'

const products = Object.keys(STOCK_UNITS)
const transitions = {
  confirm: ['draft', 'confirmed'],
  start: ['confirmed', 'in_production'],
  ready: ['in_production', 'ready'],
  fulfill: ['ready', 'fulfilled'],
}
const lineInput = z.object({
  product: z.enum(products), cropName: z.string().trim().max(100).optional(),
  quantity: z.number().positive().max(1000000000),
  unitPrice: z.number().nonnegative().max(1000000000),
})
const orderInput = z.object({
  branchId: objectId.optional(), buyer: z.string().trim().min(2).max(150),
  buyerContact: z.string().trim().max(100).optional(),
  deliveryLocation: z.string().trim().max(250).optional(),
  orderDate: z.string().date(), readyBy: z.string().date(), deliveryDate: z.string().date(),
  notes: z.string().trim().max(2000).optional(), items: z.array(lineInput).min(1).max(30),
})
const statusInput = z.enum(['draft', 'confirmed', 'in_production', 'ready', 'fulfilled', 'cancelled'])
const event = (req, action) => ({ action, actorId: req.user._id, actorName: req.user.name })

function readScope(user, branchId) {
  const filter = scoped(user)
  if (!filter.branchId && branchId) filter.branchId = new mongoose.Types.ObjectId(branchId)
  return filter
}

async function orderBranch(value, user, session) {
  const branchId = await checkBranch(value, user, session)
  if (!branchId || !await Branch.exists({ _id: branchId, farmId: user.farmId, status: 'active' }).session(session)) {
    reject(400, 'Choose an active fulfillment branch')
  }
  return branchId
}

function cleanOrder(data) {
  if (data.orderDate > cropDate() || data.orderDate > data.readyBy || data.readyBy > data.deliveryDate) {
    reject(400, 'Use dates in this order: order date, ready-by date, then delivery deadline')
  }
  const items = data.items.map(({ product, cropName, ...line }) => {
    if (product === 'harvest' && !cropName) reject(400, 'Enter a crop name for each crop item')
    if (product === 'egg' && !Number.isInteger(line.quantity)) reject(400, 'Enter a whole number of eggs')
    return { ...line, product, unit: STOCK_UNITS[product],
      ...(product === 'harvest' && { cropName, cropKey: cropKey(cropName) }) }
  })
  if (new Set(items.map(stockKey)).size !== items.length) reject(400, 'Combine repeated products into a single order line')
  return { ...data, items }
}

export async function orderProducts(req, res, next) {
  try {
    const branchId = objectId.optional().parse(req.query.branchId)
    const scope = readScope(req.user, branchId)
    if (!scope.branchId) return res.json({ crops: [] })
    const [stock, cycles] = await Promise.all([
      cropStock(scope), CropCycle.find(scope, 'cropKey cropName').lean(),
    ])
    const names = new Map(stock.filter(row => row.key && row.name).map(row => [row.key, row.name]))
    for (const row of cycles) names.set(row.cropKey, row.cropName)
    res.json({ crops: [...names.values()].sort((a, b) => a.localeCompare(b)) })
  } catch (error) { next(error) }
}

export async function listOrders(req, res, next) {
  try {
    const query = z.object({ page: pageQuery.default(1), branchId: objectId.optional(), status: statusInput.optional() }).parse(req.query)
    const scope = readScope(req.user, query.branchId)
    if (query.status) scope.status = query.status
    const [orders, total] = await Promise.all([
      BuyerOrder.find(scope).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * 20).limit(20).lean(),
      BuyerOrder.countDocuments(scope),
    ])
    res.json({ orders, total, page: query.page })
  } catch (error) { next(error) }
}

export async function saveOrder(req, res, next) {
  try {
    const data = cleanOrder(orderInput.parse(req.body))
    const creating = !req.params.id
    const id = creating ? null : objectId.parse(req.params.id)
    const order = await writeRecord(async session => {
      const row = creating ? new BuyerOrder({
        farmId: req.farmId, reference: 'ORD-' + randomUUID().slice(0, 8).toUpperCase(),
      }) : await BuyerOrder.findOne({ ...scoped(req.user), _id: id }).session(session)
      if (!row) reject(404, 'Order not found')
      if (!['draft', 'confirmed', 'in_production'].includes(row.status)) reject(409, 'Orders can be edited before stock is reserved')
      if (row.status !== 'draft' && data.branchId && String(row.branchId) !== data.branchId) {
        reject(409, 'The fulfillment branch can only change on a draft order')
      }
      const branchId = await orderBranch(data.branchId ?? row.branchId, req.user, session)
      row.set({ ...data, branchId })
      row.history.push(event(req, creating ? 'created' : 'edited'))
      return row.save({ session })
    })
    res.status(creating ? 201 : 200).json({ order })
  } catch (error) { next(error) }
}

export async function moveOrder(req, res, next) {
  try {
    const id = objectId.parse(req.params.id)
    const action = z.enum(['confirm', 'start', 'ready', 'fulfill', 'cancel']).parse(req.body.action)
    if (req.user.role === 'production_manager' && action !== 'ready') reject(403, 'You can only confirm actual readiness')
    const order = await writeRecord(async session => {
      await lockStock(req.farmId, session)
      const row = await BuyerOrder.findOne({ ...scoped(req.user), _id: id }).session(session)
      if (!row) reject(404, 'Order not found')
      const [from, to] = transitions[action] ?? [row.status, 'cancelled']
      if (row.status !== from || (action === 'cancel' && ['fulfilled', 'cancelled'].includes(row.status))) {
        reject(409, 'This action is unavailable for the current order')
      }
      if (action !== 'cancel') await orderBranch(row.branchId, req.user, session)
      row.status = to
      row.history.push(event(req, action))
      if (action === 'ready') row.readyOn = cropDate()
      await row.save({ session })
      if (action === 'fulfill') {
        const sales = row.items.map((line, index) => ({
          farmId: row.farmId, branchId: row.branchId, buyerOrderId: row._id,
          invoiceNo: row.reference + '-' + (index + 1), buyer: row.buyer, buyerContact: row.buyerContact,
          itemType: line.product, cropKey: line.cropKey, cropName: line.cropName,
          date: cropDate(), quantity: line.quantity, unit: line.unit, unitPrice: line.unitPrice,
          total: line.quantity * line.unitPrice, outstanding: line.quantity * line.unitPrice,
        }))
        await Sale.insertMany(sales, { session })
      }
      if (action === 'ready' || action === 'fulfill') {
        for (const line of row.items) await checkStock(row.farmId, row.branchId, line.product, session, line.cropKey ?? null)
      }
      return row
    })
    if (req.user.role === 'production_manager') return res.json({ status: order.status })
    res.json({ order })
  } catch (error) { next(error) }
}

export async function orderTracker(scope, today = cropDate(), includeHistory = false) {
  const branches = await Branch.find({
    farmId: scope.farmId, status: 'active', ...(scope.branchId && { _id: scope.branchId }),
  }, 'name').sort({ name: 1 }).lean()
  // One branch at a time avoids issuing parallel sets of aggregate queries on large farms.
  const orders = [], plans = []
  for (const branch of branches) {
    const result = await branchForecast({ farmId: scope.farmId, branchId: branch._id }, today, includeHistory)
    orders.push(...result.orders)
    plans.push(...result.plans)
  }
  return { branches, orders, plans, today }
}

export async function tracker(req, res, next) {
  try {
    const branchId = objectId.optional().parse(req.query.branchId)
    const includeHistory = req.query.forecast === 'history'
    res.set('Cache-Control', 'private, no-store').json(await orderTracker(readScope(req.user, branchId), cropDate(), includeHistory))
  } catch (error) { next(error) }
}

export async function savePlan(req, res, next) {
  try {
    const data = z.object({
      product: z.enum(products.filter(product => product !== 'harvest')),
      date: z.string().date().refine(value => value >= cropDate(), 'Choose today or a future production date'),
      quantity: z.number().positive().max(1000000000), branchId: objectId.optional(),
    }).parse(req.body)
    if (data.product === 'egg' && !Number.isInteger(data.quantity)) reject(400, 'Enter a whole number of eggs')
    const branchId = await orderBranch(data.branchId, req.user)
    const filter = { farmId: req.farmId, branchId, product: data.product, date: data.date }
    const plan = await OutputPlan.findOneAndUpdate(filter, {
      $set: { quantity: data.quantity, recordedBy: req.user._id },
    }, { new: true, upsert: true, runValidators: true })
    res.json({ plan })
  } catch (error) { next(error) }
}

export async function deletePlan(req, res, next) {
  try {
    const removed = await OutputPlan.findOneAndDelete({ ...scoped(req.user), _id: objectId.parse(req.params.id) })
    if (!removed) reject(404, 'Production plan not found')
    res.json({ message: 'Plan removed' })
  } catch (error) { next(error) }
}
