import mongoose from 'mongoose'
import { z } from 'zod'
import { reject, scoped } from '../controllers/herdRecords.js'
import { canAccess, STAFF_ROLES } from '../utils/access.js'
import { dateKey, finances, livestock, livestockSpeciesCount } from '../controllers/dashboardController.js'
import { complaintScope, complaintStatuses } from '../controllers/complaintController.js'
import { submissionScope } from '../controllers/productionReviewController.js'
import { orderTracker } from '../controllers/buyerOrderController.js'
import { Complaint } from '../models/Complaint.js'
import { ProductionSubmission } from '../models/ProductionSubmission.js'
import { Branch } from '../models/Branch.js'
import { Enclosure } from '../models/Enclosure.js'
import { Inventory } from '../models/Inventory.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { Worker } from '../models/Worker.js'
import { WorkerAttendance } from '../models/WorkerAttendance.js'
import { CropField } from '../models/CropField.js'
import { CropCycle } from '../models/CropCycle.js'
import { BuyerOrder } from '../models/BuyerOrder.js'
import { Utility } from '../models/Utility.js'
import { User } from '../models/User.js'
import { env } from '../config/env.js'
import { narrateFarmSummary } from './farmNarration.js'
import { rankingInput, readRanking, validRanking } from './farmRankings.js'

const day = 86400000
const dayKey = ms => new Date(ms).toISOString().slice(0, 10)
export const animalSpecies = [
  'cow', 'goat', 'sheep', 'chicken', 'fish', 'shrimp', 'rabbit', 'duck', 'buffalo',
  'goose', 'turkey', 'quail', 'pigeon', 'pig', 'tilapia', 'carp', 'catfish', 'prawn', 'crab',
]
export const periodNames = ['today', 'yesterday', 'week', 'lastWeek', 'seven', 'thirty', 'ninety', 'month', 'lastMonth', 'year', 'lastYear']
const periodInput = z.union([
  z.enum(periodNames),
  z.literal('allTime'),
  z.object({ days: z.number().int().min(1).max(366) }).strict(),
  z.object({ from: z.string().date(), to: z.string().date() }).strict()
    .refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) < 366 * day),
])

export function periodDates(period, now = new Date()) {
  if (period === 'allTime') return { from: null, to: dateKey(now) }
  const today = Date.parse(dateKey(now) + 'T00:00:00Z')
  if (typeof period === 'object') {
    return period.days ? { from: dayKey(today - (period.days - 1) * day), to: dayKey(today) } : period
  }
  const date = new Date(today)
  const month = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
  let start = today
  let end = today
  switch (period) {
    case 'yesterday': start = end = today - day; break
    case 'week': start = today - date.getUTCDay() * day; break
    case 'lastWeek':
      end = today - (date.getUTCDay() + 1) * day
      start = end - 6 * day
      break
    case 'seven': start = today - 6 * day; break
    case 'thirty': start = today - 29 * day; break
    case 'ninety': start = today - 89 * day; break
    case 'month': start = month; break
    case 'lastMonth':
      start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1)
      end = month - day
      break
    case 'year': start = Date.UTC(date.getUTCFullYear(), 0, 1); break
    case 'lastYear':
      start = Date.UTC(date.getUTCFullYear() - 1, 0, 1)
      end = Date.UTC(date.getUTCFullYear(), 0, 1) - day
      break
  }
  return { from: dayKey(start), to: dayKey(end) }
}

function previousPeriod({ from, to }) {
  const end = Date.parse(from) - day
  return { from: dayKey(end - (Date.parse(to) - Date.parse(from))), to: dayKey(end) }
}

async function totals(model, filter, fields) {
  const group = { _id: null, count: { $sum: 1 } }
  for (const [key, expression] of Object.entries(fields)) group[key] = { $sum: expression }
  const [row] = await model.aggregate([{ $match: filter }, { $group: group }]).option({ maxTimeMS: 4000 })
  return Object.fromEntries(['count', ...Object.keys(fields)].map(key => [key, row?.[key] ?? 0]))
}

