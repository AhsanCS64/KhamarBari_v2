import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { z } from 'zod'
import { Sale } from '../models/Sale.js'
import { Animal } from '../models/Animal.js'
import { Enclosure } from '../models/Enclosure.js'
import { Production } from '../models/Production.js'
import { adjustHabitat, checkBranch, reject, scoped, writeRecord } from './herdRecords.js'
import { checkStock, checkSourceStock, cropStock, lockStock, productionStock, sourceStock, stockReservations, STOCK_UNITS } from './productionStock.js'
import { literalSearch, objectId, searchQuery } from './recordFilters.js'

const createSchema = z.object({
  itemType: z.enum([...Object.keys(STOCK_UNITS), 'animal', 'other']),
  cropKey: z.string().trim().min(1).max(200).nullish(),
  animalId: objectId.nullish(),
  enclosureId: objectId.nullish(),
  description: z.string().optional(),
  date: z.string().date(),
  quantity: z.coerce.number().positive().finite(),
  unit: z.string().min(1),
  unitPrice: z.coerce.number().nonnegative().finite(),
  paidAmount: z.coerce.number().nonnegative().finite().optional(),
  buyer: z.string().trim().min(2),
  buyerContact: z.string().optional(),
  paymentStatus: z.enum(['paid', 'partial', 'unpaid']).optional(),
  paymentMethod: z.string().optional(),
  notes: z.string().optional(),
  branchId: objectId.nullish(),
})

export async function getSaleStock(req, res, next) {
  try {
    const { branchId } = z.object({
      branchId: objectId.or(z.enum(['all', 'unassigned'])).optional(),
    }).parse(req.query)
    const scope = scoped(req.user)
    if (!scope.branchId && branchId && branchId !== 'all') {
      scope.branchId = branchId === 'unassigned' ? null : new mongoose.Types.ObjectId(branchId)
    }
    const [stock, crops, sources, reservations] = await Promise.all([
      productionStock(scope), cropStock(scope), sourceStock(scope), stockReservations(scope),
    ])
    for (const { _id, quantity } of reservations) {
      const entry = _id.product === 'harvest' ? crops.find(row => row.key === _id.cropKey) : stock[_id.product]
      if (entry) {
        entry.reserved = (entry.reserved ?? 0) + quantity
        entry.available = Math.max(0, entry.available - quantity)
      }
    }
    for (const source of sources) (stock[source.item].sources ??= []).push({ enclosureId: source.enclosureId, remaining: source.remaining })
    stock.harvest.crops = crops.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    stock.harvest.available = crops.reduce((available, crop) => available + crop.available, 0)
    res.json({ stock })
  } catch (err) { next(err) }
}

export async function listSales(req, res, next) {
  try {
    const { branchId, itemType, paymentStatus, dateFrom, dateTo } = req.query
    const search = searchQuery.optional().parse(req.query.search)
    const filter = scoped(req.user)
    if (!filter.branchId && branchId && branchId !== 'all') filter.branchId = branchId
    if (itemType) filter.itemType = itemType
    if (paymentStatus) filter.paymentStatus = paymentStatus
    if (dateFrom || dateTo) filter.date = { ...(dateFrom && { $gte: dateFrom }), ...(dateTo && { $lte: dateTo }) }
    if (search) {
      const match = literalSearch(search)
      filter.$or = ['buyer', 'buyerContact', 'invoiceNo', 'notes', 'animalName', 'enclosureName', 'cropName'].map(field => ({ [field]: match }))
    }

    const sales = await Sale.find(filter).sort({ date: -1, _id: -1 }).lean()
    const habitats = [...new Set(sales.filter(row => row.enclosureId && !row.enclosureName).map(row => String(row.enclosureId)))]
    const animals = [...new Set(sales.filter(row => row.animalId && !row.animalName).map(row => String(row.animalId)))]
    const [names, tags] = await Promise.all([
      habitats.length ? Enclosure.find({ farmId: req.user.farmId, _id: { $in: habitats } }, 'name').lean() : [],
      animals.length ? Animal.find({ farmId: req.user.farmId, _id: { $in: animals } }, 'tag').lean() : [],
    ])
    const byHabitat = new Map(names.map(row => [String(row._id), row.name]))
    const byAnimal = new Map(tags.map(row => [String(row._id), row.tag]))
    for (const sale of sales) {
      sale.enclosureName ||= byHabitat.get(String(sale.enclosureId))
      sale.animalName ||= byAnimal.get(String(sale.animalId))
    }
    res.json({ sales })
  } catch (err) { next(err) }
}

