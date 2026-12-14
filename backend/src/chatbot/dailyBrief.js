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

const limit = 3
const dayMs = 86_400_000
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
  return alerts
}

async function inventoryAlerts(farmId, branchIds) {
  const rows = await Inventory.aggregate([
    { $match: { farmId, branchId: { $in: branchIds } } },
    { $project: {
      branchId: 1, name: 1, unit: 1,
      quantity: { $ifNull: ['$quantity', 0] }, minimumThreshold: { $ifNull: ['$minimumThreshold', 0] },
    } },
    { $match: { $expr: { $lte: ['$quantity', '$minimumThreshold'] } } },
    { $addFields: { empty: { $lte: ['$quantity', 0] } } },
    { $sort: { empty: -1, _id: 1 } },
    { $limit: limit },
  ]).option({ maxTimeMS: 4000 })
  return rows.map(({ _id, branchId, name, unit, quantity, minimumThreshold, empty }) => ({
    id: _id, branchId, type: 'stock', name, unit, quantity, minimumThreshold, empty,
    rank: empty ? 2 : 5, sortDate: '',
  }))
}

async function reviewAlerts(user, scope, today) {
  const rows = await ProductionSubmission.find({ ...submissionScope(user, scope), submittedBy: { $ne: user._id } },
    'branchId createdAt payload.type payload.quantity payload.unit')
    .sort({ createdAt: 1, _id: 1 }).limit(limit).maxTimeMS(4000).lean()
  const olderThan = new Date(Date.parse(today) - 2 * dayMs).toISOString().slice(0, 10)
  return rows.map(({ _id, branchId, createdAt, payload }) => {
    const submittedOn = cropDate(createdAt)
    return {
      id: _id, branchId, type: 'review', product: payload.type, quantity: payload.quantity, unit: payload.unit,
      submittedOn, rank: submittedOn <= olderThan ? 4 : 6, sortDate: createdAt.toISOString(),
    }
  })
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
  const through = new Date(Date.parse(today) + 6 * dayMs).toISOString().slice(0, 10)
  const alerts = (await Promise.all([
    orders && branchIds.length ? orderAlerts(scope.farmId, branchIds, today, through) : [],
    stock ? inventoryAlerts(scope.farmId, selected ? branchIds : [...branchIds, null]) : [],
    reviews && branchIds.length ? reviewAlerts(user, { ...scope, branchId: { $in: branchIds } }, today) : [],
  ])).flat()
  alerts.sort((a, b) => a.rank - b.rank || a.sortDate.localeCompare(b.sortDate) ||
    String(a.id).localeCompare(String(b.id)))
  return {
    today, through, asOf: now,
    alerts: alerts.slice(0, limit).map(({ rank, sortDate, ...alert }) => ({
      ...alert, branchName: names.get(String(alert.branchId)) ?? null,
    })),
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
