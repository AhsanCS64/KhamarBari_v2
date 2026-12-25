import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import 'mingo/init/system'
import { aggregate } from 'mingo'
import { productionLinks, recordAllocations } from '../src/controllers/recordAllocations.js'
import { assignmentSources, editAssignments, assignStock, moveOrder, saveOrder } from '../src/controllers/buyerOrderController.js'
import { checkStock } from '../src/controllers/productionStock.js'
import { BuyerOrder } from '../src/models/BuyerOrder.js'
import { Branch } from '../src/models/Branch.js'
import { Farm } from '../src/models/Farm.js'
import { Production } from '../src/models/Production.js'
import { Sale } from '../src/models/Sale.js'
import { canAccess, STAFF_ROLES } from '../src/utils/access.js'
import { scoped } from '../src/controllers/herdRecords.js'
import { complaintActions, complaintScope } from '../src/controllers/complaintController.js'
import { allocateOrders, dailyOutput } from '../src/controllers/orderForecast.js'

const user = role => ({ _id: role, role, farmId: 'farm-a', branchId: 'branch-a' })
const today = '2026-11-15'

test('fish processing uses meat yield and pond harvest uses kg, excluding unrelated output', () => {
  const fish = { product: 'fish', unit: 'kg', quantity: 150, assigned: 76 }
  const records = [
    { type: 'slaughter', meatType: 'fish', date: today, quantity: 200, meatYieldKg: 36 },
    { type: 'slaughter', meatType: 'fish', date: today, quantity: 170, meatYieldKg: 40 },
    { type: 'harvest', date: today, quantity: 500 },
    { type: 'slaughter', meatType: 'beef', date: today, meatYieldKg: 80 },
  ]
  assert.equal(dailyOutput(records).find(row => row._id.product === 'fish').quantity, fish.assigned)
  records[1] = { type: 'harvest', meatType: 'fish', date: '2026-11-14', quantity: 40 }
  assert.deepEqual(dailyOutput(records).filter(row => row._id.product === 'fish').map(row => row.quantity), [36, 40])
})

test('every staff role must have exactly one branch, and staff provisioning is owner-only', () => {
  for (const role of STAFF_ROLES) {
    assert.deepEqual(scoped(user(role)), { farmId: 'farm-a', branchId: 'branch-a' })
    assert.throws(() => scoped({ ...user(role), branchId: null }), { statusCode: 403 })
    assert.equal(canAccess(user(role), 'staff'), false)
  }
  assert.deepEqual(scoped(user('owner')), { farmId: 'farm-a' })
  assert.equal(canAccess(user('owner'), 'staff'), true)
  assert.equal(canAccess(user('admin'), 'staff'), false)
  assert.equal(canAccess(user('crop_manager'), 'crops'), true)
  assert.equal(canAccess(user('crop_manager'), 'production'), false)
  assert.equal(canAccess(user('worker'), 'orders'), false)
})

test('complaint review requires supervisor forwarding or private owner review', () => {
  const submitted = { submittedBy: 'worker', status: 'submitted', privateToOwner: false }
  assert.deepEqual(complaintActions(submitted, user('manager')), {})
  assert.equal(complaintActions(submitted, user('supervisor')).forward, 'forwarded')
  assert.deepEqual(complaintActions({ ...submitted, privateToOwner: true }, user('supervisor')), {})
  assert.equal(complaintActions({ ...submitted, privateToOwner: true }, user('owner')).resolve, 'resolved')
  assert.equal(complaintActions({ ...submitted, status: 'returned' }, user('worker')).resubmit, 'submitted')
  assert.deepEqual(complaintScope(user('worker')), { farmId: 'farm-a', branchId: 'branch-a', submittedBy: 'worker' })
})

function milk(quantity) {
  return { product: 'milk', unit: 'L', quantity }
}

function order(id, status, readyBy, quantity, assigned) {
  return { _id: id, status, readyBy, items: [{ ...milk(quantity), assigned }] }
}

test('production stays unassigned until explicitly reserved, even for earlier deadlines', () => {
  const beef = { product: 'beef', unit: 'kg', quantity: 10 }
  const rows = allocateOrders([
    { ...order('early', 'confirmed', today), items: [beef] },
    { ...order('later', 'in_production', '2026-11-18'), items: [{ ...beef, assigned: 4 }] },
  ], [{ ...beef, actual: true, date: today }], today)
  assert.deepEqual(rows.map(row => row.items[0].actual), [0, 4])
  assert.deepEqual(rows.map(row => row.items[0].unassigned), [6, 6])
  assert.deepEqual(rows.map(row => row.items[0].missing), [10, 6])
  assert.ok(rows.every(row => row.estimatedOn === null))
})

