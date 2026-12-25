import { adjustHabitat, reject, scoped, writeRecord } from './herdRecords.js'
import { z } from 'zod'
import { Types } from 'mongoose'
import { canAccess } from '../utils/access.js'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'
import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { ACTIVITY_SPECIES, FEMALE_ACTIVITIES, PRODUCTION_UNITS, meatCategory } from './productionRules.js'
import { limitQuery, literalSearch, objectId, pageQuery, searchQuery } from './recordFilters.js'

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

const maxPhotos = 8
const jpegPrefix = 'data:image/jpeg;base64,'
function jpegInput(maxBytes) {
  return z.string().max(jpegPrefix.length + 4 * Math.ceil(maxBytes / 3)).refine(value => {
    if (!value.startsWith(jpegPrefix)) return false
    const encoded = value.slice(jpegPrefix.length)
    if (encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return false
    const bytes = Buffer.from(encoded, 'base64')
    return bytes.length >= 5 && bytes.length <= maxBytes &&
      bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) &&
      bytes.readUInt16BE(bytes.length - 2) === 0xffd9
  }, 'Invalid JPEG image or file size')
}

const photoInput = z.object({
  kind: z.enum(['general', 'health']),
  note: z.string().trim().max(300).optional(),
  image: jpegInput(320 * 1024),
  thumbnail: jpegInput(32 * 1024).optional(),
})

function animalScope(req) {
  return { ...scoped(req.user), _id: objectId.parse(req.params.id) }
}

export async function getAnimal(req, res, next) {
  try {
    const animal = await Animal.findOne(animalScope(req)).select('+photos').lean()
    if (!animal) reject(404, 'Animal not found')
    res.set('Cache-Control', 'no-store').json({ animal })
  } catch (err) { next(err) }
}

export async function addAnimalPhoto(req, res, next) {
  try {
    const filter = animalScope(req)
    const photo = { ...photoInput.parse(req.body), _id: new Types.ObjectId(), addedAt: new Date() }
    const result = await Animal.updateOne({ ...filter, [`photos.${maxPhotos - 1}`]: { $exists: false } }, {
      $push: { photos: { $each: [photo], $position: 0 } },
    })
    if (!result.matchedCount) {
      if (!await Animal.exists(filter)) reject(404, 'Animal not found')
      reject(409, 'This animal already has eight photos')
    }
    res.status(201).json({ photo })
  } catch (err) { next(err) }
}

export async function deleteAnimalPhoto(req, res, next) {
  try {
    const photoId = objectId.parse(req.params.photoId)
    const result = await Animal.updateOne({ ...animalScope(req), 'photos._id': photoId }, {
      $pull: { photos: { _id: photoId } },
    })
    if (!result.matchedCount) reject(404, 'Photo not found')
    res.status(204).end()
  } catch (err) { next(err) }
}

// Photos are prepended. Older general photos may predate thumbnails or the gallery.
const registerPortrait = {
  $let: {
    vars: {
      portrait: { $arrayElemAt: [
        { $filter: { input: '$photos', as: 'photo', cond: { $eq: ['$$photo.kind', 'general'] } } },
        0,
      ] },
    },
    in: { $ifNull: ['$$portrait.thumbnail', { $ifNull: ['$$portrait.image', '$photo'] }] },
  },
}

// GET /api/animals
export async function listAnimals(req, res, next) {
  try {
    const { branchId, enclosureId, search, status, health, activity, page, limit, includePortrait } = z.object({
      branchId: objectId.or(z.literal('all')).optional(),
      enclosureId: objectId.optional(),
      search: searchQuery.optional(),
      status: z.enum(['active', 'sold', 'dead']).optional(),
      health: createSchema.shape.health,
      activity: z.enum(Object.keys(PRODUCTION_UNITS)).optional(),
      includePortrait: z.enum(['true', 'false']).optional(),
      page: pageQuery.optional(),
      limit: limitQuery.default(20),
    }).parse(req.query)
    const filter = scoped(req.user)
    if (!filter.branchId && branchId && branchId !== 'all') filter.branchId = branchId

    if (status) filter.status = status
    if (health) filter.health = health
    if (enclosureId) filter.enclosureId = enclosureId
    if (activity) {
      filter.status = 'active'
      if (ACTIVITY_SPECIES[activity]) filter.species = { $in: ACTIVITY_SPECIES[activity] }
      if (FEMALE_ACTIVITIES.has(activity)) filter.gender = { $ne: 'male' }
    }
    if (page && enclosureId) {
      const habitat = await Enclosure.findOne({ ...scoped(req.user), _id: enclosureId }, 'speciesId').lean()
      if (!habitat) return res.json({ animals: [], total: 0 })
      if (filter.species && !filter.species.$in.includes(habitat.speciesId)) return res.json({ animals: [], total: 0 })
      filter.species = habitat.speciesId
    }
    if (search) {
      filter.$or = [
        { tag: literalSearch(search) },
        { name: literalSearch(search) },
        { species: literalSearch(search) },
        { breed: literalSearch(search) },
      ]
    }

    if (!page && ['owner', 'admin', 'manager'].includes(req.user.role)) {
      return res.json({ animals: await Animal.find(filter).sort({ createdAt: -1, _id: -1 }) })
    }

    const fields = { tag: 1, name: 1, species: 1, breed: 1, gender: 1, health: 1, status: 1, branchId: 1, enclosureId: 1 }
    if (includePortrait === 'true' && canAccess(req.user, 'animals')) {
      fields.photo = registerPortrait
      res.set('Cache-Control', 'private, no-store')
    }
    const [animals, total] = await Promise.all([
      Animal.find(filter, fields)
        .sort({ tag: 1, _id: 1 }).skip(((page ?? 1) - 1) * limit).limit(limit).lean(),
      Animal.countDocuments(filter),
    ])
    res.json({ animals: animals.map(animal => ({ ...animal, meatType: meatCategory(animal.species) })), total })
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
      if ((row.isModified('status') || row.isModified('enclosureId') || row.isModified('branchId')) &&
          await hasRetirement(row, session)) reject(409, 'Change the linked sale or production record to restore or move this animal')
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
      if (await Production.exists({ farmId: row.farmId, animalId: row._id }).session(session) ||
          await Sale.exists({ farmId: row.farmId, animalId: row._id }).session(session)) reject(409, 'This animal has linked production or sale records')
      if (row.status === 'active') await adjustHabitat(row.enclosureId, -1, req.user, session)
    })
    res.json({ message: 'Animal deleted successfully' })
  } catch (err) { next(err) }
}

async function hasRetirement(animal, session) {
  const source = { farmId: animal.farmId, animalId: animal._id }
  return await Production.exists({ ...source, retiredAnimal: true }).session(session) ||
    await Sale.exists({ ...source, itemType: 'animal' }).session(session)
}
