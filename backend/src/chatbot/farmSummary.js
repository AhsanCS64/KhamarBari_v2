import mongoose from 'mongoose'
import { z } from 'zod'
import { scoped } from '../controllers/herdRecords.js'
import { canAccess } from '../utils/access.js'
import { dateKey, finances, livestock } from '../controllers/dashboardController.js'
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

const day = 86400000
export function periodDates(period, now = new Date()) {
  const today = Date.parse(dateKey(now) + 'T00:00:00Z')
  const date = new Date(today)
  const month = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
  let start = today
  let end = today
  switch (period) {
    case 'yesterday': start = end = today - day; break
    case 'week': start = today - date.getUTCDay() * day; break
    case 'seven': start = today - 6 * day; break
    case 'thirty': start = today - 29 * day; break
    case 'month': start = month; break
    case 'lastMonth':
      start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1)
      end = month - day
      break
    case 'year': start = Date.UTC(date.getUTCFullYear(), 0, 1); break
  }
  return { from: dateKey(new Date(start)), to: dateKey(new Date(end)) }
}

async function totals(model, filter, fields) {
  const group = { _id: null, count: { $sum: 1 } }
  for (const [key, expression] of Object.entries(fields)) group[key] = { $sum: expression }
  const [row] = await model.aggregate([{ $match: filter }, { $group: group }]).option({ maxTimeMS: 4000 })
  return Object.fromEntries(['count', ...Object.keys(fields)].map(key => [key, row?.[key] ?? 0]))
}

const counting = condition => ({ $cond: [condition, 1, 0] })
const status = value => counting({ $eq: ['$status', value] })

// Only numeric aggregates leave this module. Permissions are checked for every section.
const sections = {
  branches: async ({ farmId }) => ({ branches: await Branch.countDocuments({ farmId, status: 'active' }) }),
  enclosures: scope => totals(Enclosure, scope, { capacity: '$capacity', occupied: '$occupied' }),
  animals: async scope => {
    const { health } = await livestock(scope)
    return { animals: health.healthy + health.watch + health.affected, ...health }
  },
  inventory: scope => totals(Inventory, scope, {
    low: counting({ $lte: [{ $ifNull: ['$quantity', 0] }, { $ifNull: ['$minimumThreshold', 0] }] }),
    empty: counting({ $lte: ['$quantity', 0] }),
  }),
  workers: async (scope, date) => ({
    workers: await Worker.countDocuments({ ...scope, status: { $ne: 'inactive' } }),
    ...await totals(WorkerAttendance, { ...scope, date }, {
      present: status('present'), absent: status('absent'), leave: status('leave'), half: status('half_day'),
    }),
  }),
  staff: scope => totals(User, { ...scope, role: { $nin: ['owner', 'admin'] } }, {
    active: status('active'), pending: status('pending'), inactive: status('inactive'),
  }),
  crops: async scope => ({
    fields: await CropField.countDocuments(scope),
    ...await totals(CropCycle, scope, { growing: status('growing'), planned: status('planned'), completed: status('completed') }),
  }),
  orders: scope => totals(BuyerOrder, scope, {
    ready: status('ready'), fulfilled: status('fulfilled'), confirmed: status('confirmed'),
    producing: status('in_production'), cancelled: status('cancelled'), draft: status('draft'),
  }),
  utilities: scope => totals(Utility, scope, {
    overdue: status('overdue'), pending: status('pending'), paid: status('paid'),
    unpaid: { $cond: [{ $ne: ['$status', 'paid'] }, '$amount', 0] },
  }),
  production: (scope, date) => totals(Production, { ...scope, date }, {
    milk: { $cond: [{ $eq: ['$type', 'milk'] }, '$quantity', 0] },
    eggs: { $cond: [{ $eq: ['$type', 'egg'] }, '$quantity', 0] },
  }),
  sales: (scope, date) => totals(Sale, { ...scope, date }, {
    sales: '$total', received: '$paidAmount', due: '$outstanding',
  }),
  expenses: async (scope, date) => {
    const end = new Date(date.$lte + 'T00:00:00Z')
    const length = (end.getTime() - Date.parse(date.$gte)) / day + 1
    const rows = await finances(scope, end, length)
    const expenses = rows.reduce((sum, row) => sum + row.expense, 0)
    const revenue = rows.reduce((sum, row) => sum + row.income, 0)
    return { expenses, net: revenue - expenses }
  },
}

const input = z.object({
  sections: z.array(z.enum(Object.keys(sections))).min(1).max(Object.keys(sections).length),
  branchId: z.union([z.literal('all'), z.string().regex(/^[a-f\d]{24}$/i)]).default('all'),
  period: z.enum(['today', 'yesterday', 'week', 'seven', 'thirty', 'month', 'lastMonth', 'year']),
}).strict()

export async function farmSummary(req, res, next) {
  res.set('Cache-Control', 'private, no-store')
  if (!env.chatbot.enabled) return res.sendStatus(404)
  const parsed = input.safeParse(req.body)
  if (!parsed.success) return res.sendStatus(400)
  const { branchId, period } = parsed.data
  const selected = [...new Set(parsed.data.sections)]
  if (selected.some(key => !canAccess(req.user, key))) return res.sendStatus(403)
  if (selected.includes('expenses') && !canAccess(req.user, 'sales')) return res.sendStatus(403)
  try {
    const scope = scoped(req.user)
    if (branchId !== 'all') {
      if (scope.branchId && String(scope.branchId) !== branchId) return res.sendStatus(403)
      scope.branchId = new mongoose.Types.ObjectId(branchId)
      if (!await Branch.exists({ _id: scope.branchId, farmId: scope.farmId, status: 'active' })) return res.sendStatus(403)
    }
    const { from, to } = periodDates(period)
    const results = await Promise.all(selected.map(async key => [
      key, await sections[key](scope, { $gte: from, $lte: to }),
    ]))
    res.json({ from, to, allBranches: !scope.branchId, results: Object.fromEntries(results) })
  } catch (error) {
    next(error)
  }
}