test('releases preserve older batch links and respect the crop and legacy pooled balance', () => {
  const item = { product: 'harvest', cropKey: 'rice' }
  const history = [
    { previous: 0, assigned: 2 },
    { previous: 2, assigned: 8, productionId: 'first' },
    { previous: 8, assigned: 12, productionId: 'second' },
    { previous: 12, assigned: 7 },
    { previous: 7, assigned: 5, productionId: 'first' },
    { previous: 0, assigned: 3, productionId: 'other', cropKey: 'wheat' },
  ].map(change => ({ action: 'assign', ...item, ...change }))
  assert.deepEqual([...productionLinks({ history }, item)], [['second', 1], ['first', 4]])
})

test('fish picker and oldest-first assignment include both processed yield and pond harvest', async t => {
  const farmId = new mongoose.Types.ObjectId()
  const branchId = new mongoose.Types.ObjectId()
  const scope = { farmId, branchId }
  const row = new BuyerOrder({ ...scope, status: 'confirmed', items: [{ product: 'fish', quantity: 150, unit: 'kg' }] })
  const records = [
    { type: 'slaughter', meatType: 'fish', quantity: 200, meatYieldKg: 36 },
    { type: 'harvest', meatType: 'fish', quantity: 35 },
    { type: 'harvest', cropKey: 'rice', quantity: 50 },
    { type: 'slaughter', meatType: 'beef', quantity: 1, meatYieldKg: 80 },
  ].map((data, index) => ({ ...scope, _id: new mongoose.Types.ObjectId(), date: '2024-01-0' + (index + 1), ...data }))
  t.mock.method(mongoose.connection, 'transaction', async work => work({}))
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Branch, 'exists', () => ({ session: async () => true }))
  t.mock.method(BuyerOrder, 'findOne', () => ({ session: async () => row, then: resolve => resolve(row) }))
  t.mock.method(BuyerOrder, 'find', () => ({ session() { return this }, lean: async () => [] }))
  t.mock.method(row, 'save', async () => row)
  t.mock.method(Production, 'find', filter => ({
    sort(sort) { this.sortOrder = sort; return this },
    session() { return this },
    lean() { return aggregate(records, [{ $match: filter }, { $sort: this.sortOrder }]) },
  }))
  t.mock.method(Production, 'aggregate', pipeline => ({ session: async () => aggregate(records, pipeline) }))
  t.mock.method(Sale, 'aggregate', () => ({ session: async () => [] }))
  t.mock.method(BuyerOrder, 'aggregate', pipeline => ({ session: async () => aggregate([row.toObject()], pipeline) }))
  const req = { farmId, user: { ...scope, role: 'manager' }, params: { id: row.id, itemId: row.items[0].id },
    body: { previous: 0, quantity: 71 } }
  const fail = error => { throw error }
  await assignmentSources(req, { set() { return this }, json({ sources }) {
    assert.deepEqual(sources.map(source => source.maximum), [36, 35])
  } }, fail)
  await assignStock(req, { json() {} }, fail)
  assert.equal(row.items[0].assigned, 71)
  assert.deepEqual([...productionLinks(row, row.items[0]).values()], [36, 35])
})