async function resolveSource(sale, user, session) {
  sale.branchId = await checkBranch(sale.branchId, user, session)
  sale.animalName = ''
  sale.enclosureName = ''
  if (sale.itemType !== 'animal') {
    sale.animalId = null
    if (!sale.enclosureId) return
    if (!Object.hasOwn(STOCK_UNITS, sale.itemType) || sale.itemType === 'harvest') reject(400, 'This product does not use an enclosure')
    const source = await Enclosure.findOne({ ...scoped(user), branchId: sale.branchId, _id: sale.enclosureId }).session(session)
    if (!source) reject(409, 'Choose a source enclosure in this branch')
    sale.enclosureName = source.name
    return
  }

  if (sale.animalId) {
    const animal = await Animal.findOne({ ...scoped(user), _id: sale.animalId, status: 'active' }).session(session)
    if (!animal) reject(409, 'Choose an active animal')
    if (sale.enclosureId && String(sale.enclosureId) !== String(animal.enclosureId)) reject(409, 'Animal belongs to another habitat')
    if (sale.branchId && String(sale.branchId) !== String(animal.branchId)) reject(409, 'Animal belongs to another branch')
    sale.enclosureId = animal.enclosureId
    sale.branchId = animal.branchId
    sale.animalName = animal.tag
    animal.status = 'sold'
    await animal.save({ session })
  }
  if (sale.enclosureId) {
    const habitat = await Enclosure.findOne({ ...scoped(user), _id: sale.enclosureId }).session(session)
    if (!habitat || (sale.branchId && String(sale.branchId) !== String(habitat.branchId))) reject(409, 'Choose a habitat in this branch')
    sale.branchId = habitat.branchId
    sale.enclosureName = habitat.name
  }
  if (!sale.enclosureId && !sale.animalId) reject(400, 'Choose a habitat or a tagged animal')
}