const counting = condition => ({ $cond: [condition, 1, 0] })
const isStatus = value => ({ $eq: ['$status', value] })
const status = value => counting(isStatus(value))
const before = (field, today) => ({ $and: [{ $gt: [field, ''] }, { $lt: [field, today] }] })
const upcoming = (field, today, days) => ({
  $and: [{ $gte: [field, today] }, { $lt: [field, dayKey(Date.parse(today) + days * day)] }],
})
const output = (type, field = '$quantity') => ({ $cond: [{ $eq: ['$type', type] }, field, 0] })

// Snapshots are always current. Never compare them as if we had historical balances.
const snapshots = {
  branches: async ({ farmId, branchId }) => ({
    branches: await Branch.countDocuments({ farmId, ...(branchId && { _id: branchId }), status: 'active' }),
  }),
  enclosures: scope => totals(Enclosure, scope, {
    capacity: '$capacity', occupied: '$occupied',
    full: counting({ $and: [{ $gt: ['$capacity', 0] }, { $gte: ['$occupied', '$capacity'] }] }),
  }),
  animals: async (scope, { species }) => {
    if (species) return { ['species_' + species]: await livestockSpeciesCount(scope, species) }
    const { health } = await livestock(scope)
    return { animals: health.healthy + health.watch + health.affected, ...health }
  },
  inventory: (scope, { today }) => totals(Inventory, scope, {
    low: counting({ $lte: [{ $ifNull: ['$quantity', 0] }, { $ifNull: ['$minimumThreshold', 0] }] }),
    empty: counting({ $lte: ['$quantity', 0] }),
    stockValue: { $multiply: ['$quantity', '$unitPrice'] },
    expired: counting(before('$expiryDate', today)),
    expiring: counting(upcoming('$expiryDate', today, 30)),
  }),
  staff: scope => totals(User, { ...scope, role: { $in: STAFF_ROLES } }, {
    active: status('active'), pending: status('pending'), inactive: status('inactive'),
  }),
  crops: async (scope, { today }) => ({
    fields: await CropField.countDocuments(scope),
    ...await totals(CropCycle, scope, {
      growing: status('growing'), planned: status('planned'), completed: status('completed'), cancelled: status('cancelled'),
      harvestLate: counting({ $and: [isStatus('growing'), before('$expectedHarvestOn', today)] }),
      harvestSoon: counting({ $and: [isStatus('growing'), upcoming('$expectedHarvestOn', today, 7)] }),
    }),
  }),
  orders: (scope, { today }) => totals(BuyerOrder, scope, {
    ready: status('ready'), fulfilled: status('fulfilled'), confirmed: status('confirmed'),
    producing: status('in_production'), cancelled: status('cancelled'), draft: status('draft'),
    pastReadyBy: counting({ $and: [{ $in: ['$status', ['confirmed', 'in_production']] }, before('$readyBy', today)] }),
    deliveries: counting({ $and: [{ $in: ['$status', ['confirmed', 'in_production', 'ready']] }, upcoming('$deliveryDate', today, 7)] }),
  }),
  tracker: async (scope, { today }) => {
    const { orders } = await orderTracker(scope, today)
    const counts = { count: orders.length, ready: 0, on_track: 0, late: 0, unknown: 0 }
    for (const order of orders) counts[order.status]++
    return counts
  },
  complaints: (scope, { user }) => totals(Complaint, { ...complaintScope(user), ...scope },
    Object.fromEntries(complaintStatuses.map(key => [key, status(key)]))),
  reviews: async (scope, { user }) => {
    const filter = submissionScope(user, scope)
    if (user.role !== 'supervisor') return { pending: await ProductionSubmission.countDocuments(filter) }
    return totals(ProductionSubmission, filter, {
      pending: status('pending'), returned: status('returned'), approved: status('approved'),
    })
  },
  utilities: (scope, { today }) => totals(Utility, scope, {
    overdue: status('overdue'), pending: status('pending'), paid: status('paid'),
    unpaid: { $cond: [{ $ne: ['$status', 'paid'] }, '$amount', 0] },
    billsSoon: counting({ $and: [isStatus('pending'), upcoming('$dueDate', today, 7)] }),
  }),
}

