import { canAccess } from '../utils/access.js'
import { recordAllocations } from './recordAllocations.js'
import mongoose from 'mongoose'
import { z } from 'zod'
import { Animal } from '../models/Animal.js'
import { Production } from '../models/Production.js'
import { Enclosure } from '../models/Enclosure.js'
import { adjustHabitat, checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { ACTIVITY_SPECIES, FEMALE_ACTIVITIES, PRODUCTION_UNITS, headcountDelta, meatCategory } from './productionRules.js'
import { checkStock, checkSourceStock, lockStock, productionOutput } from './productionStock.js'
import { limitQuery, literalSearch, objectId, pageQuery, searchQuery } from './recordFilters.js'
import { cropDate, getCropCycle, touchCropCycle, validateCropEntry } from './cropRecords.js'
import { assignProduction } from './buyerOrderController.js'

const types = z.enum(Object.keys(PRODUCTION_UNITS))
const dateKey = z.string().date()
export const productionInput = z.object({
  type: types,
  animalId: objectId.nullish(),
  enclosureId: objectId.nullish(),
  date: dateKey,
  session: z.enum(['morning', 'evening', 'full']).nullish(),
  quantity: z.coerce.number().positive().finite(),
  unit: z.string().min(1),
  quality: z.string().optional(),
  recorder: z.string().optional(),
  notes: z.string().optional(),
  meatYieldKg: z.coerce.number().positive().finite().nullish(),
  harvestedHeads: z.coerce.number().int().positive().safe().nullish(),
  branchId: objectId.nullish(),
})
const cropInput = productionInput.pick({ date: true, quantity: true, recorder: true, notes: true })
const splitInput = z.array(z.object({
  orderId: objectId, itemId: objectId, quantity: z.number().positive().finite(),
})).default([])

async function addHabitatNames(rows, farmId) {
  const ids = [...new Set(rows.filter(row => row.enclosureId && !row.enclosureName).map(row => String(row.enclosureId)))]
  if (!ids.length) return
  const habitats = await Enclosure.find({ farmId, _id: { $in: ids } }, 'name').lean()
  const names = new Map(habitats.map(row => [String(row._id), row.name]))
  for (const row of rows) row.enclosureName ||= names.get(String(row.enclosureId))
}

export async function listProduction(req, res, next) {
  try {
    const { branchId, type, search, dateFrom, dateTo, summary, page, limit } = z.object({
      branchId: objectId.or(z.literal('all')).optional(),
      type: z.string().max(64).optional(),
      search: searchQuery.optional(),
      dateFrom: dateKey.optional(),
      dateTo: dateKey.optional(),
      summary: z.enum(['totals', 'trend']).optional(),
      page: pageQuery.optional(),
      limit: limitQuery.default(12),
    }).parse(req.query)
    const filter = scoped(req.user)
    if (!filter.branchId && branchId && branchId !== 'all') filter.branchId = new mongoose.Types.ObjectId(branchId)
    if (type && type !== 'all') filter.type = type
    if (dateFrom || dateTo) filter.date = { ...(dateFrom && { $gte: dateFrom }), ...(dateTo && { $lte: dateTo }) }
    if (search) {
      const match = literalSearch(search)
      const habitats = await Enclosure.find({ ...scoped(req.user), name: match }, '_id').lean()
      filter.$or = [
        { animalName: match }, { enclosureName: match }, { notes: match }, { recorder: match },
        { cropName: match }, { cropFieldName: match }, { meatType: match }, { speciesId: match },
        { enclosureId: { $in: habitats.map(row => row._id) } },
      ]
    }

    if (summary) {
      const groups = await Production.aggregate([
        { $match: filter },
        { $group: {
          _id: summary === 'trend' ? '$date' : '$type',
          quantity: { $sum: '$quantity' },
          meatYieldKg: { $sum: '$meatYieldKg' },
          yieldCount: { $sum: { $cond: [{ $isNumber: '$meatYieldKg' }, 1, 0] } },
          count: { $sum: 1 },
        } },
      ])
      return res.json({ groups })
    }
    const query = Production.find(filter).sort({ date: -1, _id: -1 }).lean()
    const [production, total] = page ? await Promise.all([
      query.skip((page - 1) * limit).limit(limit), Production.countDocuments(filter),
    ]) : [await query, undefined]
    await addHabitatNames(production, req.user.farmId)
    if (canAccess(req.user, 'tracker')) {
      const allocations = await recordAllocations(scoped(req.user), production)
      for (const row of production) row.allocation = allocations.get(String(row._id))
    }
    res.json({ production, total })
  } catch (err) { next(err) }
}

async function resolveSource(row, user, session) {
  row.branchId = await checkBranch(row.branchId, user, session)
  let animal
  let habitat
  if (row.animalId) {
    animal = await Animal.findOne({ ...scoped(user), _id: row.animalId, status: 'active' }).session(session)
    if (!animal) reject(409, 'Choose an active animal')
    if (row.enclosureId && String(row.enclosureId) !== String(animal.enclosureId)) reject(409, 'Animal belongs to another habitat')
    if (row.branchId && String(row.branchId) !== String(animal.branchId)) reject(409, 'Animal belongs to another branch')
    if (FEMALE_ACTIVITIES.has(row.type) && animal.gender === 'male') reject(400, 'Choose an eligible female animal')
    row.enclosureId = animal.enclosureId
    row.branchId = animal.branchId
  }
  if (row.enclosureId) {
    habitat = await Enclosure.findOne({ ...scoped(user), _id: row.enclosureId }).session(session)
    if (!habitat || (row.branchId && String(row.branchId) !== String(habitat.branchId))) reject(409, 'Choose a habitat in this branch')
    row.branchId = habitat.branchId
  }
  if (row.type !== 'harvest' && !habitat && !animal) reject(400, 'Choose a habitat or a tagged animal')
  const species = animal?.species || habitat?.speciesId
  const compatible = ACTIVITY_SPECIES[row.type]
  if (species && compatible && !compatible.includes(species)) reject(400, 'Species is incompatible with this activity')
  if (animal && habitat && animal.species !== habitat.speciesId) reject(409, 'Animal species does not match the habitat')

  row.animalName = animal?.tag || ''
  row.enclosureName = habitat?.name || ''
  row.speciesId = species || null
  row.meatType = row.type === 'slaughter' ? meatCategory(species)
    : row.type === 'harvest' && species ? 'fish' : null
  if (animal) {
    if (headcountDelta(row) < 0) {
      animal.status = 'dead'
      await animal.save({ session })
      row.retiredAnimal = true
    } else {
      // Keep eligibility and the tag reference stable until the record commits.
      await Animal.updateOne({ _id: animal._id }, { $inc: { __v: 1 } }, { session, timestamps: false })
    }
  }
}

export async function writeProduction(req, operation, cropCycleId = null, currentSession = null) {
  const scope = scoped(req.user)
  const assignments = operation === 'create' && !currentSession && !cropCycleId
    ? splitInput.parse(req.body.assignments) : []
  const schema = cropCycleId ? cropInput : productionInput
  const input = operation === 'delete' ? null : (operation === 'create' ? schema : schema.partial()).parse(req.body)
  const write = async session => {
    const cycle = cropCycleId ? await getCropCycle(objectId.parse(cropCycleId), req.user, session) : null
    const row = operation === 'create' ? new Production({ farmId: req.user.farmId })
      : await Production.findOne({ ...scope, _id: req.params.id }).session(session)
    if (!row || (cycle && !row.isNew && String(row.cropCycleId) !== String(cycle._id))) reject(404, 'Production record not found')
    if (row.cropCycleId && !cycle) reject(409, 'Manage this harvest from its crop cycle')
    const oldId = row.enclosureId
    const oldDelta = row.isNew ? 0 : headcountDelta(row)
    const oldAnimalId = row.animalId
    const oldOutput = row.isNew ? null : productionOutput(row)
    const original = oldOutput && row.toObject()
    if (input) row.set(input)
    if (input?.date && row.isModified('date') && row.date > cropDate()) reject(400, 'Use a date on or before today for actual production')
    if (cycle) {
      if (input) {
        if (!['growing', 'completed'].includes(cycle.status)) reject(409, 'Choose a planted crop cycle')
        validateCropEntry(cycle, row.date)
        row.set({
          type: 'harvest', unit: 'kg', branchId: cycle.branchId, cropCycleId: cycle._id,
          cropKey: cycle.cropKey, cropName: cycle.cropName, cropFieldName: cycle.fieldName,
        })
      }
      await touchCropCycle(cycle, session)
    }
    const locationChanged = row.isNew || ['type', 'branchId', 'enclosureId', 'animalId'].some(field => row.isModified(field))
    if (input && row.type !== 'harvest') row.harvestedHeads = null
    if (input && locationChanged && row.type === 'harvest' && row.animalId && row.harvestedHeads == null) row.harvestedHeads = 1
    const newDelta = input ? headcountDelta(row) : 0
    const sourceChanged = locationChanged || Boolean(input && row.animalId && (newDelta < 0) !== (oldDelta < 0))
    if (input && (sourceChanged || row.isModified('quantity') || row.isModified('unit') || row.isModified('harvestedHeads'))) {
      const unit = PRODUCTION_UNITS[row.type]
      if (!unit || row.unit !== unit) reject(400, 'Use the unit assigned to this activity')
      if (row.quantity <= 0 || ((unit === 'head' || row.type === 'egg') && !Number.isInteger(row.quantity))) {
        reject(400, 'Enter a positive quantity and use whole numbers for headcount or eggs')
      }
      if (row.animalId && newDelta < -1) reject(400, 'A tagged animal represents one head')
      if (row.harvestedHeads && !row.enclosureId && !row.animalId) reject(400, 'Choose an aquatic habitat or a tagged animal to record harvested headcount')
      if (!sourceChanged && newDelta !== oldDelta && !row.enclosureId && !row.animalId) reject(400, 'Choose a habitat or a tagged animal')
    }

    if (row.retiredAnimal && (!input || sourceChanged)) {
      const restored = await Animal.updateOne({ ...scope, _id: oldAnimalId, status: 'dead' }, { status: 'active' }, { session })
      if (!restored.modifiedCount) reject(409, 'The linked animal can no longer be restored')
      row.retiredAnimal = false
    }
    if (input && sourceChanged && !cycle) await resolveSource(row, req.user, session)
    if (input) {
      if (row.type !== 'slaughter') row.meatYieldKg = null
      if (row.type !== 'milk' && row.type !== 'egg') {
        row.session = null
        row.quality = ''
      }
    }

    const newId = input ? row.enclosureId : null
    if (String(oldId) === String(newId)) {
      if (sourceChanged || newDelta !== oldDelta) await adjustHabitat(newId, newDelta - oldDelta, req.user, session)
    } else {
      if (oldDelta) await adjustHabitat(oldId, -oldDelta, req.user, session)
      await adjustHabitat(newId, newDelta, req.user, session)
    }
    const newOutput = input ? productionOutput(row) : null
    const sameStock = oldOutput && newOutput && oldOutput.item === newOutput.item && oldOutput.cropKey === newOutput.cropKey &&
      String(oldOutput.branchId) === String(newOutput.branchId)
    const sourceReduced = oldOutput && oldId && (!sameStock || String(oldId) !== String(newId) || oldOutput.quantity > newOutput.quantity)
    if (sourceReduced || ((oldOutput || newOutput) && (!sameStock || oldOutput.quantity !== newOutput.quantity))) {
      await lockStock(row.farmId, session)
    }
    if (input) await row.save({ session })
    else await row.deleteOne({ session })
    if (assignments.length) await assignProduction(req, row, newOutput, assignments, session)
    if (oldOutput && (!sameStock || oldOutput.quantity > newOutput.quantity)) {
      await checkStock(row.farmId, oldOutput.branchId, oldOutput.item, session, oldOutput.cropKey)
      const allocation = (await recordAllocations(scope, [original], session)).get(String(row._id))
      if (allocation && allocation.quantity - allocation.unassigned > (sameStock ? newOutput.quantity : 0) + 1e-9) {
        reject(409, 'Release the linked order assignments before reducing or removing this production.')
      }
    }
    if (sourceReduced) await checkSourceStock(row.farmId, oldOutput.branchId, oldId, oldOutput.item, session)
    return row
  }
  return currentSession ? write(currentSession) : writeRecord(write)
}

export async function createProduction(req, res, next) {
  try { res.status(201).json({ production: await writeProduction(req, 'create') }) } catch (err) { next(err) }
}

export async function updateProduction(req, res, next) {
  try { res.json({ production: await writeProduction(req, 'update') }) } catch (err) { next(err) }
}

export async function deleteProduction(req, res, next) {
  try {
    await writeProduction(req, 'delete')
    res.json({ message: 'Record deleted' })
  } catch (err) { next(err) }
}
