import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { z } from 'zod'
import { BuyerOrder } from '../models/BuyerOrder.js'
import { Branch } from '../models/Branch.js'
import { OutputPlan } from '../models/OutputPlan.js'
import { CropCycle } from '../models/CropCycle.js'
import { Production } from '../models/Production.js'
import { productionLinks, recordAllocations, rounded } from './recordAllocations.js'
import { Sale } from '../models/Sale.js'
import { checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { objectId, pageQuery } from './recordFilters.js'
import { cropDate, cropKey } from './cropRecords.js'
import { checkStock, cropStock, lockStock, stockKey, STOCK_UNITS } from './productionStock.js'
import { branchForecast, sourceFields, sourceInfo } from './orderForecast.js'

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
      if (!['draft', 'confirmed', 'in_production'].includes(row.status)) reject(409, 'This order can no longer be edited')
      if (row.status !== 'draft' && data.branchId && String(row.branchId) !== data.branchId) {
        reject(409, 'The fulfillment branch can only change on a draft order')
      }
      const branchId = await orderBranch(data.branchId ?? row.branchId, req.user, session)
      const items = data.items.map(item => ({ ...item }))
      for (const line of row.items) {
        if (!line.assigned) continue
        const match = items.find(item => stockKey(item) === stockKey(line))
        if (!match || match.quantity < line.assigned) {
          reject(409, 'Release assigned stock in the tracker before removing a product or reducing its quantity below the assigned amount.')
        }
        match.assigned = line.assigned
      }
      row.set({ ...data, branchId, items })
      row.history.push(event(req, creating ? 'created' : 'edited'))
      return row.save({ session })
    })
    res.status(creating ? 201 : 200).json({ order })
  } catch (error) { next(error) }
}

function appendAssignment(req, row, line, quantity, productionId) {
  if (line.product === 'egg' && !Number.isInteger(quantity)) reject(400, 'Enter a whole number of eggs')
  if (quantity > line.quantity) reject(400, 'The assignment exceeds the order quantity')
  if (line.assigned === quantity) return
  row.history.push({
    ...event(req, 'assign'), product: line.product, cropKey: line.cropKey,
    previous: line.assigned, assigned: quantity, productionId,
  })
  line.assigned = quantity
}

async function setAssignment(req, row, line, quantity, session, productionId) {
  appendAssignment(req, row, line, quantity, productionId)
  await row.save({ session })
}

// Called inside the production transaction, after the stock lock and production write.
export async function assignProduction(req, production, output, assignments, session) {
  if (!output?.branchId) reject(400, 'Choose a branch and enter a production yield to assign stock')
  const total = assignments.reduce((sum, split) => sum + split.quantity, 0)
  if (total - output.quantity > 1e-9) reject(400, 'Assignments exceed the amount produced')
  const ids = new Set(assignments.map(split => split.orderId.toLowerCase()))
  if (ids.size !== assignments.length) reject(400, 'Combine assignments for the same order')
  await orderBranch(output.branchId, req.user, session)
  for (const split of assignments) {
    const row = await BuyerOrder.findOne({
      ...scoped(req.user), branchId: output.branchId, _id: split.orderId,
      status: { $in: ['confirmed', 'in_production'] },
    }).session(session)
    const line = row?.items.id(split.itemId)
    if (!line || line.product !== output.item || (line.cropKey ?? null) !== (output.cropKey ?? null) ||
        line.assigned + split.quantity - line.quantity > 1e-9) {
      reject(409, 'An order changed or has insufficient demand. Check the order split and try again.')
    }
    const next = line.assigned + split.quantity
    await setAssignment(req, row, line, Math.abs(next - line.quantity) < 1e-9 ? line.quantity : next, session, production._id)
  }
  await checkStock(production.farmId, output.branchId, output.item, session, output.cropKey)
}

const amount = z.number().nonnegative().max(1000000000)

export async function editAssignments(req, res, next) {
  try {
    const id = objectId.parse(req.params.id).toLowerCase()
    const { changes } = z.object({
      changes: z.array(z.object({ orderId: objectId, previous: amount, quantity: amount })).min(1),
    }).parse(req.body)
    if (new Set(changes.map(c => c.orderId.toLowerCase())).size !== changes.length) reject(400, 'Duplicate order')
    await writeRecord(async session => {
      await lockStock(req.farmId, session)
      const scope = scoped(req.user)
      const record = await Production.findOne({ ...scope, _id: id }).session(session)
      if (!record) reject(404, 'Production record not found')
      const allocation = (await recordAllocations(scope, [record], session)).get(id)
      if (!allocation || record.date > cropDate()) reject(409, 'Choose a record with actual production')
      const branchId = await orderBranch(record.branchId, req.user, session)
      const current = new Map(allocation.assignments.map(a => [a.orderId, a.quantity]))
      let left = allocation.unassigned
      for (const change of changes) {
        if ((current.get(change.orderId.toLowerCase()) || 0) !== change.previous) reject(409, 'Assignments changed. Refresh production.')
        left += change.previous - change.quantity
      }
      if (left < -1e-9) reject(400, 'Assignments exceed the amount produced')
      for (const change of changes) {
        const row = await BuyerOrder.findOne({
          ...scope, branchId, _id: change.orderId, status: { $in: ['confirmed', 'in_production'] },
        }).session(session)
        const line = row?.items.find(item => stockKey(item) === stockKey(allocation))
        if (!line) reject(409, 'Order changed or closed. Refresh production.')
        const nextAmount = rounded(line.assigned - change.previous + change.quantity)
        if (nextAmount < 0) reject(409, 'Assignments changed. Refresh production.')
        await setAssignment(req, row, line, nextAmount, session, record._id)
      }
      await checkStock(record.farmId, branchId, allocation.product, session, allocation.cropKey)
    })
    res.json({ updated: true })
  } catch (error) { next(error) }
}

