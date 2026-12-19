import { z } from 'zod'
import { Sale } from '../models/Sale.js'
import { Production } from '../models/Production.js'
import { Enclosure } from '../models/Enclosure.js'
import { Branch } from '../models/Branch.js'
import { STOCK_UNITS, outputItem, outputQuantity, outputTypes } from '../controllers/productionStock.js'

export const rankingInput = z.object({
  by: z.enum(['product', 'enclosure', 'branch', 'day']),
  metric: z.enum(['quantity', 'revenue', 'received', 'outstanding', 'entries']),
  direction: z.enum(['highest', 'lowest']).default('highest'),
  unit: z.enum(['kg', 'L', 'pcs', 'head']).optional(),
  item: z.enum([...Object.keys(STOCK_UNITS), 'animal']).optional(),
}).strict()

export function validRanking({ sections, ranking, alerts, summary, product, species }) {
  if (sections.length !== 1 || product || species || alerts || summary) return false
  const [source] = sections
  if (source === 'sales') return true
  return source === 'production' && ['quantity', 'entries'].includes(ranking.metric)
    && ranking.item !== 'animal' && ranking.unit !== 'head'
}

const units = { ...STOCK_UNITS, animal: 'head' }
const unitForItem = { $switch: {
  branches: Object.entries(units).map(([item, unit]) => ({ case: { $eq: ['$item', item] }, then: unit })),
  default: null,
} }
const crop = { $eq: ['$item', 'harvest'] }
const fields = { quantity: '$amount', revenue: '$total', received: '$paidAmount', outstanding: '$outstanding', entries: 1 }
const deadline = { maxTimeMS: 4000, allowDiskUse: false }

// No client expressions, collection names, sort paths, or tenant identifiers enter this pipeline.
export function rankingPipeline(scope, date, source, ranking) {
  const { by, metric, direction, unit, item } = ranking
  const sales = source === 'sales'
  const group = {
    product: { item: '$item', crop: { $cond: [crop, { $ifNull: ['$cropKey', '$cropName'] }, null] } },
    enclosure: '$enclosureId', branch: '$branchId', day: '$date',
  }[by]
  const knownProduct = { $in: ['$item', Object.keys(units)] }
  const attributed = by === 'product' ? knownProduct : { $ne: [{ $ifNull: [group, null] }, null] }
  const eligible = metric === 'quantity' ? { $and: [attributed, knownProduct] } : attributed
  const sort = direction === 'lowest' ? 1 : -1
  return [
    { $match: { ...scope, date, ...(!sales && { type: { $in: outputTypes } }) } },
    { $set: {
      item: sales ? '$itemType' : outputItem,
      amount: sales ? '$quantity' : outputQuantity,
    } },
    { $match: { amount: { $gt: 0 }, ...(item && { item }) } },
    { $set: { measure: unitForItem } },
    ...(unit ? [{ $match: { measure: unit } }] : []),
    { $group: {
      _id: {
        key: { $cond: [eligible, group, null] },
        unit: metric === 'quantity' ? '$measure' : null,
      },
      value: { $sum: fields[metric] },
      entries: { $sum: 1 },
      ...(by === 'enclosure' && { label: { $max: '$enclosureName' } }),
      ...(by === 'product' && { label: { $max: { $cond: [crop, '$cropName', null] } } }),
    } },
    { $facet: {
      leaders: [
        { $match: { '_id.key': { $ne: null } } },
        { $sort: { value: sort, '_id.key': 1, '_id.unit': 1 } },
        { $limit: 11 },
      ],
      coverage: [
        { $group: {
          _id: { $ne: ['$_id.key', null] }, entries: { $sum: '$entries' },
          units: { $addToSet: '$_id.unit' }, groups: { $sum: 1 },
          ...(metric !== 'quantity' && { value: { $sum: '$value' } }),
        } },
      ],
    } },
  ]
}

const safeLabel = value => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069*]/gu, ' ').trim().slice(0, 100) : ''

export async function readRanking(scope, date, source, ranking) {
  const model = source === 'sales' ? Sale : Production
  const [result] = await model.aggregate(rankingPipeline(scope, date, source, ranking)).option(deadline)
  const { leaders = [], coverage = [] } = result || {}
  const included = coverage.find(r => r._id === true)
  const skipped = coverage.find(r => r._id === false)
  const rows = leaders.slice(0, 10)
  const names = new Map()
  if (rows.length && ['enclosure', 'branch'].includes(ranking.by)) {
    const isBranch = ranking.by === 'branch'
    const labels = isBranch ? Branch : Enclosure
    const ids = rows.map(row => row._id.key)
    const records = await labels.find({
      ...(isBranch ? { farmId: scope.farmId } : scope), _id: { $in: ids },
    }, 'name').maxTimeMS(deadline.maxTimeMS).lean()
    for (const record of records) names.set(String(record._id), record.name)
  }
  return {
    groups: included?.groups || 0,
    mixedUnits: (included?.units.length || 0) > 1,
    skipped: skipped?.entries || 0,
    skippedValue: skipped?.value,
    moreTied: leaders.length > 10 && leaders[10].value === leaders[0].value,
    rows: rows.map(({ _id: { key, unit }, label, value, entries }) => ({
      item: ranking.by === 'product' ? key.item : undefined,
      name: safeLabel(ranking.by === 'day' ? key : names.get(String(key)) || label),
      unit, value, entries,
    })),
  }
}
