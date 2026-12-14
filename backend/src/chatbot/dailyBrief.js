import { z } from 'zod'
import { branchForecast } from '../controllers/orderForecast.js'
import { objectId } from '../controllers/recordFilters.js'
import { cropDate } from '../controllers/cropRecords.js'
import { reject, scoped } from '../controllers/herdRecords.js'
import { productionReviewRoles, submissionScope } from '../controllers/productionReviewController.js'
import { Branch } from '../models/Branch.js'
import { BuyerOrder } from '../models/BuyerOrder.js'
import { Inventory } from '../models/Inventory.js'
import { ProductionSubmission } from '../models/ProductionSubmission.js'
import { canAccess } from '../utils/access.js'
import { dailyDeliveries, dailyHarvests, dailyProduction, dailySales, offsetDay } from './dailyBriefSections.js'

const limit = 3
const query = z.object({ branchId: z.union([objectId, z.literal('all')]).default('all') }).strict()

export function orderAttention(order, today, through) {
  if (order.status === 'ready' || order.readyBy > through) return null
  const overdue = order.readyBy < today
  const items = order.items.map(({ product, cropName, unit, quantity, actual, planned, projected, deadlineGap }) => ({
    product, cropName, unit, actual, planned, projected,
    gap: overdue ? quantity - actual : deadlineGap,
  })).filter(item => item.gap > 1e-9)
  if (!overdue && !items.length) return null
  const { id, branchId, reference, readyBy, estimatedOn } = order
  return {
    id, branchId, type: 'order', reference, readyBy, estimatedOn, items,
    reason: overdue ? 'overdue' : order.status === 'unknown' ? 'uncertain' : 'shortfall',
    rank: overdue ? 0 : readyBy === today ? 1 : 3,
    sortDate: readyBy,
  }
}

async function orderAlerts(farmId, branchIds, today, through) {
  const branches = await BuyerOrder.distinct('branchId', {
    farmId, branchId: { $in: branchIds },
    status: { $in: ['confirmed', 'in_production'] }, readyBy: { $lte: through },
  }).maxTimeMS(4000)
  const alerts = []
  for (const branchId of branches) {
    // Allocate stock across the branch's full order queue before selecting alerts.
    const { orders } = await branchForecast({ farmId, branchId }, today)
    for (const order of orders) {
      const alert = orderAttention(order, today, through)
      if (alert) alerts.push(alert)
    }
  }
  return { alerts, count: alerts.length }
}

async function inventoryAlerts(farmId, branchIds) {
  const [result] = await Inventory.aggregate([
    { $match: { farmId, branchId: { $in: branchIds } } },
    { $project: {
      branchId: 1, name: 1, unit: 1,
      quantity: { $ifNull: ['$quantity', 0] }, minimumThreshold: { $ifNull: ['$minimumThreshold', 0] },
    } },
    { $match: { $expr: { $lte: ['$quantity', '$minimumThreshold'] } } },
    { $addFields: { empty: { $lte: ['$quantity', 0] } } },
    { $facet: {
      counts: [{ $group: { _id: null, count: { $sum: 1 }, empty: { $sum: { $cond: ['$empty', 1, 0] } } } }],
      records: [{ $sort: { empty: -1, _id: 1 } }, { $limit: limit }],
    } },
  ]).option({ maxTimeMS: 4000 })
  const { count = 0, empty: outOfStock = 0 } = result.counts[0] ?? {}
  const alerts = result.records.map(({ _id, branchId, name, unit, quantity, minimumThreshold, empty }) => ({
    id: _id, branchId, type: 'stock', name, unit, quantity, minimumThreshold, empty,
    rank: empty ? 2 : 5, sortDate: '',
  }))
  return { alerts, count, outOfStock }
}

async function reviewAlerts(user, scope, today) {
  const [result] = await ProductionSubmission.aggregate([
    { $match: { ...submissionScope(user, scope), submittedBy: { $ne: user._id } } },
    { $facet: {
      counts: [{ $count: 'count' }],
      records: [
        { $sort: { createdAt: 1, _id: 1 } }, { $limit: limit },
        { $project: { branchId: 1, createdAt: 1, 'payload.type': 1, 'payload.quantity': 1, 'payload.unit': 1 } },
      ],
    } },
  ]).option({ maxTimeMS: 4000 })
  const olderThan = offsetDay(today, -2)
  const alerts = result.records.map(({ _id, branchId, createdAt, payload }) => {
    const submittedOn = cropDate(createdAt)
    return {
      id: _id, branchId, type: 'review', product: payload.type, quantity: payload.quantity, unit: payload.unit,
      submittedOn, rank: submittedOn <= olderThan ? 4 : 6, sortDate: createdAt.toISOString(),
    }
  })
  return { alerts, count: result.counts[0]?.count ?? 0 }
}