async function matchingBatches(row, line, session = null) {
  const scope = { farmId: row.farmId, branchId: row.branchId }
  const product = line.product
  const filter = product === 'harvest' ? { type: 'harvest', cropKey: line.cropKey, meatType: { $ne: 'fish' } }
    : product === 'fish' ? { type: { $in: ['harvest', 'slaughter'] }, meatType: 'fish' }
    : ['milk', 'egg'].includes(product) ? { type: product } : { type: 'slaughter', meatType: product }
  const records = await Production.find({ ...scope, ...filter, date: { $lte: cropDate() } },
    sourceFields + ' branchId type quantity meatType meatYieldKg cropKey').sort({ date: 1, _id: 1 }).session(session).lean()
  const allocations = await recordAllocations(scope, records, session)
  return { records, allocations }
}

export async function assignmentSources(req, res, next) {
  try {
    const { id, itemId } = z.object({ id: objectId, itemId: objectId }).parse(req.params)
    const row = await BuyerOrder.findOne({ ...scoped(req.user), _id: id, status: { $in: ['confirmed', 'in_production'] } })
    const line = row?.items.id(itemId)
    if (!line) reject(404, 'Open order item not found')
    const { records, allocations } = await matchingBatches(row, line)
    const links = productionLinks(row, line)
    const sources = records.flatMap(record => {
      const id = String(record._id)
      const batch = allocations.get(id)
      const assigned = links.get(id) || 0
      if (!batch || (!assigned && batch.unassigned <= 0)) return []
      return [{ ...sourceInfo(record), assigned, maximum: rounded(assigned + batch.unassigned) }]
    })
    res.set('Cache-Control', 'private, no-store').json({ sources })
  } catch (error) { next(error) }
}

// Apply releases before increases so a full order can swap batches in one transaction.
async function assignSelected(req, row, line, quantity, changes, session) {
  const { allocations } = await matchingBatches(row, line, session)
  const links = productionLinks(row, line)
  const seen = new Set()
  const deltas = changes.map(change => {
    const id = change.productionId.toLowerCase()
    if (seen.has(id)) reject(400, 'Duplicate production record')
    seen.add(id)
    const batch = allocations.get(id)
    if (!batch || (links.get(id) || 0) !== change.previous || change.quantity > rounded(change.previous + batch.unassigned)) {
      reject(409, 'Production availability changed. Refresh the records and try again.')
    }
    if (line.product === 'egg' && !Number.isInteger(change.quantity)) reject(400, 'Enter a whole number of eggs')
    return { id, delta: rounded(change.quantity - change.previous) }
  })
  if (rounded(deltas.reduce((n, change) => n + change.delta, line.assigned)) !== quantity) {
    reject(400, 'The selected records do not match the assignment total')
  }
  for (const { id, delta } of deltas.sort((a, b) => a.delta - b.delta)) {
    appendAssignment(req, row, line, rounded(line.assigned + delta), id)
  }
  await row.save({ session })
}

// Only an explicit tracker increase draws from batches, oldest first.
async function assignOldest(req, row, line, quantity, session) {
  if (line.product === 'egg' && !Number.isInteger(quantity)) reject(400, 'Enter a whole number of eggs')
  if (quantity > line.quantity) reject(400, 'The assignment exceeds the order quantity')
  const { allocations } = await matchingBatches(row, line, session)
  for (const [id, batch] of allocations) {
    if (batch.unassigned <= 0) continue
    appendAssignment(req, row, line, Math.min(quantity, rounded(line.assigned + batch.unassigned)), id)
    if (line.assigned === quantity) return row.save({ session })
  }
  reject(409, 'Insufficient unassigned production in this branch.')
}

