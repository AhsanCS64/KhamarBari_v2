import { CropCycle } from '../models/CropCycle.js'
import { BuyerOrder } from '../models/BuyerOrder.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'

const dayMs = 86_400_000
const scheduleLimit = 3
const outputTypes = ['milk', 'egg', 'harvest', 'fish']

export const offsetDay = (date, offset) => new Date(Date.parse(date) + offset * dayMs).toISOString().slice(0, 10)

function reportingDays(today, rows) {
  const days = new Map(Array.from({ length: 8 }, (_, index) => [offsetDay(today, index - 7), new Map()]))
  for (const { _id: { date, branchId }, value } of rows) {
    if (Number.isFinite(value)) days.get(date)?.set(String(branchId ?? ''), value)
  }
  return days
}

function total(entries) {
  return entries.size ? [...entries.values()].reduce((sum, value) => sum + value, 0) : null
}

export function metricFromRows(key, today, rows) {
  const days = reportingDays(today, rows)
  const yesterday = days.get(offsetDay(today, -1))
  const previous = days.get(offsetDay(today, -2))
  const comparable = yesterday.size > 0 && yesterday.size === previous.size &&
    [...yesterday.keys()].every(branch => previous.has(branch))
  const currentValue = total(yesterday)
  const priorValue = total(previous)
  return {
    key,
    today: total(days.get(today)),
    yesterday: currentValue,
    previous: priorValue,
    change: comparable ? currentValue - priorValue : null,
    percent: comparable && priorValue !== 0 ? (currentValue - priorValue) / priorValue : null,
    history: [...days].slice(0, -1).map(([date, entries]) => ({ date, value: total(entries) })),
  }
}

const range = today => ({ $gte: offsetDay(today, -7), $lte: today })
const fishHarvest = { $and: [{ $eq: ['$type', 'harvest'] }, { $eq: ['$meatType', 'fish'] }] }

export async function dailyProduction(scope, today) {
  const rows = await Production.aggregate([
    { $match: { ...scope, date: range(today), $or: [
      { type: { $in: ['milk', 'egg', 'harvest'] } },
      { type: 'slaughter', meatType: 'fish', meatYieldKg: { $gt: 0 } },
    ] } },
    { $project: { date: 1, branchId: 1,
      type: { $cond: [{ $or: [fishHarvest, { $eq: ['$type', 'slaughter'] }] }, 'fish', '$type'] },
      value: { $cond: [{ $eq: ['$type', 'slaughter'] }, '$meatYieldKg', '$quantity'] },
    } },
    { $group: { _id: { date: '$date', branchId: { $ifNull: ['$branchId', null] }, type: '$type' }, value: { $sum: '$value' } } },
  ]).option({ maxTimeMS: 4000 })
  const branchesOn = date => new Set(rows.filter(row => row._id.date === date && row._id.branchId)
    .map(row => String(row._id.branchId)))
  const todayBranches = branchesOn(today)
  const yesterdayBranches = branchesOn(offsetDay(today, -1))
  return {
    metrics: outputTypes.flatMap(key => {
      const readings = rows.filter(row => row._id.type === key)
      return readings.length ? [metricFromRows(key, today, readings)] : []
    }),
    coverage: {
      branchesToday: todayBranches.size,
      branchesYesterday: yesterdayBranches.size,
      repeatBranches: [...yesterdayBranches].filter(branch => todayBranches.has(branch)).length,
      hasEntriesToday: rows.some(row => row._id.date === today),
    },
  }
}

export async function dailySales(scope, today) {
  const rows = await Sale.aggregate([
    { $match: { ...scope, date: range(today) } },
    { $group: { _id: { date: '$date', branchId: { $ifNull: ['$branchId', null] } }, value: { $sum: '$total' } } },
  ]).option({ maxTimeMS: 4000 })
  return rows.length ? [metricFromRows('sales', today, rows)] : []
}

// Each bucket keeps the full count and at most three links. Select only information needed for the brief.
async function commitments(model, filter, projection, today) {
  const windows = { overdue: { $lt: today }, today, upcoming: { $gt: today } }
  const list = due => [{ $match: { due } }, { $sort: { due: 1, _id: 1 } }, { $limit: scheduleLimit }]
  const [result] = await model.aggregate([
    { $match: filter },
    { $project: projection },
    { $facet: {
      counts: [{ $group: {
        _id: { $cond: [{ $lt: ['$due', today] }, 'overdue', { $cond: [{ $eq: ['$due', today] }, 'today', 'upcoming'] }] },
        count: { $sum: 1 },
        ready: { $sum: { $cond: [{ $eq: ['$status', 'ready'] }, 1, 0] } },
      } }],
      ...Object.fromEntries(Object.entries(windows).map(([key, due]) => [key, list(due)])),
    } },
  ]).option({ maxTimeMS: 4000 })
  const counts = new Map(result.counts.map(row => [row._id, row]))
  return Object.fromEntries(Object.keys(windows).map(key => [key, {
    count: counts.get(key)?.count ?? 0,
    ready: counts.get(key)?.ready ?? 0,
    records: result[key].map(({ _id, ...record }) => ({ id: _id, ...record })),
  }]))
}

export function dailyDeliveries(scope, today, through) {
  return commitments(BuyerOrder, {
    ...scope, status: { $in: ['confirmed', 'in_production', 'ready'] },
    deliveryDate: { $gt: '', $lte: through },
  }, { branchId: 1, status: 1, title: '$reference', due: '$deliveryDate' }, today)
}

export function dailyHarvests(scope, today, through) {
  return commitments(CropCycle, {
    ...scope, status: { $in: ['planned', 'growing'] },
    expectedHarvestOn: { $gt: '', $lte: through },
  }, { branchId: 1, status: 1, title: '$cropName', field: '$fieldName', due: '$expectedHarvestOn' }, today)
}
