import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { listAnimals } from '../src/controllers/animalController.js'
import { listEnclosures } from '../src/controllers/enclosureController.js'
import { createProduction, deleteProduction, listProduction } from '../src/controllers/productionController.js'
import { createSale, updateSale } from '../src/controllers/saleController.js'
import { Animal } from '../src/models/Animal.js'
import { Branch } from '../src/models/Branch.js'
import { Enclosure } from '../src/models/Enclosure.js'
import { Farm } from '../src/models/Farm.js'
import { Production } from '../src/models/Production.js'
import { Sale } from '../src/models/Sale.js'
import { BuyerOrder } from '../src/models/BuyerOrder.js'

const farmId = new mongoose.Types.ObjectId()
const branchId = new mongoose.Types.ObjectId()
const user = { farmId, branchId, role: 'manager' }
const date = '2026-12-10'

async function request(handler, options) {
  const result = { status: 200 }
  const response = {
    status(code) { result.status = code; return this },
    json(body) { result.body = body; return this },
  }
  await handler({ user, params: {}, ...options }, response, error => { throw error })
  return result
}

test('production trend scopes fish yield and headcount by branch, dates and literal search', async t => {
  t.mock.method(Enclosure, 'find', () => ({ lean: async () => [] }))
  t.mock.method(Production, 'aggregate', async ([{ $match }, { $group }]) => {
    assert.equal($match.branchId, branchId)
    assert.equal($match.farmId, farmId)
    assert.equal($match.type, 'slaughter')
    assert.deepEqual($match.date, { $gte: date, $lte: '2026-12-14' })
    assert.ok($match.$or.some(filter => filter.meatType?.$regex === 'fish'))
    assert.equal($group._id, '$date')
    assert.equal($group.quantity.$sum, '$quantity')
    assert.equal($group.meatYieldKg.$sum, '$meatYieldKg')
    return []
  })
  await request(listProduction, { query: {
    summary: 'trend', search: 'fish', type: 'slaughter', dateFrom: date, dateTo: '2026-12-14',
  } })
})

test('the animal register combines literal breed search with health and assigned branch', async t => {
  t.mock.method(Animal, 'countDocuments', async filter => {
    assert.equal(filter.branchId, branchId)
    assert.equal(filter.health, 'watch')
    assert.equal(filter.$or[3].breed.$regex, 'A\\.B')
    return 0
  })
  t.mock.method(Animal, 'find', () => ({
    sort() { return this }, skip() { return this }, limit() { return this }, lean: async () => [],
  }))
  await request(listAnimals, { query: { search: 'A.B', health: 'watch', page: '1', branchId: String(new mongoose.Types.ObjectId()) } })
  await assert.rejects(request(listAnimals, { query: { health: 'invalid' } }), { name: 'ZodError' })
})

test('enclosures include active tag and health counts within assigned branch', async t => {
  const id = new mongoose.Types.ObjectId()
  t.mock.method(Enclosure, 'find', () => ({
    sort() { return this }, lean: async () => [{ _id: id, speciesId: 'cow' }],
  }))
  t.mock.method(Animal, 'aggregate', async ([{ $match }]) => {
    assert.deepEqual($match, { farmId, branchId, status: 'active', enclosureId: { $in: [id] } })
    return [{ _id: id, count: 3, flagged: 1 }]
  })
  const result = await request(listEnclosures, { query: { includeCounts: 'true' } })
  assert.equal(result.body.enclosures[0].taggedCount, 3)
  assert.equal(result.body.enclosures[0].flaggedCount, 1)
})