export async function assignStock(req, res, next) {
  try {
    const { id, itemId } = z.object({ id: objectId, itemId: objectId }).parse(req.params)
    const { quantity, previous, changes } = z.object({
      changes: z.array(z.object({ productionId: objectId, previous: amount, quantity: amount })).min(1).optional(),
      quantity: z.number().nonnegative().max(1000000000),
      previous: z.number().nonnegative().max(1000000000),
    }).parse(req.body)
    await writeRecord(async session => {
      await lockStock(req.farmId, session)
      const row = await BuyerOrder.findOne({ ...scoped(req.user), _id: id }).session(session)
      if (!row) reject(404, 'Order not found')
      if (!['confirmed', 'in_production'].includes(row.status)) reject(409, 'Assignments are closed for this order')
      await orderBranch(row.branchId, req.user, session)
      const line = row.items.id(itemId)
      if (!line || (line.assigned !== previous && (changes || line.assigned !== quantity))) {
        reject(409, 'The order changed. Refresh the tracker and check the assigned quantity.')
      }
      if (changes) await assignSelected(req, row, line, quantity, changes, session)
      else if (quantity > line.assigned) await assignOldest(req, row, line, quantity, session)
      else if (quantity < line.assigned) await setAssignment(req, row, line, quantity, session)
      await checkStock(row.farmId, row.branchId, line.product, session, line.cropKey)
    })
    res.json({ assigned: quantity })
  } catch (error) { next(error) }
}

// Active deliveries stay ready so stock remains reserved until fulfillment posts the sale.
export async function deliveries(req, res, next) {
  try {
    const scope = readScope(req.user, objectId.optional().parse(req.query.branchId))
    const fields = 'reference branchId buyer buyerContact deliveryLocation deliveryDate readyOn status items delivery'
    const [active, completed, branches] = await Promise.all([
      BuyerOrder.find({ ...scope, status: 'ready' }, fields).sort({ deliveryDate: 1, _id: 1 }).lean(),
      BuyerOrder.find({ ...scope, status: 'fulfilled', 'delivery.deliveredAt': { $exists: true } }, fields)
        .sort({ 'delivery.deliveredAt': -1 }).limit(50).lean(),
      Branch.find({ farmId: scope.farmId, ...(scope.branchId && { _id: scope.branchId }) }, 'name location').lean(),
    ])
    res.set('Cache-Control', 'private, no-store').json({ orders: [...active, ...completed], branches })
  } catch (error) { next(error) }
}

const pin = z.object({ lat: z.number().min(-85).max(85), lng: z.number().min(-180).max(180) })
const plan = z.object({
  pickup: pin, dropoff: pin, driver: z.string().trim().min(1).max(80),
  vehicle: z.string().trim().min(1).max(80), phone: z.string().trim().max(25).regex(/^[+0-9 ()-]*$/),
  minutes: z.number().int().min(1).max(4320),
}).refine(p => p.pickup.lat !== p.dropoff.lat || p.pickup.lng !== p.dropoff.lng, 'Choose distinct stops')
const deliveryInput = z.discriminatedUnion('action', [
  z.object({ action: z.enum(['plan', 'dispatch']), plan }),
  z.object({ action: z.literal('position'), position: pin }),
  z.object({ action: z.enum(['arrive', 'return']) }),
])
const staleDelivery = 'Delivery changed. Refresh and try again.'

export async function updateDelivery(req, res, next) {
  try {
    const id = objectId.parse(req.params.id)
    const input = deliveryInput.parse(req.body)
    const revision = z.number().int().nonnegative().parse(req.body.revision)
    const order = await writeRecord(async session => {
      const row = await BuyerOrder.findOne({ ...scoped(req.user), _id: id }).session(session)
      if (!row) reject(404, 'Order not found')
      const trip = row.delivery
      if (row.status !== 'ready' || (trip?.revision ?? 0) !== revision) reject(409, staleDelivery)
      await orderBranch(row.branchId, req.user, session)
      if (input.plan) {
        if (trip?.dispatchedAt) reject(409, staleDelivery)
        row.delivery = input.plan
        if (input.action === 'dispatch') row.delivery.dispatchedAt = new Date()
      } else {
        if (!trip?.dispatchedAt || (trip.arrivedAt && input.action !== 'return')) reject(409, staleDelivery)
        if (input.action === 'position') {
          trip.lastPosition = input.position
          trip.positionAt = new Date()
        } else if (input.action === 'arrive') {
          trip.arrivedAt = new Date()
        } else {
          row.delivery = plan.parse(trip.toObject())
        }
      }
      row.delivery.revision = revision + 1
      row.history.push(event(req, 'delivery_' + input.action))
      await row.save({ session })
      return row
    })
    res.json({ delivery: order.delivery })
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
      if (action === 'ready' && row.items.some(line => line.assigned !== line.quantity)) {
        reject(409, 'Assign the full quantity of every product in the order tracker before marking this order ready.')
      }
      if (action === 'cancel' && row.delivery?.dispatchedAt) {
        reject(409, 'Return the delivery to the branch before cancelling')
      }
      // An old confirmation must not turn a returned trip into a direct sale.
      if (action === 'fulfill' && (req.body.revision !== undefined || row.delivery?.dispatchedAt)) {
        if (!row.delivery?.arrivedAt || req.body.revision !== row.delivery.revision) reject(409, staleDelivery)
        row.delivery.deliveredAt = new Date()
      }
      if (action === 'cancel') {
        for (const line of row.items) line.assigned = 0
      }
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

export async function orderTracker(scope, today = cropDate(), includeHistory = true) {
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
    const includeHistory = req.query.forecast !== 'plans'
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