test('stock assignments protect sales, survive edits and require full coverage for readiness', async t => {
  const farmId = new mongoose.Types.ObjectId()
  const branchId = new mongoose.Types.ObjectId()
  const manager = { role: 'manager', _id: new mongoose.Types.ObjectId(), farmId, branchId }
  const line = { product: 'beef', quantity: 10, unitPrice: 100, unit: 'kg' }
  const row = new BuyerOrder({ farmId, branchId, status: 'in_production', items: [line] })
  const other = { farmId, branchId, status: 'ready', items: [{ ...line, quantity: 2 }] }
  const session = {}
  t.mock.method(mongoose.connection, 'transaction', async work => work(session))
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Branch, 'exists', () => ({ session: async () => true }))
  t.mock.method(BuyerOrder, 'findOne', filter => {
    assert.deepEqual({ ...filter, status: undefined }, { farmId, branchId, _id: String(row.id), status: undefined })
    const result = filter.status && !filter.status.$in.includes(row.status) ? null : row
    return { session: async () => result, then: resolve => resolve(result) }
  })
  const batch = new Production({ farmId, branchId, type: 'slaughter', meatType: 'beef', meatYieldKg: 12 })
  const second = new Production({ farmId, branchId, type: 'slaughter', meatType: 'beef', meatYieldKg: 3 })
  t.mock.method(Production, 'find', () => ({ sort() { return this }, session() { return this }, lean: async () => [batch, second] }))
  t.mock.method(Production, 'findOne', () => ({ session: async () => batch }))
  t.mock.method(BuyerOrder, 'find', () => ({ session() { return this }, lean: async () => [row] }))
  t.mock.method(row, 'save', async () => row)
  t.mock.method(Production, 'aggregate', () => ({ session: async () => [{ _id: 'beef', amount: 12 }] }))
  let sold = 0
  t.mock.method(Sale, 'aggregate', () => ({ session: async () => [{ _id: 'beef', amount: sold }] }))
  t.mock.method(BuyerOrder, 'aggregate', pipeline => ({
    session: async () => aggregate([row.toObject(), other], pipeline),
  }))
  const res = { status() { return this }, json() {} }
  const request = (handler, body) => handler({
    params: { id: row.id, itemId: row.items[0].id }, body, farmId, user: manager,
  }, res, error => { throw error })
  await request(assignStock, { previous: 0, quantity: 4 })
  await request(assignStock, { previous: 0, quantity: 4 })
  assert.equal(row.history.length, 1)
  const read = async () => (await recordAllocations({ farmId }, [batch])).get(batch.id)
  assert.equal((await read()).unassigned, 8)
  const change = (previous, quantity) => editAssignments({
    params: { id: batch.id }, farmId, user: manager, body: { changes: [{ orderId: row.id, previous, quantity }] },
  }, res, error => { throw error })
  await assert.rejects(change(3, 5), { statusCode: 409 })
  await assert.rejects(change(4, 13), { statusCode: 400 })
  await change(4, 6)
  assert.equal((await read()).assignments[0].quantity, 6)
  await change(6, 4)
  await assignmentSources({ user: manager, params: { id: row.id, itemId: row.items[0].id } }, {
    set() { return this },
    json({ sources }) {
      assert.deepEqual(sources.map(s => [s.productionId, s.assigned, s.maximum]), [[batch.id, 4, 12], [second.id, 0, 3]])
    },
  }, error => { throw error })
  const swap = (from, to, n) => request(assignStock, { previous: 4, quantity: 4, changes: [
    { productionId: second.id, previous: from, quantity: to },
    { productionId: batch.id, previous: 4 - from, quantity: n },
  ] })
  await assert.rejects(swap(0, 4, 0), { statusCode: 409 })
  await assert.rejects(swap(0, 2, 1), { statusCode: 400 })
  await swap(0, 3, 1)
  assert.equal((await read()).assignments[0].quantity, 1)
  await assert.rejects(swap(0, 3, 1), { statusCode: 409 })
  await swap(3, 0, 4)
  assert.equal(row.items[0].assigned, 4)
  await assert.rejects(request(assignStock, { previous: 0, quantity: 3 }), { statusCode: 409 })
  await assert.rejects(request(assignStock, { previous: 4, quantity: 11 }), { statusCode: 400 })
  await assert.rejects(request(moveOrder, { action: 'ready' }), { statusCode: 409 })
  const edit = { buyer: 'Market', orderDate: '2024-01-01', readyBy: today, deliveryDate: today }
  await assert.rejects(request(saveOrder, { ...edit, items: [{ ...line, quantity: 3 }] }), { statusCode: 409 })
  await request(saveOrder, { ...edit, items: [{ ...line, assigned: 10 }] })
  assert.equal(row.items[0].assigned, 4)
  sold = 7
  await assert.rejects(checkStock(farmId, branchId, 'beef', session), { statusCode: 409 })
  await request(assignStock, { previous: 4, quantity: 3 })
  await checkStock(farmId, branchId, 'beef', session)
  sold = 0
  await request(assignStock, { previous: 3, quantity: 10 })
  await request(moveOrder, { action: 'ready' })
  assert.equal(row.status, 'ready')
  await assert.rejects(request(assignStock, { previous: 10, quantity: 0 }), { statusCode: 409 })
  await request(moveOrder, { action: 'cancel' })
  assert.equal(row.items[0].assigned, 0)
  sold = 10
  await checkStock(farmId, branchId, 'beef', session)
})

test('ready orders retain their reservations and forecasts allocate each dated batch only once', () => {
  const supply = [
    { ...milk(120), date: today, actual: true },
    { ...milk(180), date: '2026-11-16' },
    { ...milk(240), date: '2026-11-19' },
  ]
  const rows = allocateOrders([
    order('large', 'confirmed', '2026-11-18', 500, 100),
    order('reserved', 'ready', '2026-11-20', 20),
    order('last', 'confirmed', '2026-11-20', 30),
  ], supply, today)
  assert.equal(rows[0].orderStatus, 'ready')
  assert.equal(rows[0].items[0].actual, 20)
  assert.equal(rows[2].items[0].unassigned, 0)
  assert.equal(rows[1].status, 'late')
  assert.equal(rows[1].estimatedOn, '2026-11-19')
  assert.equal(rows[1].items[0].actual, 100)
  assert.equal(rows[2].status, 'unknown')
  assert.equal(rows[2].estimatedOn, null)
})

