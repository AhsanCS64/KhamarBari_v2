import mongoose from 'mongoose'
import { scoped } from './herdRecords.js'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'
import { Expense } from '../models/Expense.js'
import { Inventory } from '../models/Inventory.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { Utility } from '../models/Utility.js'
import { Worker } from '../models/Worker.js'
import { WorkerPayment } from '../models/WorkerPayment.js'

const ALERT_LIMIT = 6
const ACTIVITY_LIMIT = 8
const DAY = 86400000
const farmDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' })
export const dateKey = date => farmDay.format(date)

function dailyTotals(model, filter, field) {
  return model.aggregate([
    { $match: filter },
    { $group: { _id: '$date', amount: { $sum: '$' + field } } },
  ])
}

export async function finances(scope, today, length = 30) {
  const days = Array.from({ length }, (_, i) => ({
    date: dateKey(new Date(today.getTime() - (length - 1 - i) * DAY)), income: 0, expense: 0,
  }))
  const date = { $gte: days[0].date, $lte: days.at(-1).date }
  const filter = { ...scope, date }
  const [sales, expenses, payments, bills] = await Promise.all([
    dailyTotals(Sale, filter, 'total'),
    dailyTotals(Expense, filter, 'amount'),
    dailyTotals(WorkerPayment, { ...filter, type: { $in: ['salary', 'advance', 'bonus'] } }, 'amount'),
    Utility.aggregate([
      { $match: scope },
      { $project: {
        amount: 1,
        date: { $cond: [
          { $gt: ['$paidDate', ''] }, { $substrCP: ['$paidDate', 0, 10] },
          { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: 'Asia/Dhaka', onNull: { $concat: ['$billingPeriod', '-01'] } } },
        ] },
      } },
      { $match: { date } },
      { $group: { _id: '$date', amount: { $sum: '$amount' } } },
    ]),
  ])
  const byDate = new Map(days.map((row) => [row.date, row]))
  for (const { _id, amount } of sales) {
    const day = byDate.get(_id)
    if (day) day.income += amount
  }
  for (const { _id, amount } of [...expenses, ...payments, ...bills]) {
    const day = byDate.get(_id)
    if (day) day.expense += amount
  }
  return days
}

async function recentActivity(scope) {
  async function latest(model, type, field, filter) {
    const projection = { [field]: 1, createdAt: 1, ...(type === 'production' && { cropCycleId: 1, cropName: 1 }) }
    const records = await model.find({ ...filter, createdAt: { $ne: null } }, projection)
      .sort({ createdAt: -1, _id: -1 }).limit(ACTIVITY_LIMIT).lean()
    return records.map(r => r.cropCycleId ? {
      id: r._id, type: 'crop', label: r.cropName, cropCycleId: r.cropCycleId, createdAt: r.createdAt,
    } : { id: r._id, type, label: r[field] || '', createdAt: r.createdAt })
  }
  const results = await Promise.all([
    latest(Animal, 'animal', 'tag', { ...scope, status: 'active' }),
    latest(Sale, 'sale', 'buyer', scope),
    latest(Expense, 'expense', 'title', scope),
    latest(Production, 'production', 'type', scope),
  ])
  return results.flat().sort((a, b) => b.createdAt - a.createdAt).slice(0, ACTIVITY_LIMIT)
}

export async function livestock(scope) {
  const active = { ...scope, status: 'active' }
  const [enclosures, groups] = await Promise.all([
    Enclosure.find(scope, 'name health capacity occupied sickCount').sort({ _id: -1 }).lean(),
    Animal.aggregate([
      { $match: active },
      { $group: { _id: { enclosure: '$enclosureId', health: { $ifNull: ['$health', 'healthy'] } }, count: { $sum: 1 } } },
    ]),
  ])
  const health = { healthy: 0, watch: 0, affected: 0 }
  const enclosed = new Map(enclosures.map(e => [String(e._id), { total: 0, watch: 0, affected: 0 }]))
  let individualAlerts = 0
  for (const { _id, count } of groups) {
    const key = String(_id.enclosure)
    if (enclosed.has(key)) {
      const tagged = enclosed.get(key)
      tagged.total += count
      if (_id.health === 'watch') tagged.watch += count
      else if (_id.health !== 'healthy') tagged.affected += count
    } else {
      health[_id.health === 'healthy' || _id.health === 'watch' ? _id.health : 'affected'] += count
      if (_id.health !== 'healthy') individualAlerts += count
    }
  }
  let occupied = 0
  let capacity = 0
  const alerts = []
  for (const e of enclosures) {
    const tagged = enclosed.get(String(e._id))
    const count = Math.max(e.occupied || 0, tagged.total)
    const sick = Math.min(count, e.sickCount || 0)
    const status = e.health || 'healthy'
    const reported = status === 'healthy' ? sick : sick || count
    const extra = Math.max(0, reported - tagged.watch - tagged.affected)
    const watch = tagged.watch + (status === 'watch' ? extra : 0)
    const affected = tagged.affected + (status !== 'watch' ? extra : 0)
    health.healthy += count - watch - affected
    health.watch += watch
    health.affected += affected
    occupied += e.occupied || 0
    capacity += e.capacity || 0
    const needsCare = watch + affected
    if (needsCare || status !== 'healthy') {
      alerts.push({ id: e._id, kind: 'enclosure', label: e.name, count: needsCare || count,
        severity: affected || ['treatment', 'quarantine'].includes(status) ? 'high' : 'medium' })
    }
  }
  const alertCount = alerts.length + individualAlerts
  if (individualAlerts) {
    const records = await Animal.aggregate([
      { $match: { ...active, enclosureId: { $nin: enclosures.map((e) => e._id) }, health: { $in: ['watch', 'treatment', 'quarantine'] } } },
      { $project: { tag: 1, name: 1, priority: { $cond: [{ $eq: ['$health', 'watch'] }, 1, 0] } } },
      { $sort: { priority: 1, _id: -1 } }, { $limit: ALERT_LIMIT },
    ])
    for (const r of records) alerts.push({ id: r._id, kind: 'animal', label: r.tag || r.name, severity: r.priority ? 'medium' : 'high' })
  }
  return { health, occupied, capacity, alertCount, alerts }
}

