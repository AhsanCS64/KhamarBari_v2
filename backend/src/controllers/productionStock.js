import { BuyerOrder } from '../models/BuyerOrder.js'
import { Farm } from '../models/Farm.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { reject } from './herdRecords.js'
import { cropDate } from './cropRecords.js'

export const stockKey = item => item.product === 'harvest' ? 'crop:' + item.cropKey : item.product

export const STOCK_UNITS = {
  milk: 'L', egg: 'pcs', harvest: 'kg', beef: 'kg', mutton: 'kg',
  chicken_meat: 'kg', fish: 'kg', meat: 'kg',
}

// Shared by stock checks, sale source selection and Chashi's product rankings.
const slaughter = { $eq: ['$type', 'slaughter'] }
export const outputItem = { $switch: { branches: [
  { case: slaughter, then: '$meatType' },
  { case: { $and: [{ $eq: ['$type', 'harvest'] }, { $eq: ['$meatType', 'fish'] }] }, then: 'fish' },
], default: '$type' } }
export const outputQuantity = { $cond: [slaughter, '$meatYieldKg', '$quantity'] }
export const outputTypes = ['milk', 'egg', 'slaughter', 'harvest']

export function productionOutput(record) {
  if (record.type === 'slaughter' && Object.hasOwn(STOCK_UNITS, record.meatType) && record.meatYieldKg > 0) {
    return { item: record.meatType, quantity: record.meatYieldKg, branchId: record.branchId }
  }
  if (['milk', 'egg', 'harvest'].includes(record.type)) {
    return { item: record.type === 'harvest' && record.meatType === 'fish' ? 'fish' : record.type,
      quantity: record.quantity, branchId: record.branchId, cropKey: record.cropKey ?? null }
  }
  return null
}

// Production writes and sales share this lock so concurrent stock checks see committed balances.
export async function lockStock(farmId, session) {
  await Farm.updateOne({ _id: farmId }, { $inc: { __v: 1 } }, { session, timestamps: false })
}

async function stockTotals(scope, session, bySource = false) {
  const group = item => bySource ? { item, enclosure: '$enclosureId' } : item
  const outputs = Production.aggregate([
    { $match: { ...scope, date: { $lte: cropDate() }, type: { $in: outputTypes } } },
    { $group: { _id: group(outputItem), amount: { $sum: outputQuantity } } },
  ])
  const sold = Sale.aggregate([
    { $match: { ...scope, itemType: { $in: Object.keys(STOCK_UNITS) } } },
    { $group: { _id: group('$itemType'), amount: { $sum: '$quantity' } } },
  ])
  if (session) return [await outputs.session(session), await sold.session(session)]
  return Promise.all([outputs, sold])
}

export async function sourceStock(scope) {
  const [produced, sold] = await stockTotals({ ...scope, enclosureId: { $ne: null } }, null, true)
  const key = id => id.item + '/' + id.enclosure
  const linked = new Map(sold.map(row => [key(row._id), row.amount]))
  return produced.filter(row => Object.hasOwn(STOCK_UNITS, row._id.item) && row._id.item !== 'harvest')
    .map(({ _id, amount }) => ({
      item: _id.item, enclosureId: _id.enclosure, remaining: amount - (linked.get(key(_id)) || 0),
    }))
}

export async function checkSourceStock(farmId, branchId, enclosureId, item, session) {
  const stock = await productionStock({ farmId, branchId, enclosureId }, session)
  if (stock[item].sold - stock[item].produced > 1e-9) {
    reject(409, 'Sales linked to this enclosure cannot exceed its recorded production.')
  }
}

export async function productionStock(scope, session) {
  const result = await stockTotals(scope, session)
  const [producedByItem, soldByItem] = result.map(rows => new Map(rows.map(row => [row._id, row.amount])))
  return Object.fromEntries(Object.entries(STOCK_UNITS).map(([item, unit]) => {
    const produced = producedByItem.get(item) || 0
    const sold = soldByItem.get(item) || 0
    return [item, { produced, sold, unit, available: Math.max(0, produced - sold) }]
  }))
}

export async function cropStock(scope, session) {
  const production = Production.aggregate([
    { $match: { ...scope, date: { $lte: cropDate() }, type: 'harvest', meatType: { $ne: 'fish' } } },
    { $group: { _id: '$cropKey', name: { $max: '$cropName' }, amount: { $sum: '$quantity' } } },
  ])
  const sales = Sale.aggregate([
    { $match: { ...scope, itemType: 'harvest' } },
    { $group: { _id: '$cropKey', name: { $max: '$cropName' }, amount: { $sum: '$quantity' } } },
  ])
  const [produced, sold] = session ? [await production.session(session), await sales.session(session)]
    : await Promise.all([production, sales])
  const entries = new Map()
  for (const [rows, field] of [[produced, 'produced'], [sold, 'sold']]) {
    for (const row of rows) {
      const key = row._id ?? null
      const entry = entries.get(key) ?? { key, name: row.name, produced: 0, sold: 0, unit: 'kg' }
      entry[field] = row.amount
      entry.name ||= row.name
      entries.set(key, entry)
    }
  }
  return [...entries.values()].map(row => ({ ...row, available: Math.max(0, row.produced - row.sold) }))
}

// Ready orders created before assignments were introduced reserve their full quantities.
export function stockReservations(scope, line = {}) {
  return BuyerOrder.aggregate([
    { $match: { ...scope, status: { $in: ['confirmed', 'in_production', 'ready'] } } },
    { $unwind: '$items' },
    { $match: line },
    { $group: {
      _id: { product: '$items.product', cropKey: '$items.cropKey' },
      quantity: { $sum: { $cond: [
        { $eq: ['$status', 'ready'] }, '$items.quantity', { $ifNull: ['$items.assigned', 0] },
      ] } },
    } },
  ])
}

export async function checkStock(farmId, branchId, item, session, cropKey = null) {
  const scope = { farmId, branchId: branchId ?? null }
  const entry = item === 'harvest' ? (await cropStock({ ...scope, cropKey }, session))[0]
    : (await productionStock(scope, session))[item]
  if (entry && entry.sold - entry.produced > 1e-9) {
    reject(409, 'This change would leave sales above recorded production in this branch')
  }
  if (!branchId) return
  const line = { 'items.product': item, ...(item === 'harvest' && { 'items.cropKey': cropKey }) }
  const reservations = await stockReservations(scope, line).session(session)
  const reserved = reservations.reduce((sum, row) => sum + row.quantity, 0)
  if (reserved - (entry?.available ?? 0) > 1e-9) {
    reject(409, 'Insufficient unassigned stock in this branch. Check the order tracker and refresh availability.')
  }
}
