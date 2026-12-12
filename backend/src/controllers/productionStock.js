import { BuyerOrder } from '../models/BuyerOrder.js'
import { Farm } from '../models/Farm.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { reject } from './herdRecords.js'
import { cropDate } from './cropRecords.js'

export const STOCK_UNITS = {
  milk: 'L', egg: 'pcs', harvest: 'kg', beef: 'kg', mutton: 'kg',
  chicken_meat: 'kg', fish: 'kg', meat: 'kg',
}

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

export async function productionStock(scope, session) {
  const outputs = Production.aggregate([
    { $match: { ...scope, date: { $lte: cropDate() }, type: { $in: ['milk', 'egg', 'slaughter', 'harvest'] } } },
    { $group: {
      _id: { $switch: { branches: [
        { case: { $eq: ['$type', 'slaughter'] }, then: '$meatType' },
        { case: { $and: [{ $eq: ['$type', 'harvest'] }, { $eq: ['$meatType', 'fish'] }] }, then: 'fish' },
      ], default: '$type' } },
      amount: { $sum: { $cond: [{ $eq: ['$type', 'slaughter'] }, '$meatYieldKg', '$quantity'] } },
    } },
  ])
  const sold = Sale.aggregate([
    { $match: { ...scope, itemType: { $in: Object.keys(STOCK_UNITS) } } },
    { $group: { _id: '$itemType', amount: { $sum: '$quantity' } } },
  ])
  let result
  if (session) result = [await outputs.session(session), await sold.session(session)]
  else result = await Promise.all([outputs, sold])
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

export async function checkStock(farmId, branchId, item, session, cropKey = null) {
  const scope = { farmId, branchId: branchId ?? null }
  const entry = item === 'harvest' ? (await cropStock({ ...scope, cropKey }, session))[0]
    : (await productionStock(scope, session))[item]
  if (entry && entry.sold - entry.produced > 1e-9) {
    reject(409, 'This change would leave sales above recorded production in this branch')
  }
  if (!branchId) return
  const line = { 'items.product': item, ...(item === 'harvest' && { 'items.cropKey': cropKey }) }
  const [reservation] = await BuyerOrder.aggregate([
    { $match: { ...scope, status: 'ready' } },
    { $unwind: '$items' },
    { $match: line },
    { $group: { _id: null, quantity: { $sum: '$items.quantity' } } },
  ]).session(session)
  if ((reservation?.quantity ?? 0) - (entry?.available ?? 0) > 1e-9) {
    reject(409, 'Stock is reserved for ready buyer orders or there is not enough recorded stock')
  }
}