test('activity lookup scopes tags by branch, enclosure, species and eligibility', async t => {
  const enclosureId = new mongoose.Types.ObjectId()
  const otherBranch = new mongoose.Types.ObjectId()
  t.mock.method(Enclosure, 'findOne', filter => {
    assert.equal(filter.branchId, branchId)
    return { lean: async () => ({ speciesId: 'buffalo' }) }
  })
  t.mock.method(Animal, 'countDocuments', async filter => {
    assert.equal(filter.branchId, branchId)
    assert.equal(filter.enclosureId, String(enclosureId))
    assert.equal(filter.status, 'active')
    assert.equal(filter.species, 'buffalo')
    assert.deepEqual(filter.gender, { $ne: 'male' })
    assert.equal(filter.$or[0].tag.$regex, 'B\\.50')
    return 5000
  })
  t.mock.method(Animal, 'find', () => ({
    sort() { return this },
    skip(count) { assert.equal(count, 4990); return this },
    limit(count) { assert.equal(count, 10); return this },
    lean: async () => [{ tag: 'B.5000', species: 'buffalo' }],
  }))
  const result = await request(listAnimals, {
    query: { activity: 'milk', branchId: String(otherBranch), enclosureId: String(enclosureId), search: 'B.50', page: '500', limit: '10' },
  })
  assert.equal(result.body.total, 5000)
  assert.equal(result.body.animals[0].tag, 'B.5000')
})

function mockHabitat(t, speciesId, occupied, tagged) {
  const session = {}
  const habitat = new Enclosure({ farmId, branchId, speciesId, type: 'pond', name: 'Pond', occupied, capacity: 100 })
  t.mock.method(mongoose.connection, 'transaction', async work => work(session))
  t.mock.method(Branch, 'exists', () => ({ session: async () => true }))
  t.mock.method(Enclosure, 'findOne', filter => {
    assert.equal(String(filter._id), String(habitat._id))
    return { session: async () => habitat }
  })
  t.mock.method(Animal, 'countDocuments', () => ({ session: async () => tagged }))
  t.mock.method(habitat, 'save', async () => habitat)
  return habitat
}

test('processing a tagged shrimp assigns seafood and retires exactly one animal', async t => {
  const habitat = mockHabitat(t, 'shrimp', 2, 1)
  const animal = new Animal({ farmId, branchId, enclosureId: habitat._id, species: 'shrimp', tag: 'SH-01' })
  t.mock.method(Animal, 'findOne', () => ({ session: async () => animal }))
  t.mock.method(animal, 'save', async () => animal)
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Production.prototype, 'save', async function () { return this })

  const { body, status } = await request(createProduction, {
    body: { type: 'slaughter', enclosureId: String(habitat._id), animalId: String(animal._id), date, quantity: 1, unit: 'head', meatYieldKg: 0.1, meatType: 'chicken_meat' },
  })
  assert.equal(status, 201)
  assert.equal(body.production.meatType, 'fish')
  assert.equal(body.production.animalName, 'SH-01')
  assert.equal(body.production.enclosureName, 'Pond')
  assert.equal(body.production.retiredAnimal, true)
  assert.equal(animal.status, 'dead')
  assert.equal(habitat.occupied, 1)
})

test('pond harvest adds kilograms to seafood stock and removes the recorded headcount', async t => {
  const habitat = mockHabitat(t, 'carp', 80, 1)
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Production.prototype, 'save', async function () { return this })
  const { body } = await request(createProduction, {
    body: { type: 'harvest', enclosureId: String(habitat._id), date, quantity: 12.5, unit: 'kg', harvestedHeads: 20 },
  })
  assert.equal(body.production.meatType, 'fish')
  assert.equal(body.production.quantity, 12.5)
  assert.equal(habitat.occupied, 60)
})

test('pond species cannot be used as a milk source', async t => {
  const habitat = mockHabitat(t, 'shrimp', 10, 0)
  await assert.rejects(request(createProduction, {
    body: { type: 'milk', enclosureId: String(habitat._id), date, quantity: 2, unit: 'L' },
  }), { statusCode: 400, message: 'Species is incompatible with this activity' })
  assert.equal(habitat.occupied, 10)
})