export async function livestockSpeciesCount(scope, species) {
  const [enclosures, groups] = await Promise.all([
    Enclosure.find({ ...scope, speciesId: species }, '_id occupied').lean(),
    Animal.aggregate([
      { $match: { ...scope, status: 'active', species } },
      { $group: { _id: '$enclosureId', count: { $sum: 1 } } },
    ]).option({ maxTimeMS: 4000 }),
  ])
  const enclosed = new Map(enclosures.map(enclosure => [String(enclosure._id), enclosure]))
  const tagged = new Map()
  let individual = 0
  for (const { _id, count } of groups) {
    const key = _id == null ? null : String(_id)
    if (key && enclosed.has(key)) tagged.set(key, count)
    else individual += count
  }
  return individual + enclosures.reduce((sum, enclosure) =>
    sum + Math.max(enclosure.occupied || 0, tagged.get(String(enclosure._id)) || 0), 0)
}

async function stockAndBills(scope) {
  const [[inventory], [bills]] = await Promise.all([
    Inventory.aggregate([
      { $match: scope },
      { $project: { name: 1, quantity: 1, unit: 1, minimumThreshold: 1,
        low: { $lte: [{ $ifNull: ['$quantity', 0] }, { $ifNull: ['$minimumThreshold', 0] }] } } },
      { $facet: {
        counts: [{ $group: { _id: null, items: { $sum: 1 }, lowCount: { $sum: { $cond: ['$low', 1, 0] } } } }],
        alerts: [{ $match: { low: true } }, { $sort: { _id: -1 } }, { $limit: ALERT_LIMIT }],
      } },
    ]),
    Utility.aggregate([
      { $match: { ...scope, status: 'overdue' } },
      { $project: { type: 1 } },
      { $facet: { counts: [{ $count: 'total' }], alerts: [{ $sort: { _id: -1 } }, { $limit: ALERT_LIMIT }] } },
    ]),
  ])
  const { items = 0, lowCount = 0 } = inventory.counts[0] || {}
  return {
    items, lowCount, alertCount: lowCount + (bills.counts[0]?.total || 0),
    alerts: [
      ...inventory.alerts.map((r) => ({ id: r._id, kind: 'stock', severity: 'medium', label: r.name, quantity: r.quantity || 0, unit: r.unit, minimum: r.minimumThreshold || 0 })),
      ...bills.alerts.map((r) => ({ id: r._id, kind: 'bill', severity: 'medium', label: r.type })),
    ],
  }
}

export async function getDashboard(req, res, next) {
  try {
    const scope = scoped(req.user)
    const branch = scope.branchId ?? req.query.branchId
    if (branch && branch !== 'all') {
      if (!mongoose.isObjectIdOrHexString(branch)) return res.status(400).json({ error: 'Invalid branch' })
      scope.branchId = new mongoose.Types.ObjectId(branch)
    }
    const now = new Date()
    const [finance, herd, production, stock, activeWorkers, activity] = await Promise.all([
      finances(scope, now), livestock(scope),
      Production.aggregate([
        { $match: { ...scope, date: dateKey(now), type: { $in: ['milk', 'egg'] } } },
        { $group: { _id: '$type', quantity: { $sum: '$quantity' } } },
      ]),
      stockAndBills(scope), Worker.countDocuments({ ...scope, status: { $ne: 'inactive' } }), recentActivity(scope),
    ])
    const alerts = [...herd.alerts, ...stock.alerts]
    alerts.sort((a, b) => Number(b.severity === 'high') - Number(a.severity === 'high'))
    res.set('Cache-Control', 'private, no-store').json({
      asOf: now, finance, health: herd.health, capacity: herd.capacity, occupied: herd.occupied,
      production: Object.fromEntries(production.map((row) => [row._id, row.quantity])),
      inventoryItems: stock.items, lowStock: stock.lowCount, activeWorkers, activity,
      alertCount: herd.alertCount + stock.alertCount, alerts: alerts.slice(0, ALERT_LIMIT),
    })
  } catch (error) { next(error) }
}
