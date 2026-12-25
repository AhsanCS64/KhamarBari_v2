import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import 'mingo/init/system'
import { aggregate } from 'mingo'
import { addAnimalPhoto, deleteAnimalPhoto, getAnimal, listAnimals } from '../src/controllers/animalController.js'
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
    set(name, value) { result.headers = { ...result.headers, [name]: value }; return this },
    json(body) { result.body = body; return this },
    end() { return this },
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

test('register cards show the newest general portrait and keep health photos out of search results', async t => {
  const health = { kind: 'health', image: 'private', note: 'observation' }
  const old = { kind: 'general', image: 'old' }
  const current = { kind: 'general', image: 'full', thumbnail: 'small' }
  const rows = [
    { tag: 'A', photos: [health, current, old], photo: 'legacy' },
    { tag: 'B', photos: [health, old] },
    { tag: 'C', photos: [health], photo: null },
    { tag: 'D', photo: 'legacy' },
  ]
  t.mock.method(Animal, 'countDocuments', async () => rows.length)
  t.mock.method(Animal.collection, 'find', (filter, { projection }) => {
    assert.deepEqual(filter, { farmId, branchId })
    return { toArray: async () => aggregate(rows, [{ $project: projection }]) }
  })
  const query = { page: '1', includePortrait: 'true' }
  const result = await request(listAnimals, { query })
  assert.deepEqual(result.body.animals.map(row => row.photo), ['small', 'old', null, 'legacy'])
  assert.ok(result.body.animals.every(row => !('photos' in row)))
  const production = await request(listAnimals, { query, user: { ...user, role: 'production_manager' } })
  const picker = await request(listAnimals, { query: { page: '1' } })
  for (const response of [production, picker]) {
    assert.ok(response.body.animals.every(row => !('photo' in row) && !('photos' in row)))
  }
})

test('animal galleries are loaded only on scoped profiles and may be absent on older records', async t => {
  const id = String(new mongoose.Types.ObjectId())
  const legacy = { _id: id, tag: 'C-01', photo: null }
  t.mock.method(Animal, 'findOne', filter => {
    assert.deepEqual(filter, { _id: id, farmId, branchId })
    return { select(fields) { assert.equal(fields, '+photos'); return this }, lean: async () => legacy }
  })
  const result = await request(getAnimal, { params: { id } })
  assert.equal(result.body.animal, legacy)
  assert.equal(result.headers['Cache-Control'], 'no-store')
  assert.equal(Animal.schema.path('photos').options.select, false)
})

test('adding and removing health photos uses scoped atomic updates and enforces the gallery limit', async t => {
  const id = String(new mongoose.Types.ObjectId())
  const image = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAABP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AO//Z'
  const scope = { _id: id, farmId, branchId }
  let matchedCount = 1
  const update = t.mock.method(Animal, 'updateOne', async () => ({ matchedCount }))
  const exists = t.mock.method(Animal, 'exists', async () => true)
  const input = { params: { id }, body: { kind: 'health', image, note: '  Left leg  ' } }
  const result = await request(addAnimalPhoto, input)
  assert.equal(result.status, 201)
  const photo = result.body.photo
  assert.equal(photo.note, 'Left leg')
  assert.equal(photo.kind, 'health')
  assert.deepEqual(update.mock.calls[0].arguments, [
    { ...scope, 'photos.7': { $exists: false } }, { $push: { photos: { $each: [photo], $position: 0 } } },
  ])
  const photoId = String(photo._id)
  assert.equal((await request(deleteAnimalPhoto, { params: { id, photoId } })).status, 204)
  assert.deepEqual(update.mock.calls[1].arguments, [
    { ...scope, 'photos._id': photoId }, { $pull: { photos: { _id: photoId } } },
  ])
  await assert.rejects(request(addAnimalPhoto, { ...input, body: { ...input.body, image: 'data:image/jpeg;base64,PHN2Zz4=' } }), { name: 'ZodError' })
  assert.equal(update.mock.callCount(), 2)
  matchedCount = 0
  await assert.rejects(request(addAnimalPhoto, input), { statusCode: 409 })
  assert.deepEqual(exists.mock.calls[0].arguments, [scope])
  await assert.rejects(request(deleteAnimalPhoto, { params: { id, photoId } }), { statusCode: 404 })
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

test('production splits add to matching orders in the production transaction and are bounded by meat yield', async t => {
  const habitat = mockHabitat(t, 'cow', 10, 0)
  const orders = [2, 0].map(assigned => new BuyerOrder({
    farmId, branchId, status: 'in_production', items: [{ product: 'beef', quantity: 10, assigned }],
  }))
  let transaction
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Production.prototype, 'save', async function ({ session }) { transaction = session; return this })
  t.mock.method(BuyerOrder, 'findOne', filter => {
    assert.deepEqual(filter, { farmId, branchId, _id: filter._id, status: { $in: ['confirmed', 'in_production'] } })
    return { session: async session => {
      assert.equal(session, transaction)
      return orders.find(order => order.id === filter._id)
    } }
  })
  for (const order of orders) t.mock.method(order, 'save', async ({ session }) => assert.equal(session, transaction))
  t.mock.method(Production, 'aggregate', () => ({ session: async () => [{ _id: 'beef', amount: 12 }] }))
  t.mock.method(Sale, 'aggregate', () => ({ session: async () => [] }))
  t.mock.method(BuyerOrder, 'aggregate', pipeline => ({ session: async () => aggregate(orders.map(row => row.toObject()), pipeline) }))
  const assignments = orders.map((order, i) => ({ orderId: order.id, itemId: order.items[0].id, quantity: [6, 4][i] }))
  const body = { type: 'slaughter', enclosureId: habitat.id, date, quantity: 1, unit: 'head', meatYieldKg: 10, assignments }
  await assert.rejects(request(createProduction, { body: { ...body, meatYieldKg: 9 } }), { statusCode: 400 })
  const result = await request(createProduction, { body })
  assert.deepEqual(orders.map(order => order.items[0].assigned), [8, 4])
  for (const order of orders) assert.equal(String(order.history[0].productionId), result.body.production.id)
})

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
