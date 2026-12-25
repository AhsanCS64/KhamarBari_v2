import { BuyerOrder } from '../models/BuyerOrder.js'
import { OutputPlan } from '../models/OutputPlan.js'
import { CropCycle } from '../models/CropCycle.js'
import { Production } from '../models/Production.js'
import { cropStock, productionOutput, productionStock, stockKey } from './productionStock.js'

import { productionLinks, rounded } from './recordAllocations.js'
const epsilon = 1e-9
const forecastProducts = ['milk', 'egg', 'fish']

export function dailyOutput(records) {
  const totals = new Map()
  for (const record of records) {
    // Use the stock conversion so processed fish contribute kg, never headcount.
    const output = productionOutput(record)
    if (!output || !(output.quantity > 0)) continue
    const key = output.item + ':' + record.date
    const row = totals.get(key) || { _id: { product: output.item, date: record.date }, quantity: 0, batches: 0 }
    row.quantity += output.quantity
    row.batches++
    totals.set(key, row)
  }
  return [...totals.values()]
}
const offset = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10)

// Each row is a branch/product daily total. Include gaps between observations,
// without assuming zero production before the first recorded day.
export function projectedSupply(history, plans, today) {
  const supplies = []
  const scheduled = new Set(plans.map(plan => plan.product + ':' + plan.date))
  for (const product of forecastProducts) {
    const days = history.filter(row => row._id.product === product && row.quantity > 0)
      .sort((a, b) => b._id.date.localeCompare(a._id.date)).slice(0, 4)
    const batchEstimate = product === 'fish' && days.length === 1 && days[0].batches >= 2
    if (days.length < 2 && !batchEstimate) continue
    const span = batchEstimate ? days[0].batches
      : 1 + (Date.parse(days[0]._id.date) - Date.parse(days.at(-1)._id.date)) / 86400000
    const rate = days.reduce((sum, row) => sum + row.quantity, 0) / span
    let n = 0
    for (let i = 1; i <= 90; i++) {
      const date = offset(today, i)
      if (scheduled.has(product + ':' + date)) continue
      const quantity = product === 'egg' ? Math.floor(rate * (n + 1)) - Math.floor(rate * n) : rate
      supplies.push({ product, date, quantity, projected: true, rate, batchEstimate })
      n++
    }
  }
  return supplies
}

export function allocateOrders(orders, supplies, today) {
  const bins = new Map()
  const free = new Map()
  for (const supply of supplies) {
    const key = stockKey(supply)
    if (supply.actual) {
      free.set(key, (free.get(key) ?? 0) + supply.quantity)
      continue
    }
    if (supply.quantity <= 0 || supply.date < today) continue
    if (!bins.has(key)) bins.set(key, [])
    bins.get(key).push({ ...supply, remaining: supply.quantity })
  }
  // Only future supply is shared in deadline order. Recorded stock belongs to
  // the order it was assigned to, even when another order is due earlier.
  for (const order of orders) {
    for (const item of order.items) {
      const key = stockKey(item)
      free.set(key, (free.get(key) ?? 0) - assignedQuantity(order, item))
    }
  }
  for (const stock of bins.values()) stock.sort((a, b) => a.date.localeCompare(b.date))
  const sequence = [...orders].sort((a, b) => Number(b.status === 'ready') - Number(a.status === 'ready') ||
    a.readyBy.localeCompare(b.readyBy) || String(a._id).localeCompare(String(b._id)))

  return sequence.map(order => {
    const items = order.items.map(item => {
      const actual = assignedQuantity(order, item)
      let needed = item.quantity - actual
      let planned = 0
      let projected = 0
      let rate = null
      let batchEstimate = false
      let byDeadline = actual
      let last = actual > 0 ? today : null
      for (const supply of bins.get(stockKey(item)) ?? []) {
        if (needed <= epsilon) break
        const used = Math.min(needed, supply.remaining)
        if (used <= epsilon) continue
        supply.remaining -= used
        needed -= used
        if (supply.projected) {
          projected += used
          rate = supply.rate
          batchEstimate = supply.batchEstimate
        } else planned += used
        last = supply.date
        if (last <= order.readyBy) byDeadline += used
      }
      return {
        sources: [...productionLinks(order, item)].map(([productionId, quantity]) => ({ productionId, quantity })),
        id: item._id, unassigned: Math.max(0, free.get(stockKey(item))),
        product: item.product, cropKey: item.cropKey, cropName: item.cropName, unit: item.unit, quantity: item.quantity,
        actual, planned, projected, rate, batchEstimate, missing: needed > epsilon ? needed : 0,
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

function assignedQuantity(order, item) {
  return order.status === 'ready' ? item.quantity : item.assigned ?? 0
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
  const forecast = includeHistory && orders.some(order => order.items.some(item => forecastProducts.includes(item.product)))
  let history = []
  if (forecast || plans.some(plan => plan.date === today)) {
    const date = forecast ? { $gte: offset(today, -13), $lte: today } : today
    const records = await Production.find({ ...scope, date, type: { $in: ['milk', 'egg', 'slaughter', 'harvest'] } },
      'date type quantity meatType meatYieldKg').lean()
    history = dailyOutput(records)
    for (const row of history) {
      if (row._id.date === today) postedToday.set(row._id.product, row.quantity)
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
  if (forecast) supplies.push(...projectedSupply(history, plans, today))
  const rows = allocateOrders(orders, supplies, today)
  const items = rows.flatMap(row => row.items)
  const ids = [...new Set(items.flatMap(item => item.sources.map(source => source.productionId)))]
  const records = ids.length ? await Production.find({ ...scope, _id: { $in: ids } }, sourceFields).lean() : []
  const names = new Map(records.map(record => [String(record._id), sourceInfo(record)]))
  for (const item of items) {
    for (const source of item.sources) Object.assign(source, names.get(source.productionId))
    item.pooled = rounded(item.actual - item.sources.reduce((total, source) => total + source.quantity, 0))
  }
  return { orders: rows, plans }
}

export const sourceFields = 'date enclosureName cropFieldName animalName session'

export function sourceInfo(record) {
  return {
    productionId: String(record._id), date: record.date, session: record.session,
    source: [record.cropFieldName || record.enclosureName, record.animalName].filter(Boolean).join(' · '),
  }
}