async function writeSale(req, operation) {
  const scope = scoped(req.user)
  const input = operation === 'delete' ? null : (operation === 'create' ? createSchema : createSchema.partial()).parse(req.body)
  return writeRecord(async session => {
    const row = operation === 'create'
      ? new Sale({ farmId: req.user.farmId, invoiceNo: 'INV-' + randomUUID().slice(0, 12).toUpperCase() })
      : await Sale.findOne({ ...scope, _id: req.params.id }).session(session)
    if (!row) reject(404, 'Sale not found')
    if (row.buyerOrderId && !input) reject(409, 'This sale records a fulfilled buyer order')
    const oldType = row.itemType
    const oldQuantity = row.quantity
    const oldBranch = row.branchId
    const oldCrop = row.cropKey
    const oldId = oldType === 'animal' ? row.enclosureId : null
    const oldAnimal = oldType === 'animal' ? row.animalId : null
    if (input) row.set(input)
    if (input && !row.isNew && (row.isModified('itemType') || row.isModified('branchId')) && !Object.hasOwn(input, 'enclosureId')) {
      row.enclosureId = null
    }
    if (row.buyerOrderId && ['itemType', 'cropKey', 'branchId', 'quantity', 'unit', 'unitPrice', 'animalId', 'enclosureId']
      .some(field => row.isModified(field))) reject(409, 'The products and prices of a fulfilled order cannot be changed')
    if (input && row.itemType !== 'harvest') row.cropKey = null
    const sourceChanged = row.isNew || ['itemType', 'branchId', 'enclosureId', 'animalId', 'cropKey'].some(field => row.isModified(field))
    const isLive = input && row.itemType === 'animal'

    if (input) {
      if (sourceChanged || row.isModified('quantity') || row.isModified('unit')) {
        const unit = isLive ? 'head' : STOCK_UNITS[row.itemType]
        if (unit && row.unit !== unit) reject(400, 'Use the unit assigned to this item')
        if ((isLive || row.itemType === 'egg') && !Number.isInteger(row.quantity)) reject(400, 'Enter a whole number for headcount or eggs')
        if (isLive && row.animalId && row.quantity !== 1) reject(400, 'A tagged animal represents one head')
        if (isLive && !row.enclosureId && !row.animalId) reject(400, 'Choose a habitat or a tagged animal')
      }
      row.total = row.quantity * row.unitPrice
      if (!Number.isFinite(row.total)) reject(400, 'Enter a valid sale total')
      if (row.paymentStatus === 'paid') row.paidAmount = row.total
      if (row.paymentStatus === 'unpaid') row.paidAmount = 0
      if (row.paymentStatus === 'partial' && (!(row.paidAmount > 0) || row.paidAmount >= row.total)) {
        reject(400, 'Enter a partial payment between zero and the sale total')
      }
      row.outstanding = row.total - row.paidAmount
    }
    if (oldAnimal && (!input || sourceChanged)) {
      const restored = await Animal.updateOne({ ...scope, _id: oldAnimal, status: 'sold' }, { status: 'active' }, { session })
      if (!restored.modifiedCount) reject(409, 'The linked animal can no longer be restored')
    }
    if (input && sourceChanged) await resolveSource(row, req.user, session)

    const newId = isLive ? row.enclosureId : null
    const oldHeads = oldType === 'animal' ? oldQuantity : 0
    const newHeads = isLive ? row.quantity : 0
    if (String(oldId) === String(newId)) {
      if (sourceChanged || oldHeads !== newHeads) await adjustHabitat(newId, oldHeads - newHeads, req.user, session)
    } else {
      await adjustHabitat(oldId, oldHeads, req.user, session)
      await adjustHabitat(newId, -newHeads, req.user, session)
    }

    const usesStock = input && Object.hasOwn(STOCK_UNITS, row.itemType)
    const changesStock = sourceChanged || row.isModified('quantity')
    if ((!input || changesStock) && (usesStock || Object.hasOwn(STOCK_UNITS, oldType))) {
      await lockStock(row.farmId, session)
    }
    if (input && sourceChanged) {
      row.cropName = ''
      if (row.itemType === 'harvest' && row.cropKey) {
        const harvest = await Production.findOne({
          farmId: row.farmId, branchId: row.branchId, type: 'harvest', cropKey: row.cropKey,
        }, 'cropName').session(session)
        if (!harvest) reject(409, 'Choose a crop with harvest stock in this branch')
        row.cropName = harvest.cropName
      }
    }
    if (input) await row.save({ session })
    else await row.deleteOne({ session })
    if (usesStock && (oldType !== row.itemType || oldCrop !== row.cropKey || String(oldBranch) !== String(row.branchId) ||
        row.quantity > oldQuantity)) await checkStock(row.farmId, row.branchId, row.itemType, session, row.cropKey)
    if (usesStock && changesStock && row.enclosureId) {
      await checkSourceStock(row.farmId, row.branchId, row.enclosureId, row.itemType, session)
    }
    return row
  })
}

export async function createSale(req, res, next) {
  try { res.status(201).json({ sale: await writeSale(req, 'create') }) } catch (err) { next(err) }
}
export async function updateSale(req, res, next) {
  try { res.json({ sale: await writeSale(req, 'update') }) } catch (err) { next(err) }
}
export async function deleteSale(req, res, next) {
  try {
    await writeSale(req, 'delete')
    res.json({ message: 'Sale deleted' })
  } catch (err) { next(err) }
}
