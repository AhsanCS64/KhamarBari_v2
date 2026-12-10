import mongoose from 'mongoose'
import { z } from 'zod'
import { CropField } from '../models/CropField.js'
import { CropCycle, CROP_STATUSES } from '../models/CropCycle.js'
import { CropWork, CROP_WORK_TYPES } from '../models/CropWork.js'
import { Production } from '../models/Production.js'
import { checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { limitQuery, literalSearch, objectId, pageQuery, searchQuery } from './recordFilters.js'
import { cropDate, cropKey, getCropCycle, touchCropCycle, validateCropEntry } from './cropRecords.js'
import { writeProduction } from './productionController.js'

const date = z.string().date()
const name = z.string().trim().min(1).max(100)
const notes = z.string().trim().max(2000)
const numbers = z.number().finite().positive()
const branchQuery = objectId.or(z.literal('all')).optional()
const paging = z.object({ page: pageQuery.default(1), limit: limitQuery.default(12) })
const fieldInput = z.object({
  name,
  areaAcres: numbers.max(1000000),
  branchId: objectId.nullish(),
  location: z.string().trim().max(160).optional(),
  notes: notes.optional(),
})
const cycleInput = z.object({
  cropName: name,
  variety: z.string().trim().max(100).optional(),
  plannedPlantingOn: date.nullish(),
  expectedHarvestOn: date.nullish(),
  targetKg: numbers.nullish(),
  notes: notes.optional(),
})
const workInput = z.object({
  type: z.enum(CROP_WORK_TYPES), date, notes: notes.optional(),
})
const dueThrough = () => cropDate(new Date(Date.now() + 7 * 86400000))

function readScope(user, branchId) {
  const filter = scoped(user)
  if (!filter.branchId && branchId && branchId !== 'all') filter.branchId = new mongoose.Types.ObjectId(branchId)
  return filter
}

async function findPage(model, filter, sort, { page, limit }) {
  const [rows, total] = await Promise.all([
    model.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    model.countDocuments(filter),
  ])
  return { rows, total }
}

export async function getCropSummary(req, res, next) {
  try {
    const branchId = branchQuery.parse(req.query.branchId)
    const scope = readScope(req.user, branchId)
    const today = cropDate()
    const nextWeek = dueThrough()
    const [fields, [growing], [harvest]] = await Promise.all([
      CropField.countDocuments({ ...scope, archived: false }),
      CropCycle.aggregate([
        { $match: { ...scope, status: 'growing' } },
        { $group: {
          _id: null, count: { $sum: 1 }, areaAcres: { $sum: '$areaAcres' },
          due: { $sum: { $cond: [{ $and: [{ $ne: ['$expectedHarvestOn', null] }, { $lte: ['$expectedHarvestOn', nextWeek] }] }, 1, 0] } },
        } },
      ]),
      Production.aggregate([
        { $match: { ...scope, type: 'harvest', cropCycleId: { $type: 'objectId' }, date: { $gte: today.slice(0, 7) + '-01', $lte: today } } },
        { $group: { _id: null, kg: { $sum: '$quantity' } } },
      ]),
    ])
    res.json({ fields, growing: growing?.count ?? 0, areaAcres: growing?.areaAcres ?? 0, due: growing?.due ?? 0, monthKg: harvest?.kg ?? 0 })
  } catch (error) { next(error) }
}

export async function listCropFields(req, res, next) {
  try {
    const query = paging.extend({ branchId: branchQuery, search: searchQuery.optional(), archived: z.enum(['true', 'false']).default('false') }).parse(req.query)
    const filter = { ...readScope(req.user, query.branchId), archived: query.archived === 'true' }
    if (query.search) filter.$or = ['name', 'location'].map(key => ({ [key]: literalSearch(query.search) }))
    const { rows, total } = await findPage(CropField, filter, { name: 1, _id: 1 }, query)
    const active = await CropCycle.find({ ...scoped(req.user), fieldId: { $in: rows.map(row => row._id) }, status: 'growing' }, 'fieldId cropName').lean()
    const byField = new Map(active.map(row => [String(row.fieldId), row]))
    res.json({ rows: rows.map(row => ({ ...row, growing: byField.get(String(row._id)) ?? null })), total })
  } catch (error) { next(error) }
}

export async function saveCropField(req, res, next) {
  try {
    const creating = !req.params.id
    const input = (creating ? fieldInput : fieldInput.partial().extend({ archived: z.boolean().optional() })).parse(req.body)
    const field = await writeRecord(async session => {
      const scope = scoped(req.user)
      const row = creating ? new CropField(scope) : await CropField.findOne({ ...scope, _id: objectId.parse(req.params.id) }).session(session)
      if (!row) reject(404, 'Crop field not found')
      row.set(input)
      row.branchId = await checkBranch(row.branchId, req.user, session)
      row.nameKey = cropKey(row.name)
      if (!creating && row.isModified('branchId') && await CropCycle.exists({ farmId: scope.farmId, fieldId: row._id }).session(session)) {
        reject(409, 'A field with crop history stays in its original branch')
      }
      if (row.isModified('archived') && row.archived &&
          await CropCycle.exists({ farmId: scope.farmId, fieldId: row._id, status: { $in: ['planned', 'growing'] } }).session(session)) {
        reject(409, 'Finish or cancel the field’s open crop cycles before archiving')
      }
      await row.save({ session })
      if (!creating) {
        await CropCycle.updateMany({ farmId: scope.farmId, fieldId: row._id, status: 'planned' },
          { fieldName: row.name, areaAcres: row.areaAcres }, { session })
      }
      return row
    })
    res.status(creating ? 201 : 200).json({ field })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'A field with this name already exists in the branch' })
    next(error)
  }
}

