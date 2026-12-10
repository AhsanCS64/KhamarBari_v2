import { Farm } from '../models/Farm.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { reject } from './herdRecords.js'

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
      quantity: record.quantity, branchId: record.branchId }
  }
  return null
}

// Production writes and sales share this lock so concurrent stock checks see committed balances.
export async function lockStock(farmId, session) {
  await Farm.updateOne({ _id: farmId }, { $inc: { __v: 1 } }, { session, timestamps: false })
}

export async function productionStock(scope, session) {
  const outputs = Production.aggregate([
    { $match: { ...scope, type: { $in: ['milk', 'egg', 'slaughter', 'harvest'] } } },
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

export async function checkStock(farmId, branchId, item, session) {
  const stock = await productionStock({ farmId, branchId: branchId ?? null }, session)
  if (stock[item].sold - stock[item].produced > 1e-9) {
    reject(409, 'This change would leave sales above recorded production in this branch')
  }
}