test('a multi-item order becomes ready when its last product is available', () => {
  const egg = { product: 'egg', unit: 'pcs', quantity: 15 }
  const base = order('mixed', 'in_production', '2026-11-18', 3, 3)
  const [forecast] = allocateOrders([{ ...base, items: [...base.items, egg] }], [
    { ...milk(5), date: today, actual: true },
    { ...egg, date: '2026-11-17' },
  ], today)
  assert.equal(forecast.estimatedOn, '2026-11-17')
  assert.equal(forecast.status, 'on_track')
})

test('same-day stock beats plans and the deadline gap excludes later batches', () => {
  const [row] = allocateOrders([order('priority', 'confirmed', today, 20, 10)], [
    { ...milk(7), date: today }, { ...milk(10), date: today, actual: true },
    { ...milk(8), date: '2026-11-16' },
  ], today)
  assert.equal(row.items[0].actual, 10)
  assert.equal(row.items[0].planned, 10)
  assert.equal(row.items[0].deadlineGap, 3)
  assert.equal(row.items[0].missing, 0)
  assert.equal(row.status, 'late')
})

test('past plans cannot cover a shortage and missed deadlines are late even without a date', () => {
  const [row] = allocateOrders([order('missed', 'confirmed', '2026-11-14', 20, 4)], [
    { ...milk(30), date: '2026-11-13' }, { ...milk(4), date: today, actual: true },
  ], today)
  assert.equal(row.estimatedOn, null)
  assert.equal(row.status, 'late')
  assert.equal(row.items[0].missing, 16)
})

const assigned = (date, quantity, product = 'milk') => ({
  action: 'assign', at: new Date(date + 'T09:00:00Z'), product, assigned: quantity,
})

test('assignment forecasts use only this order and product, including same-day changes and gaps', () => {
  const fish = { product: 'fish', unit: 'kg', quantity: 150, assigned: 20 }
  const a = { ...order('a', 'in_production', '2026-11-21', 150), items: [fish],
    history: [assigned(today, 6.5, 'fish'), assigned(today, 20, 'fish'), assigned(today, 90)] }
  const b = { ...a, _id: 'b', history: [assigned('2026-11-13', 10, 'fish'), assigned(today, 20, 'fish')] }
  const stock = [{ ...fish, actual: true, quantity: 91 }]
  const [first, second] = allocateOrders([a, b], stock, today)
  assert.equal(first.estimatedOn, '2026-11-22')
  assert.equal(first.items[0].rate, 20)
  assert.equal(first.items[0].unassigned, 51)
  assert.equal(first.items[0].deadlineGap, 10)
  assert.equal(first.items[0].provisional, true)
  assert.equal(second.items[0].provisional, false)
  assert.equal(second.estimatedOn, '2026-12-05')
  assert.equal(allocateOrders([a], stock, today, false)[0].estimatedOn, null)
  fish.assigned = 71
  a.history.push(assigned(today, 71, 'fish'))
  assert.equal(allocateOrders([a], stock, today)[0].estimatedOn, '2026-11-17')
})

test('a plan replaces that day of projections and never gets shared twice', () => {
  const a = { ...order('a', 'confirmed', '2026-11-17', 10, 3), history: [assigned(today, 3)] }
  const b = order('b', 'confirmed', '2026-11-18', 2)
  const [first, second] = allocateOrders([a, b], [{ ...milk(2), date: '2026-11-17' }], today)
  assert.equal(first.items[0].planned, 2)
  assert.equal(first.items[0].projected, 5)
  assert.equal(first.estimatedOn, '2026-11-18')
  assert.equal(first.items[0].deadlineGap, 2)
  assert.equal(second.estimatedOn, null)
})

test('releases, swaps and restarting after a full release use net assignments in Dhaka time', () => {
  const a = { ...order('a', 'confirmed', '2026-11-17', 20, 5),
    history: [assigned('2026-11-09', 9), assigned('2026-11-11', 0),
      { ...assigned(today, 8), at: new Date('2026-11-13T19:00:00Z') },
      assigned(today, 0), assigned(today, 5)] }
  assert.equal(allocateOrders([a], [], today)[0].items[0].rate, 2.5)
  a.history.push(assigned(today, 0))
  a.items[0].assigned = 0
  assert.equal(allocateOrders([a], [], today)[0].estimatedOn, null)
})

test('egg forecasts count whole eggs across gaps and skip planned dates', () => {
  const a = { ...order('a', 'confirmed', '2026-11-16', 10),
    items: [{ product: 'egg', quantity: 10, assigned: 5, unit: 'pcs' }],
    history: [assigned('2026-11-14', 5, 'egg')] }
  const [row] = allocateOrders([a], [{ product: 'egg', date: '2026-11-17', quantity: 1 }], today)
  assert.equal(row.items[0].deadlineGap, 3)
  assert.equal(row.estimatedOn, '2026-11-18')
})