export async function listCropCycles(req, res, next) {
  try {
    const query = paging.extend({
      branchId: branchQuery, search: searchQuery.optional(), status: z.enum(CROP_STATUSES).optional(), due: z.literal('true').optional(),
    }).parse(req.query)
    const filter = readScope(req.user, query.branchId)
    if (query.status) filter.status = query.status
    if (query.search) filter.$or = ['cropName', 'variety', 'fieldName'].map(key => ({ [key]: literalSearch(query.search) }))
    if (query.due) {
      filter.status = 'growing'
      filter.expectedHarvestOn = { $ne: null, $lte: dueThrough() }
    }
    res.json(await findPage(CropCycle, filter, query.due ? { expectedHarvestOn: 1, _id: 1 } : { updatedAt: -1, _id: -1 }, query))
  } catch (error) { next(error) }
}

export async function getCropDetail(req, res, next) {
  try {
    const cycle = await getCropCycle(objectId.parse(req.params.id), req.user)
    const [[harvest], field] = await Promise.all([
      Production.aggregate([
        { $match: { farmId: cycle.farmId, cropCycleId: cycle._id } },
        { $group: { _id: null, kg: { $sum: '$quantity' } } },
      ]),
      CropField.findOne({ ...scoped(req.user), _id: cycle.fieldId }, 'archived').lean(),
    ])
    res.json({ cycle, harvestedKg: harvest?.kg ?? 0, fieldArchived: field?.archived ?? true })
  } catch (error) { next(error) }
}

const transitions = {
  start: { from: ['planned'], to: 'growing' },
  finish: { from: ['growing'], to: 'completed' },
  cancel: { from: ['planned', 'growing'], to: 'cancelled' },
  reopen: { from: ['completed'], to: 'growing' },
}

export function applyCropTransition(cycle, action, plantedOn, today = cropDate()) {
  const transition = transitions[action]
  if (!transition.from.includes(cycle.status)) reject(409, 'This crop cycle has already changed')
  if (action === 'start') {
    if (!plantedOn || plantedOn > today) reject(400, 'Enter a planting date on or before today')
    cycle.plantedOn = plantedOn
  }
  cycle.status = transition.to
  cycle.closedOn = ['completed', 'cancelled'].includes(transition.to) ? today : null
}