test('product sales can link to recorded enclosure output without removing any animals', async t => {
  const pen = new mongoose.Types.ObjectId()
  const session = {}
  const mockQuery = result => ({ session: async s => { assert.equal(s, session); return result } })
  t.mock.method(mongoose.connection, 'transaction', work => work(session))
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Enclosure, 'findOne', filter => {
    assert.deepEqual(filter, { farmId, branchId, _id: filter._id })
    return mockQuery(String(filter._id) === String(pen) ? { name: 'Layer shed' } : null)
  })
  t.mock.method(Sale.prototype, 'save', async function () { return this })
  t.mock.method(BuyerOrder, 'aggregate', () => mockQuery([]))
  t.mock.method(Production, 'aggregate', ([{ $match }]) => {
    assert.equal($match.farmId, farmId)
    assert.equal(String($match.branchId), String(branchId))
    if ($match.enclosureId) assert.equal(String($match.enclosureId), String(pen))
    return mockQuery([{ _id: 'egg', amount: $match.enclosureId ? 10 : 500 }])
  })
  let sold = 6
  t.mock.method(Sale, 'aggregate', () => mockQuery([{ _id: 'egg', amount: sold }]))
  const body = { itemType: 'egg', date, unit: 'pcs', quantity: 6, unitPrice: 10, buyer: 'Buyer', enclosureId: String(pen) }
  const ok = await request(createSale, { body })
  assert.equal(ok.body.sale.enclosureName, 'Layer shed')
  assert.equal(String(ok.body.sale.enclosureId), String(pen))
  assert.equal(ok.body.sale.animalId, null)
  sold = 11
  await assert.rejects(request(createSale, { body }), { statusCode: 409, message: /recorded production/ })
  await assert.rejects(request(createSale, { body: { ...body, enclosureId: String(new mongoose.Types.ObjectId()) } }), { statusCode: 409 })
  const pooled = await request(createSale, { body: { ...body, enclosureId: null } })
  assert.equal(pooled.body.sale.enclosureId, null)
})

test('a group sale cannot consume animals already represented by tags', async t => {
  const habitat = mockHabitat(t, 'tilapia', 20, 18)
  await assert.rejects(request(createSale, {
    body: { itemType: 'animal', enclosureId: String(habitat._id), date, quantity: 3, unit: 'head', unitPrice: 8, buyer: 'Buyer' },
  }), { statusCode: 409 })
  assert.equal(habitat.occupied, 20)
})

test('editing a live sale applies only the difference in headcount', async t => {
  const habitat = mockHabitat(t, 'tilapia', 17, 10)
  const sale = new Sale({
    farmId, branchId, enclosureId: habitat._id, itemType: 'animal', quantity: 3, unit: 'head',
    unitPrice: 8, total: 24, outstanding: 24, paymentStatus: 'unpaid', buyer: 'Buyer',
  })
  sale.$isNew = false
  sale.$__reset()
  t.mock.method(Sale, 'findOne', () => ({ session: async () => sale }))
  t.mock.method(sale, 'save', async () => sale)
  const { body } = await request(updateSale, {
    params: { id: String(sale._id) }, body: { quantity: 5, paymentStatus: 'paid' },
  })
  assert.equal(habitat.occupied, 15)
  assert.equal(body.sale.paidAmount, 40)
  assert.equal(body.sale.outstanding, 0)
})

test('production with committed sales cannot be deleted through a negative stock balance', async t => {
  const row = new Production({ farmId, branchId, date, type: 'milk', quantity: 10, unit: 'L' })
  row.$isNew = false
  row.$__reset()
  const session = {}
  t.mock.method(mongoose.connection, 'transaction', async work => work(session))
  t.mock.method(Production, 'findOne', () => ({ session: async () => row }))
  t.mock.method(row, 'deleteOne', async options => { assert.equal(options.session, session) })
  const lock = t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Production, 'aggregate', query => {
    assert.equal(query[0].$match.branchId, branchId)
    return { session: async () => [] }
  })
  t.mock.method(Sale, 'aggregate', () => ({ session: async () => [{ _id: 'milk', amount: 5 }] }))
  await assert.rejects(request(deleteProduction, { params: { id: String(row._id) } }), { statusCode: 409 })
  assert.equal(lock.mock.callCount(), 1)
})
