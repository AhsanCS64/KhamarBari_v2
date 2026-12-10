import { Animal } from '../models/Animal.js'
import { adjustHabitat, reject, scoped, writeRecord } from './herdRecords.js'
import { z } from 'zod'
import { Production } from '../models/Production.js'
import { Enclosure } from '../models/Enclosure.js'

const HEADCOUNT_INCREASE_TYPES = new Set(['birth'])
const HEADCOUNT_DECREASE_TYPES = new Set(['death', 'slaughter'])

const createSchema = z.object({
  type: z.string().min(1),
  animalId: z.string().optional().nullable(),
  enclosureId: z.string().optional().nullable(),
  animalName: z.string().optional(),
  speciesId: z.string().optional().nullable(),
  meatType: z.string().optional().nullable(),
  meatYieldKg: z.coerce.number().nonnegative().optional().nullable(),
  date: z.string().min(1),
  session: z.string().optional().nullable(),
  quantity: z.coerce.number().nonnegative(),
  unit: z.string().min(1),
  quality: z.string().optional(),
  recorder: z.string().optional(),
  notes: z.string().optional(),
  branchId: z.string().optional().nullable(),
})

function getHeadcountDelta(record) {
  const quantity = Number(record.quantity || 0)
  if (HEADCOUNT_INCREASE_TYPES.has(record.type)) return quantity
  if (HEADCOUNT_DECREASE_TYPES.has(record.type)) return -quantity
  return 0
}

export async function listProduction(req, res, next) {
  try {
    const { branchId, type, search, dateFrom, dateTo } = req.query
    const filter = { farmId: req.user.farmId }
    if (req.user.role === 'manager' && req.user.branchId) filter.branchId = req.user.branchId
    else if (branchId) filter.branchId = branchId

    if (type) filter.type = type
    if (search) {
      filter.$or = [
        { animalName: { $regex: search, $options: 'i' } },
        { notes: { $regex: search, $options: 'i' } },
        { recorder: { $regex: search, $options: 'i' } },
      ]
    }
    if (dateFrom || dateTo) {
      filter.date = {}
      if (dateFrom) filter.date.$gte = dateFrom
      if (dateTo) filter.date.$lte = dateTo
    }

    const production = await Production.find(filter).sort({ date: -1 })
    res.json({ production })
  } catch (err) { next(err) }
}

async function writeProduction(req, operation) {
  return writeRecord(async session => {
    const filter = { ...scoped(req.user), _id: req.params.id }
    const row = operation === 'create' ? new Production({ farmId: req.user.farmId })
      : await Production.findOne(filter).session(session)
    if (!row) reject(404, 'Production record not found')

    const oldId = row.enclosureId
    const oldDelta = getHeadcountDelta(row)
    if (row.retiredAnimal) {
      const restored = await Animal.updateOne({ ...scoped(req.user), _id: row.animalId, status: 'dead' }, { status: 'active' }, { session })
      if (!restored.modifiedCount) reject(409, 'The linked animal can no longer be restored')
    }
    let newDelta = 0
    let newId = null
    if (operation !== 'delete') {
      const schema = operation === 'create' ? createSchema : createSchema.partial()
      row.set(schema.parse(req.body))
      if (scoped(req.user).branchId) {
        if (row.branchId && String(row.branchId) !== String(req.user.branchId)) reject(403, 'Branch mismatch')
        row.branchId = req.user.branchId
      }
      newDelta = getHeadcountDelta(row)
      if (row.quantity <= 0 || ((newDelta || row.unit === 'head' || row.type === 'egg') && !Number.isInteger(row.quantity))) reject(400, 'Enter a positive quantity and a whole number for headcount or eggs')
      row.retiredAnimal = false
      if (row.animalId) {
        const animal = await Animal.findOne({ ...scoped(req.user), _id: row.animalId }).session(session)
        if (!animal || (animal.status !== 'active' && (operation === 'create' || row.isModified('animalId') || newDelta < 0))) reject(409, 'Choose an active animal')
        if (row.enclosureId && String(row.enclosureId) !== String(animal.enclosureId)) reject(409, 'Animal belongs to another habitat')
        if (row.branchId && String(animal.branchId) !== String(row.branchId)) reject(409, 'Animal belongs to another branch')
        row.enclosureId = row.enclosureId || animal.enclosureId
        row.branchId = animal.branchId
        row.animalName = animal.tag
        if (newDelta < 0) {
          if (row.quantity !== 1) reject(400, 'A tagged animal represents one head')
          animal.status = 'dead'
          await animal.save({ session })
          row.retiredAnimal = true
        }
      }
      newId = row.enclosureId
      if (newId) {
        const habitat = await Enclosure.findOne({ ...scoped(req.user), _id: newId }).session(session)
        if (!habitat || (row.branchId && String(row.branchId) !== String(habitat.branchId))) reject(409, 'Choose a habitat in this branch')
        row.branchId = habitat.branchId
      }
      await row.save({ session })
    } else {
      await row.deleteOne({ session })
    }
    if (String(oldId) === String(newId)) {
      if (newDelta !== oldDelta) await adjustHabitat(newId, newDelta - oldDelta, req.user, session)
    } else {
      if (oldDelta) await adjustHabitat(oldId, -oldDelta, req.user, session)
      if (newDelta) await adjustHabitat(newId, newDelta, req.user, session)
    }
    return row
  })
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