// Keep reports and time series on the same definitions for each metric.
export const dailyFields = {
  workers: { present: status('present'), absent: status('absent'), leave: status('leave'), half: status('half_day') },
  production: {
    milk: output('milk'), eggs: output('egg'), births: output('birth'), deaths: output('death'),
    harvest: output('harvest', { $cond: [{ $eq: ['$meatType', 'fish'] }, 0, '$quantity'] }),
    fish: { $cond: [{ $eq: ['$meatType', 'fish'] }, { $add: [output('harvest'), output('slaughter', '$meatYieldKg')] }, 0] },
    meat: output('slaughter', { $cond: [{ $eq: ['$meatType', 'fish'] }, 0, '$meatYieldKg'] }),
  },
  sales: { sales: '$total', received: '$paidAmount', due: '$outstanding' },
}

const dated = {
  workers: async (scope, { date, comparison }) => ({
    ...(!comparison && { workers: await Worker.countDocuments({ ...scope, status: { $ne: 'inactive' } }) }),
    ...await totals(WorkerAttendance, { ...scope, date }, dailyFields.workers),
  }),
  production: (scope, { date }) => totals(Production, { ...scope, date }, dailyFields.production),
  sales: (scope, { date, product }) => totals(Sale, { ...scope, date, ...(product && { itemType: product }) }, {
    ...dailyFields.sales,
    ...(product && { sold: '$quantity' }),
  }),
  expenses: async (scope, { date }) => {
    const end = new Date(date.$lte + 'T00:00:00Z')
    const length = (end.getTime() - Date.parse(date.$gte)) / day + 1
    const rows = await finances(scope, end, length)
    const expenses = rows.reduce((sum, row) => sum + row.expense, 0)
    const revenue = rows.reduce((sum, row) => sum + row.income, 0)
    return { expenses, net: revenue - expenses }
  },
}

const sections = { ...snapshots, ...dated }
export const sectionNames = Object.keys(sections)
export const datedNames = Object.keys(dated)
export const saleProducts = ['milk', 'egg', 'fish', 'harvest', 'beef', 'mutton', 'chicken_meat', 'animal']
export const branchInput = z.union([z.literal('all'), z.string().regex(/^[a-f\d]{24}$/i)]).default('all')
const input = z.object({
  sections: z.array(z.enum(sectionNames)).min(1).max(sectionNames.length),
  branchId: branchInput,
  period: periodInput,
  compareTo: z.union([z.literal('previous'), periodInput]).optional(),
  product: z.enum(saleProducts).optional(),
  species: z.enum(animalSpecies).optional(),
  ranking: rankingInput.optional(),
  alerts: z.boolean().default(false),
  summary: z.boolean().default(false),
  // Clients that compose replies from the figures can skip the provider entirely.
  localSummary: z.boolean().default(false),
  language: z.enum(['en', 'bn']).default('en'),
}).strict()

export async function farmScope(user, branchId) {
  const scope = scoped(user)
  if (branchId !== 'all') {
    if (scope.branchId && String(scope.branchId) !== branchId) reject(403, 'Access denied')
    scope.branchId = new mongoose.Types.ObjectId(branchId)
    if (!await Branch.exists({ _id: scope.branchId, farmId: scope.farmId, status: 'active' })) reject(403, 'Access denied')
  }
  return scope
}

export function canReadSection(user, key) {
  return canAccess(user, key === 'reviews' ? 'production' : key) && (key !== 'expenses' || canAccess(user, 'sales'))
}

