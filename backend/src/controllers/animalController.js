import { adjustHabitat, reject, scoped, writeRecord } from './herdRecords.js'
import { z } from 'zod'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'

const createSchema = z.object({
  tag: z.string().trim().min(1),
  name: z.string().optional(),
  species: z.string().min(1),
  breed: z.string().optional(),
  gender: z.enum(['male', 'female', 'unknown']).optional(),
  dob: z.string().optional(),
  purchaseDate: z.string().optional(),
  purchasePrice: z.coerce.number().nonnegative().optional(),
  weight: z.coerce.number().nonnegative().optional(),
  health: z.enum(['healthy', 'watch', 'treatment', 'quarantine']).optional(),
  source: z.string().optional(),
  notes: z.string().optional(),
  branchId: z.string().nullable().optional(),
  enclosureId: z.string().optional().nullable(),
})

const updateSchema = createSchema.partial().extend({
  status: z.enum(['active', 'sold', 'dead']).optional(),
})

// GET /api/animals
export async function listAnimals(req, res, next) {
  try {
    const { branchId, enclosureId, search, status } = req.query
    const filter = { farmId: req.user.farmId }

    // Branch scoping (from query param, or enforced by role)
    if (req.user.role === 'manager' && req.user.branchId) {
      filter.branchId = req.user.branchId
    } else if (branchId) {
      filter.branchId = branchId
    }

    if (status) filter.status = status
    if (enclosureId) filter.enclosureId = enclosureId
    if (search) {
      filter.$or = [
        { tag: { $regex: search, $options: 'i' } },
        { name: { $regex: search, $options: 'i' } },
        { species: { $regex: search, $options: 'i' } },
      ]
    }

    const animals = await Animal.find(filter).sort({ createdAt: -1 })
    res.json({ animals })
  } catch (err) {
    next(err)
  }
}

async function checkLocation(data, user, session) {
  if (scoped(user).branchId) {
    if (data.branchId && String(data.branchId) !== String(user.branchId)) reject(403, 'Branch mismatch')
    data.branchId = user.branchId
  }
  if (!data.enclosureId) return
  const habitat = await Enclosure.findOne({ ...scoped(user), _id: data.enclosureId }).session(session)
  if (!habitat) reject(404, 'Habitat not found')
  if (data.branchId && String(habitat.branchId) !== String(data.branchId)) reject(409, 'Habitat belongs to another branch')
  if (habitat.speciesId !== data.species) reject(409, 'Species does not match this habitat')
  data.branchId = habitat.branchId
}

export async function createAnimal(req, res, next) {
  try {
    const input = createSchema.extend({
      tags: z.array(z.string().trim().min(1)).min(1).max(100).optional(),
      alreadyCounted: z.boolean().optional(),
    }).parse(req.body)
    const { tags = [input.tag], alreadyCounted, ...fields } = input
    if (new Set(tags).size !== tags.length) reject(400, 'Each animal needs a distinct tag')
    const animal = await writeRecord(async (session) => {
      const data = { ...fields }
      await checkLocation(data, req.user, session)
      if (alreadyCounted && !data.enclosureId) reject(400, 'Choose a habitat to tag existing animals')
      const animals = await Animal.insertMany(tags.map(tag => ({ ...data, farmId: req.user.farmId, tag })), { session })
      await adjustHabitat(data.enclosureId, alreadyCounted ? 0 : tags.length, req.user, session)
      return animals[0]
    })
    res.status(201).json({ animal })
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'An animal with one of these tags already exists.' })
    next(err)
  }
}

export async function updateAnimal(req, res, next) {
  try {
    const patch = updateSchema.parse(req.body)
    const animal = await writeRecord(async session => {
      const row = await Animal.findOne({ ...scoped(req.user), _id: req.params.id }).session(session)
      if (!row) reject(404, 'Animal not found')
      const before = row.status === 'active' ? row.enclosureId : null
      row.set(patch)
      await checkLocation(row, req.user, session)
      await row.save({ session })
      const after = row.status === 'active' ? row.enclosureId : null
      if (String(before) !== String(after)) {
        await adjustHabitat(before, -1, req.user, session)
        await adjustHabitat(after, 1, req.user, session)
      }
      return row
    })
    res.json({ animal })
  } catch (err) { next(err) }
}

export async function deleteAnimal(req, res, next) {
  try {
    await writeRecord(async session => {
      const row = await Animal.findOneAndDelete({ ...scoped(req.user), _id: req.params.id }, { session })
      if (!row) reject(404, 'Animal not found')
      if (row.status === 'active') await adjustHabitat(row.enclosureId, -1, req.user, session)
    })
    res.json({ message: 'Animal deleted successfully' })
  } catch (err) { next(err) }
}
