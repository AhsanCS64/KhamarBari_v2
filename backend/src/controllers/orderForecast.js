import { BuyerOrder } from '../models/BuyerOrder.js'
import { OutputPlan } from '../models/OutputPlan.js'
import { CropCycle } from '../models/CropCycle.js'
import { Production } from '../models/Production.js'
import { cropStock, productionOutput, productionStock } from './productionStock.js'

export const stockKey = item => item.product === 'harvest' ? 'crop:' + item.cropKey : item.product
const epsilon = 1e-9
const offset = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10)

// Each row is a branch/product daily total. Include gaps between observations,
// without assuming zero production before the first recorded day.
export function projectedSupply(history, plans, today) {
  const supplies = []
  const scheduled = new Set(plans.map(plan => plan.product + ':' + plan.date))
  for (const product of ['milk', 'egg']) {
    const days = history.filter(row => row._id.product === product && row.quantity > 0)
      .sort((a, b) => b._id.date.localeCompare(a._id.date)).slice(0, 4)
    if (days.length < 2) continue
    const span = 1 + (Date.parse(days[0]._id.date) - Date.parse(days.at(-1)._id.date)) / 86400000
    const rate = days.reduce((sum, row) => sum + row.quantity, 0) / span
    let n = 0
    for (let i = 1; i <= 90; i++) {
      const date = offset(today, i)
      if (scheduled.has(product + ':' + date)) continue
      const quantity = product === 'egg' ? Math.floor(rate * (n + 1)) - Math.floor(rate * n) : rate
      supplies.push({ product, date, quantity, projected: true, rate })
      n++
    }
  }
  return supplies
}

export function allocateOrders(orders, supplies, today) {
  const bins = new Map()
  for (const supply of supplies) {
    const key = stockKey(supply)
    if (supply.quantity <= 0 || (!supply.actual && supply.date < today)) continue
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key).push({ ...supply, remaining: supply.quantity })
  }
  for (const stock of bins.values()) stock.sort((a, b) => Number(!!b.actual) - Number(!!a.actual) || a.date.localeCompare(b.date))
  const sequence = [...orders].sort((a, b) => Number(b.status === 'ready') - Number(a.status === 'ready') ||
    a.readyBy.localeCompare(b.readyBy) || String(a._id).localeCompare(String(b._id)))

  return sequence.map(order => {
    const items = order.items.map(item => {
      let needed = item.quantity
      let actual = 0
      let planned = 0
      let projected = 0
      let rate = null
      let byDeadline = 0
      let last = null
      for (const supply of bins.get(stockKey(item)) ?? []) {
        if (order.status === 'ready' && !supply.actual) continue
        const used = Math.min(needed, supply.remaining)
        if (used <= epsilon) continue
        supply.remaining -= used
        needed -= used
        if (supply.actual) actual += used
        else if (supply.projected) {
          projected += used
          rate = supply.rate
        } else planned += used
        last = supply.actual ? today : supply.date
        if (last <= order.readyBy) byDeadline += used
        if (needed <= epsilon) break
      }
      return {
        product: item.product, cropName: item.cropName, unit: item.unit, quantity: item.quantity,
        actual, planned, projected, rate, missing: needed > epsilon ? needed : 0,
        deadlineGap: order.readyBy >= today && item.quantity - byDeadline > epsilon ? item.quantity - byDeadline : 0,
        estimatedOn: needed <= epsilon ? last : null,
      }
    })
    const estimatedOn = order.status === 'ready' ? order.readyOn || today
      : items.every(item => item.estimatedOn) ? items.map(item => item.estimatedOn).sort().at(-1) : null
    const status = order.status === 'ready' ? 'ready'
      : (estimatedOn || today) > order.readyBy ? 'late' : estimatedOn ? 'on_track' : 'unknown'
    return {
      id: order._id, branchId: order.branchId, reference: order.reference, buyer: order.buyer,
      orderDate: order.orderDate, readyBy: order.readyBy, deliveryDate: order.deliveryDate,
      orderStatus: order.status, estimatedOn, status, items,
    }
  })
}

export async function branchForecast(scope, today, includeHistory = true) {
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
  if (includeHistory && orders.some(order => order.items.some(item => ['milk', 'egg'].includes(item.product)))) {
    const history = await Production.aggregate([
      { $match: { ...scope, date: { $gte: offset(today, -13), $lte: today }, type: { $in: ['milk', 'egg'] } } },
      { $group: { _id: { product: '$type', date: '$date' }, quantity: { $sum: '$quantity' } } },
    ])
    supplies.push(...projectedSupply(history, plans, today))
  }
  return { orders: allocateOrders(orders, supplies, today), plans }
}