export function validateFarmQuery(user, body) {
  const parsed = input.safeParse(body)
  if (!parsed.success) reject(400, 'Invalid farm query')
  const query = parsed.data
  const { product, compareTo, ranking } = query
  const selected = [...new Set(query.sections)]
  if (selected.some(key => !canReadSection(user, key))) reject(403, 'Access denied')
  if (compareTo === 'allTime' || (query.period === 'allTime' &&
      (selected.length !== 1 || selected[0] !== 'sales' || compareTo || ranking))) reject(400, 'Invalid farm query')
  if (ranking) {
    if (!validRanking(query)) reject(400, 'Invalid farm query')
    if (ranking.by === 'enclosure' && !canAccess(user, 'enclosures')) reject(403, 'Access denied')
    if (ranking.by === 'branch' && !canAccess(user, 'branches')) reject(403, 'Access denied')
  }
  if (product && (selected.length !== 1 || selected[0] !== 'sales')) reject(400, 'Invalid farm query')
  if (query.species && (selected.length !== 1 || selected[0] !== 'animals')) reject(400, 'Invalid farm query')
  if (compareTo && selected.some(key => !Object.hasOwn(dated, key))) reject(400, 'Invalid farm query')
  return { ...query, sections: selected }
}

// Both the legacy dashboard and Gemini tools use the same authorized operations.
export async function readFarmData(user, scope, query, now) {
  const { period, compareTo, product, species, ranking, sections: selected } = query
  const today = dateKey(now)
  const range = periodDates(period, now)
  const other = compareTo === 'previous' ? previousPeriod(range) : compareTo && periodDates(compareTo, now)
  if (range.to > today || other?.to > today) reject(400, 'Invalid farm query')
  if (ranking) {
    const rank = ({ from, to }) => readRanking(scope, { $gte: from, $lte: to }, selected[0], ranking)
    const current = await rank(range)
    const comparison = other ? { ...other, ranking: await rank(other) } : undefined
    return { ...range, ranking: current, comparison, today, allBranches: !scope.branchId }
  }
  async function read({ from, to }, comparison = false) {
    const context = { date: { ...(from ? { $gte: from } : { $gt: '' }), $lte: to }, today, comparison, product, species, user }
    const rows = await Promise.all(selected.map(async key => [key, await sections[key](scope, context)]))
    return { from, to, results: Object.fromEntries(rows) }
  }
  // Return only fixed numeric aggregates. Keep account and record details on the server.
  const current = await read(range)
  const comparison = other ? await read(other, true) : undefined
  return { ...current, comparison, today, allBranches: !scope.branchId }
}

export async function farmSummary(req, res, next, narrate = narrateFarmSummary) {
  res.set('Cache-Control', 'private, no-store')
  if (!env.chatbot.enabled) return res.sendStatus(404)
  try {
    const query = validateFarmQuery(req.user, req.body)
    const scope = await farmScope(req.user, query.branchId)
    const data = await readFarmData(req.user, scope, query, new Date())
    if (query.ranking) return res.json(data)
    const { from, to, comparison } = data
    let answerText = null
    const local = query.species || query.localSummary
    let answerStatus = local ? 'deterministic' : 'report_only'
    if (!local) {
      try {
        answerText = await narrate({
          language: query.language,
          sections: query.sections,
          period: { from, to },
          comparisonPeriod: comparison ? { from: comparison.from, to: comparison.to } : null,
          product: query.product || null,
          species: query.species || null,
          alerts: Boolean(query.alerts),
          summary: Boolean(query.summary),
          allBranches: data.allBranches,
          results: { current: data.results, comparison: comparison?.results || null },
        }, req.user._id)
        if (answerText) answerStatus = 'generated'
      } catch {
        console.error('Chashi farm narration unavailable')
      }
    }
    res.json({ ...data, answerText, answerStatus })
  } catch (error) {
    if ([400, 403].includes(error.statusCode)) return res.sendStatus(error.statusCode)
    next(error)
  }
}
