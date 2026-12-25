import { BuyerOrder } from '../models/BuyerOrder.js'
import { OutputPlan } from '../models/OutputPlan.js'
import { CropCycle } from '../models/CropCycle.js'
import { Production } from '../models/Production.js'
import { cropStock, productionOutput, productionStock, stockKey } from './productionStock.js'
import { cropDate } from './cropRecords.js'
import { productionLinks, rounded } from './recordAllocations.js'

const epsilon = 1e-9

export function dailyOutput(records) {
  const totals = new Map()
  for (const record of records) {
    // Use the stock conversion so processed fish contribute kg, never headcount.
    const output = productionOutput(record)
    if (!output || !(output.quantity > 0)) continue
    const key = output.item + ':' + record.date
    const row = totals.get(key) || { _id: { product: output.item, date: record.date }, quantity: 0 }
    row.quantity += output.quantity
    totals.set(key, row)
  }
  return [...totals.values()]
}
const offset = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10)

const dayCount = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000

// Group changes by farm day before measuring pace. Moving stock between records
// on the same day has zero net effect. A full release ends the previous run.
function assignmentPace(order, item, today) {
  const balances = new Map()
  for (const event of order.history ?? []) {
    if (event.action !== 'assign' || !event.at || stockKey(event) !== stockKey(item)) continue
    const date = cropDate(new Date(event.at))
    if (date <= today) balances.set(date, event.assigned)
  }
  let start = null
  let previous = 0
  let additions = 0
  for (const [date, balance] of balances) {
    if (!balance) {
      start = null
      additions = 0
    } else if (balance > previous) {
      start ??= date
      additions++
    }
    previous = balance
  }
  if (!start || !item.assigned) return null
  return { rate: item.assigned / (dayCount(start, today) + 1), provisional: additions === 1 }
}

export function allocateOrders(orders, supplies, today, includeHistory = true) {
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
      const pace = includeHistory && needed > epsilon ? assignmentPace(order, item, today) : null
      const rate = pace?.rate ?? null
      let byDeadline = actual
      let last = actual > 0 ? today : null
      let cursor = today
      let elapsed = 0
      // Forecast only the gaps between scheduled dates. Plans are shared in
      // deadline order, while a product's assignment pace belongs to this order.
      function project(days) {
        if (!rate || days <= 0 || needed <= epsilon) return
        const finish = Math.max(1, Math.ceil((projected + needed) / rate - epsilon) - elapsed)
        const count = Math.min(finish, days)
        const output = n => item.product === 'egg' ? Math.floor(n * rate + epsilon) : n * rate
        const amount = n => Math.min(needed, Math.max(0, output(elapsed + n) - projected))
        const used = amount(count)
        byDeadline += amount(Math.max(0, Math.min(count, dayCount(cursor, order.readyBy))))
        elapsed += count
        projected += used
        needed -= used
        if (used > 0) last = offset(cursor, count)
      }
      for (const supply of bins.get(stockKey(item)) ?? []) {
        project(dayCount(cursor, supply.date) - 1)
        if (needed <= epsilon) break
        cursor = supply.date
        const used = Math.min(needed, supply.remaining)
        if (used <= epsilon) continue
        supply.remaining -= used
        needed -= used
        planned += used
        last = supply.date
        if (last <= order.readyBy) byDeadline += used
      }
      project(dayCount(cursor, '9999-12-31'))
      return {
        sources: [...productionLinks(order, item)].map(([productionId, quantity]) => ({ productionId, quantity })),
        id: item._id, unassigned: Math.max(0, free.get(stockKey(item))),
        product: item.product, cropKey: item.cropKey, cropName: item.cropName, unit: item.unit, quantity: item.quantity,
        actual, planned, projected, rate, provisional: Boolean(pace?.provisional && projected), missing: needed > epsilon ? needed : 0,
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
  if (plans.some(plan => plan.date === today)) {
    const records = await Production.find({ ...scope, date: today, type: { $in: ['milk', 'egg', 'slaughter', 'harvest'] } },
      'date type quantity meatType meatYieldKg').lean()
    for (const row of dailyOutput(records)) postedToday.set(row._id.product, row.quantity)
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
  const rows = allocateOrders(orders, supplies, today, includeHistory)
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
