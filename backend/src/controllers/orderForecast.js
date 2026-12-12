import { BuyerOrder } from '../models/BuyerOrder.js'
import { OutputPlan } from '../models/OutputPlan.js'
import { CropCycle } from '../models/CropCycle.js'
import { Production } from '../models/Production.js'
import { cropStock, productionOutput, productionStock } from './productionStock.js'

export const stockKey = item => item.product === 'harvest' ? 'crop:' + item.cropKey : item.product
const epsilon = 1e-9

export function allocateOrders(orders, supplies, today) {
  const bins = new Map()
  for (const supply of supplies) {
    const key = stockKey(supply)
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key).push({ ...supply, remaining: supply.quantity })
  }
  for (const stock of bins.values()) stock.sort((a, b) => a.date.localeCompare(b.date) || Number(b.actual) - Number(a.actual))
  const sequence = [...orders].sort((a, b) => Number(b.status === 'ready') - Number(a.status === 'ready') ||
    a.readyBy.localeCompare(b.readyBy) || String(a._id).localeCompare(String(b._id)))

  return sequence.map(order => {
    const items = order.items.map(item => {
      let needed = item.quantity
      let actual = 0
      let last = null
      for (const supply of bins.get(stockKey(item)) ?? []) {
        if (order.status === 'ready' && !supply.actual) continue
        const used = Math.min(needed, supply.remaining)
        if (used <= epsilon) continue
        supply.remaining -= used
        needed -= used
        if (supply.actual) actual += used
        last = supply.date
        if (needed <= epsilon) break
      }
      return {
        product: item.product, cropName: item.cropName, unit: item.unit, quantity: item.quantity,
        actual, estimatedOn: needed <= epsilon ? last : null,
      }
    })
    const estimatedOn = order.status === 'ready' ? order.readyOn || today
      : items.every(item => item.estimatedOn) ? items.map(item => item.estimatedOn).sort().at(-1) : null
    const status = order.status === 'ready' ? 'ready'
      : estimatedOn ? (estimatedOn > order.readyBy ? 'late' : 'on_track') : 'unknown'
    return {
      id: order._id, branchId: order.branchId, reference: order.reference, buyer: order.buyer,
      orderDate: order.orderDate, readyBy: order.readyBy, deliveryDate: order.deliveryDate,
      orderStatus: order.status, estimatedOn, status, items,
    }
  })
}

export async function branchForecast(scope, today) {
  const [orders, stock, crops, cycles, plans] = await Promise.all([
    BuyerOrder.find({ ...scope, status: { $in: ['confirmed', 'in_production', 'ready'] } }).lean(),
    productionStock(scope), cropStock(scope),
    CropCycle.find({ ...scope, status: { $in: ['planned', 'growing'] },
      expectedHarvestOn: { $gte: today }, targetKg: { $gt: 0 } }).lean(),
    OutputPlan.find({ ...scope, date: { $gte: today } }).sort({ date: 1, product: 1 }).lean(),
  ])
  const harvested = cycles.length ? await Production.aggregate([
    { $match: { ...scope, date: { $lte: today }, type: 'harvest', cropCycleId: { $in: cycles.map(cycle => cycle._id) } } },
    { $group: { _id: '$cropCycleId', quantity: { $sum: '$quantity' } } },
  ]) : []
  const actualByCycle = new Map(harvested.map(row => [String(row._id), row.quantity]))
  const postedToday = new Map()
  if (plans.some(plan => plan.date === today)) {
    const output = await Production.find({ ...scope, date: today, type: { $in: ['milk', 'egg', 'slaughter', 'harvest'] } },
      'type cropKey quantity meatType meatYieldKg').lean()
    for (const record of output) {
      const item = productionOutput(record)
      if (item) postedToday.set(item.item, (postedToday.get(item.item) ?? 0) + item.quantity)
    }
  }
  const supplies = [
    ...Object.entries(stock).filter(([product]) => product !== 'harvest')
      .map(([product, row]) => ({ product, quantity: row.available, actual: true, date: today })),
    ...crops.filter(row => row.key).map(row => ({
      product: 'harvest', cropKey: row.key, quantity: row.available, actual: true, date: today,
    })),
    ...cycles.map(cycle => ({
      product: 'harvest', cropKey: cycle.cropKey, date: cycle.expectedHarvestOn,
      quantity: Math.max(0, cycle.targetKg - (actualByCycle.get(String(cycle._id)) ?? 0)),
    })),
    ...plans.map(plan => ({ ...plan, quantity: plan.date === today
      ? Math.max(0, plan.quantity - (postedToday.get(plan.product) ?? 0)) : plan.quantity })),
  ]
  return { orders: allocateOrders(orders, supplies, today), plans }
}
