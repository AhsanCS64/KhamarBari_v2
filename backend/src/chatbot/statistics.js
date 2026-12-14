import { User } from '../models/User.js'
import { Farm } from '../models/Farm.js'
import { STAFF_ROLES } from '../utils/access.js'
import { publishable } from './policy.js'

const valid = {
  status: 'active', deletedAt: null, isDeleted: { $ne: true }, isTest: { $ne: true },
  name: { $type: 'string', $regex: /\S/, $not: /^(?:test|demo|dummy|sample|sandbox|পরীক্ষা)(?:\d|\s|[-_]|$)/i },
  contact: /^01[3-9]\d{8}$/,
  email: { $not: /@(?:example\.(?:com|net|org)|localhost|[^@]+\.test)$/i },
}
const account = {
  ...valid, farmId: { $type: 'objectId' }, passwordHash: { $type: 'string', $regex: /\S/ },
  role: { $in: ['owner', 'admin', ...STAFF_ROLES] },
}
const farm = {
  ...valid, license: { $type: 'string', $regex: /\S.{2,}/, $not: /^(?:test|dummy|demo|sample)(?:\d|\s|[-_]|$)/i },
  ownerNid: /^(?:\d{10}|\d{13}|\d{17})$/,
}

// Neither pipeline accepts any visitor or model parameters. Inclusion projections
// keep the join small. Nothing but the final count leaves MongoDB.
const queries = {
  farms: () => Farm.aggregate([
    { $match: farm },
    { $lookup: { from: User.collection.name, localField: '_id', foreignField: 'farmId',
      pipeline: [{ $match: { ...account, role: 'owner' } }, { $limit: 1 }, { $project: { _id: 1 } }], as: 'owners' } },
    { $match: { 'owners.0': { $exists: true } } },
    { $group: { _id: { $toUpper: { $trim: { input: '$license' } } } } },
    { $count: 'total' },
  ]).option({ maxTimeMS: 1800 }),
  users: () => User.aggregate([
    { $match: account },
    { $lookup: { from: Farm.collection.name, localField: 'farmId', foreignField: '_id',
      pipeline: [{ $match: farm }, { $project: { _id: 1 } }], as: 'business' } },
    { $match: { 'business.0': { $exists: true } } },
    { $group: { _id: '$contact' } },
    { $count: 'total' },
  ]).option({ maxTimeMS: 1800 }),
}

export function createReader(sources = queries) {
  const cache = new Map()
  return async function read(metric) {
    if (metric !== 'farms' && metric !== 'users') return null
    const hit = cache.get(metric)
    if (hit && hit.expires > Date.now()) return hit.promise
    const promise = Promise.resolve().then(() => sources[metric]()).then(rows => {
      // MongoDB's $count produces no row for an empty result.
      if (Array.isArray(rows) && rows.length === 0) return publishable(0, metric)
      if (rows.length !== 1 || Object.keys(rows[0]).length !== 1) return null
      return publishable(rows[0].total, metric)
    }).catch(() => {
      cache.delete(metric)
      return null
    })
    cache.set(metric, { promise, expires: Date.now() + 180000 })
    return promise
  }
}
export const readPublicTotal = createReader()
