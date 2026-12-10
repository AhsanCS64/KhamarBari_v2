import { Animal } from '../models/Animal.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { reject, writeRecord } from './herdRecords.js'
import { z } from 'zod'
import { Enclosure } from '../models/Enclosure.js'
import { ACTIVITY_SPECIES, PRODUCTION_UNITS, meatCategory } from './productionRules.js'

const createSchema = z.object({
  type: z.string().min(1),
  name: z.string().min(1),
  barnId: z.string().optional(),
  speciesId: z.string().min(1),
  speciesNote: z.string().optional(),
  size: z.coerce.number().nonnegative(),
  capacity: z.coerce.number().int().positive(),
  occupied: z.coerce.number().int().nonnegative().optional(),
  sickCount: z.coerce.number().int().nonnegative().optional(),
  health: z.enum(['healthy', 'watch', 'treatment', 'quarantine']).optional(),
  notes: z.string().optional(),
  lastCheck: z.string().optional(),
  ageDays: z.coerce.number().nonnegative().optional(),
  branchId: z.string().optional().nullable(),
})

export async function listEnclosures(req, res, next) {
  try {
    const { branchId, type, search } = req.query
    const filter = { farmId: req.user.farmId }
    if (req.user.role === 'manager' && req.user.branchId) filter.branchId = req.user.branchId
    else if (branchId) filter.branchId = branchId
    if (type) filter.type = type
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { barnId: { $regex: search, $options: 'i' } },
        { speciesNote: { $regex: search, $options: 'i' } },
      ]
    }
    const enclosures = await Enclosure.find(filter).sort({ createdAt: -1 }).lean()
    if (req.query.includeCounts === 'true' && enclosures.length) {
      const counts = await Animal.aggregate([
        { $match: { farmId: req.user.farmId, status: 'active', enclosureId: { $in: enclosures.map(row => row._id) } } },
        { $group: { _id: '$enclosureId', count: { $sum: 1 } } },
      ])
      const byId = new Map(counts.map(row => [String(row._id), row.count]))
      for (const row of enclosures) {
        row.taggedCount = byId.get(String(row._id)) || 0
        row.productionTypes = Object.keys(PRODUCTION_UNITS).filter(type =>
          !ACTIVITY_SPECIES[type] || ACTIVITY_SPECIES[type].includes(row.speciesId))
        row.meatType = meatCategory(row.speciesId)
      }
    }
    res.json({ enclosures })
  } catch (error) {
    next(error)
  }
}

export async function createEnclosure(req, res, next) {
  try {
    const data = createSchema.parse(req.body)
    if (req.user.role === 'manager' && req.user.branchId) {
      if (data.branchId && data.branchId !== req.user.branchId.toString()) {
        return res.status(403).json({ error: 'You can only create enclosures for your assigned branch' })
      }
      data.branchId = req.user.branchId.toString()
    }
    if ((data.occupied || 0) > data.capacity || (data.sickCount || 0) > (data.occupied || 0)) reject(400, 'Invalid habitat counts')
    const enclosure = await Enclosure.create({ farmId: req.user.farmId, ...data })
    res.status(201).json({ enclosure })
  } catch (error) {
    next(error)
  }
}

export async function updateEnclosure(req, res, next) {
  try {
    const data = createSchema.partial().parse(req.body)
    const filter = { _id: req.params.id, farmId: req.user.farmId }
    if (req.user.role === 'manager' && req.user.branchId) {
      filter.branchId = req.user.branchId
      if (data.branchId && data.branchId !== req.user.branchId.toString()) {
        return res.status(403).json({ error: 'You can only update enclosures in your assigned branch' })
      }
      if ('branchId' in data) data.branchId = req.user.branchId
    }
    const enclosure = await writeRecord(async session => {
      const row = await Enclosure.findOne(filter).session(session)
      if (!row) reject(404, 'Enclosure not found')
      if (req.body.expectedUpdatedAt && row.updatedAt?.toISOString() !== req.body.expectedUpdatedAt) reject(409, 'Habitat changed. Reopen it before saving.')
      row.set(data)
      const tracked = await Animal.countDocuments({ farmId: req.user.farmId, enclosureId: row._id, status: 'active' }).session(session)
      if (row.occupied < tracked || row.occupied > row.capacity || row.sickCount > row.occupied) reject(409, 'Check capacity, tagged animals and sick headcount')
      if (row.isModified('speciesId') || row.isModified('branchId')) {
        const source = { farmId: req.user.farmId, enclosureId: row._id }
        if (tracked || await Animal.exists(source).session(session) ||
            await Production.exists(source).session(session) || await Sale.exists(source).session(session)) {
          reject(409, 'This habitat has linked animals, production or sales')
        }
        if (row.occupied) reject(409, 'Empty the habitat before changing its branch or species')
      }
      return row.save({ session })
    })
    res.json({ enclosure })
  } catch (error) {
    next(error)
  }
}

export async function deleteEnclosure(req, res, next) {
  try {
    const filter = { _id: req.params.id, farmId: req.user.farmId }
    if (req.user.role === 'manager' && req.user.branchId) filter.branchId = req.user.branchId
    const enclosure = await writeRecord(async session => {
      if (await Animal.exists({ farmId: req.user.farmId, enclosureId: req.params.id }).session(session)
        || await Production.exists({ farmId: req.user.farmId, enclosureId: req.params.id }).session(session)
        || await Sale.exists({ farmId: req.user.farmId, enclosureId: req.params.id }).session(session)) reject(409, 'This habitat has linked records')
      const row = await Enclosure.findOne(filter).session(session)
      if (row?.occupied) reject(409, 'Empty the habitat before deleting it')
      if (row) await row.deleteOne({ session })
      return row
    })
    if (!enclosure) return res.status(404).json({ error: 'Enclosure not found' })
    res.json({ message: 'Enclosure deleted' })
  } catch (error) {
    next(error)
  }
}