export async function readDailyBrief(user, branchId, now) {
  const orders = canAccess(user, 'tracker')
  const stock = canAccess(user, 'inventory')
  const reviews = canAccess(user, 'production') && productionReviewRoles.includes(user.role)
  if (!orders && !stock && !reviews) reject(403, 'You do not have access to the daily brief')
  const scope = scoped(user)
  if (scope.branchId && branchId !== 'all' && String(scope.branchId) !== branchId.toLowerCase()) {
    reject(403, 'Branch mismatch')
  }
  const selected = scope.branchId ?? (branchId === 'all' ? null : branchId)
  const branches = await Branch.find({
    farmId: scope.farmId, status: 'active', ...(selected && { _id: selected }),
  }, 'name').maxTimeMS(4000).lean()
  if (selected && !branches.length) reject(403, 'Choose an active branch in this farm')
  const names = new Map(branches.map(branch => [String(branch._id), branch.name]))
  const branchIds = branches.map(branch => branch._id)
  const today = cropDate(now)
  const through = offsetDay(today, 6)
  const active = { farmId: scope.farmId, branchId: { $in: branchIds } }
  const farmRecords = { ...active, branchId: { $in: selected ? branchIds : [...branchIds, null] } }
  const sources = Object.entries({
    orderRisks: orders && (() => orderAlerts(scope.farmId, branchIds, today, through)),
    inventory: stock && (() => inventoryAlerts(scope.farmId, farmRecords.branchId.$in)),
    reviews: reviews && (() => reviewAlerts(user, active, today)),
    production: canAccess(user, 'production') && (() => dailyProduction(farmRecords, today)),
    sales: canAccess(user, 'sales') && (() => dailySales(farmRecords, today)),
    deliveries: orders && (() => dailyDeliveries(active, today, through)),
    harvests: canAccess(user, 'crops') && (() => dailyHarvests(farmRecords, today, through)),
  }).filter(([, read]) => read)
  const results = await Promise.allSettled(sources.map(([, read]) => read()))
  const unavailable = []
  const sections = Object.fromEntries(results.flatMap((result, index) => {
    const [key] = sources[index]
    if (result.status === 'fulfilled') return [[key, result.value]]
    unavailable.push(key)
    return []
  }))
  const attention = ['orderRisks', 'inventory', 'reviews'].filter(key => sections[key])
  const alerts = attention.flatMap(key => sections[key].alerts)
  alerts.sort((a, b) => a.rank - b.rank || a.sortDate.localeCompare(b.sortDate) ||
    String(a.id).localeCompare(String(b.id)))
  const withBranch = record => ({ ...record, branchName: names.get(String(record.branchId)) ?? null })
  const agenda = Object.fromEntries(['deliveries', 'harvests'].filter(key => sections[key]).map(key => [
    key, Object.fromEntries(Object.entries(sections[key]).map(([bucket, info]) => [
      bucket, { ...info, records: info.records.map(withBranch) },
    ])),
  ]))
  return {
    today, through, asOf: now, yesterday: offsetDay(today, -1), previous: offsetDay(today, -2),
    scope: { branchName: selected ? branches[0].name : null, activeBranches: branchIds.length },
    alerts: alerts.slice(0, limit).map(({ rank, sortDate, ...alert }) => withBranch(alert)),
    attention: {
      count: attention.reduce((sum, key) => sum + sections[key].count, 0),
      orderRisks: sections.orderRisks?.count,
      outOfStock: sections.inventory?.outOfStock,
      lowStock: sections.inventory && sections.inventory.count - sections.inventory.outOfStock,
      pendingReviews: sections.reviews?.count,
    },
    metrics: [...(sections.production?.metrics ?? []), ...(sections.sales ?? [])],
    coverage: sections.production?.coverage,
    agenda, unavailable,
  }
}

export async function dailyBrief(req, res, next) {
  res.set('Cache-Control', 'private, no-store')
  try {
    const { branchId } = query.parse(req.query)
    res.json(await readDailyBrief(req.user, branchId, new Date()))
  } catch (error) {
    next(error)
  }
}