export async function saveCropCycle(req, res, next) {
  try {
    const creating = !req.params.id
    const input = creating ? cycleInput.extend({ fieldId: objectId }).parse(req.body)
      : cycleInput.partial().extend({ action: z.enum(Object.keys(transitions)).optional(), plantedOn: date.optional() }).parse(req.body)
    const cycle = await writeRecord(async session => {
      const scope = scoped(req.user)
      const row = creating ? new CropCycle({ farmId: scope.farmId, fieldId: input.fieldId })
        : await getCropCycle(objectId.parse(req.params.id), req.user, session)
      const { action, plantedOn, ...patch } = input
      if (patch.cropName && row.status !== 'planned' && patch.cropName !== row.cropName) reject(409, 'The crop name is fixed after planting')
      row.set(patch)
      row.cropKey = cropKey(row.cropName)
      if (!action && plantedOn && plantedOn !== row.plantedOn) {
        if (!row.plantedOn || plantedOn > cropDate() || (row.closedOn && plantedOn > row.closedOn)) {
          reject(400, 'Use a planting date within the recorded cycle and on or before today')
        }
        if (await Production.exists({ farmId: scope.farmId, cropCycleId: row._id, date: { $lt: plantedOn } }).session(session) ||
            await CropWork.exists({ farmId: scope.farmId, cycleId: row._id, date: { $lt: plantedOn } }).session(session)) {
          reject(409, 'An existing harvest or field work entry is earlier than that date')
        }
        row.plantedOn = plantedOn
      }
      if (creating || action) {
        const field = await CropField.findOne({ ...scope, _id: row.fieldId }).session(session)
        if (!field) reject(404, 'Crop field not found')
        if (field.archived && (creating || ['start', 'reopen'].includes(action))) reject(409, 'Restore the field before starting a crop cycle')
        if (creating || action === 'start') {
          row.branchId = field.branchId
          row.fieldName = field.name
          row.areaAcres = field.areaAcres
        }
        if (action === 'cancel' && await Production.exists({ farmId: scope.farmId, cropCycleId: row._id }).session(session)) {
          reject(409, 'Complete this cycle to keep its recorded harvests')
        }
        if (action) applyCropTransition(row, action, plantedOn)
        if (['start', 'reopen'].includes(action) && await CropCycle.exists({
          farmId: scope.farmId, fieldId: field._id, status: 'growing', _id: { $ne: row._id },
        }).session(session)) reject(409, 'This field already has a growing crop. Complete it before starting another.')
        await CropField.updateOne({ _id: field._id }, { $inc: { __v: 1 } }, { session, timestamps: false })
      }
      const earliestHarvest = row.plantedOn || row.plannedPlantingOn
      if (row.expectedHarvestOn && earliestHarvest && row.expectedHarvestOn < earliestHarvest) {
        reject(400, 'Expected harvest must be on or after planting')
      }
      return row.save({ session })
    })
    res.status(creating ? 201 : 200).json({ cycle })
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'This field already has a growing crop. Complete it before starting another.' })
    next(error)
  }
}

export async function listCropEntries(req, res, next) {
  try {
    const query = paging.extend({ kind: z.enum(['harvests', 'work']).default('harvests') }).parse(req.query)
    const cycle = await getCropCycle(objectId.parse(req.params.id), req.user)
    const filter = { farmId: cycle.farmId }
    if (query.kind === 'harvests') filter.cropCycleId = cycle._id
    else filter.cycleId = cycle._id
    res.json(await findPage(query.kind === 'harvests' ? Production : CropWork, filter, { date: -1, _id: -1 }, query))
  } catch (error) { next(error) }
}

export function changeCropEntry(kind, operation) {
  return async (req, res, next) => {
    try {
      if (operation !== 'create') objectId.parse(req.params.id)
      const cycleId = objectId.parse(req.params.cycleId)
      const entry = kind === 'harvests' ? await writeProduction(req, operation, cycleId)
        : await writeRecord(async session => {
          const cycle = await getCropCycle(cycleId, req.user, session)
          const scope = { farmId: cycle.farmId, cycleId: cycle._id }
          const row = operation === 'create' ? new CropWork(scope)
            : await CropWork.findOne({ ...scope, _id: req.params.id }).session(session)
          if (!row) reject(404, 'Field work entry not found')
          if (operation === 'delete') return row.deleteOne({ session })
          row.set((row.isNew ? workInput : workInput.partial()).parse(req.body))
          validateCropEntry(cycle, row.date)
          await touchCropCycle(cycle, session)
          return row.save({ session })
        })
      res.status(operation === 'create' ? 201 : 200).json(operation === 'delete' ? { message: 'Entry deleted' } : { entry })
    } catch (error) { next(error) }
  }
}
