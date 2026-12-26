import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { deliveries, updateDelivery, moveOrder } from '../src/controllers/buyerOrderController.js'
import { BuyerOrder } from '../src/models/BuyerOrder.js'
import { Branch } from '../src/models/Branch.js'
import { Farm } from '../src/models/Farm.js'
import { Production } from '../src/models/Production.js'
import { Sale } from '../src/models/Sale.js'
import { canAccess } from '../src/utils/access.js'

const id = () => new mongoose.Types.ObjectId()
const farmId = id(), branchId = id()
const user = { _id: id(), farmId, branchId, role: 'manager', name: 'Manager' }
const plan = {
  pickup: { lat: 23.85, lng: 90.27 }, dropoff: { lat: 23.807, lng: 90.352 },
  driver: 'Ali', vehicle: 'Van 1', phone: '', minutes: 40,
}

function setup(t) {
  const row = new BuyerOrder({
    farmId, branchId, status: 'ready', reference: 'TEST', buyer: 'Market',
    orderDate: '2026-01-01', deliveryDate: '2026-01-02', readyBy: '2026-01-02',
    items: [{ product: 'milk', quantity: 5, assigned: 5, unit: 'L', unitPrice: 100 }],
  })
  const sales = []
  t.mock.method(mongoose.connection, 'transaction', work => work({}))
  t.mock.method(Branch, 'exists', () => ({ session: async () => true }))
  t.mock.method(Farm, 'updateOne', async () => ({}))
  t.mock.method(BuyerOrder, 'findOne', query => {
    assert.deepEqual(query, { farmId, branchId, _id: row.id })
    return { session: async () => row }
  })
  t.mock.method(row, 'save', () => row.validate())
  t.mock.method(Sale, 'insertMany', async docs => sales.push(...docs))
  t.mock.method(Sale, 'aggregate', () => ({ session: async () => [{ _id: 'milk', amount: sales.length * 5 }] }))
  t.mock.method(Production, 'aggregate', () => ({ session: async () => [{ _id: 'milk', amount: 5 }] }))
  t.mock.method(BuyerOrder, 'aggregate', () => ({ session: async () => [] }))
  const send = (action, revision, extra) => {
    const handler = ['fulfill', 'cancel'].includes(action) ? moveOrder : updateDelivery
    return handler({ user, farmId, params: { id: row.id }, body: { action, revision, ...extra } },
      { json() {} }, error => { throw error })
  }
  return { row, send, sales }
}

test('a dispatched order reserves stock until arrival and fulfillment, then creates exactly one sale', async t => {
  const { row, send, sales } = setup(t)
  await send('plan', 0, { plan })
  assert.equal(row.delivery.driver, 'Ali')
  await send('dispatch', 1, { plan })
  assert.ok(row.delivery.dispatchedAt)
  assert.equal(row.status, 'ready')
  assert.equal(row.items[0].assigned, 5)
  await assert.rejects(send('cancel'), { statusCode: 409 })
  await assert.rejects(send('fulfill', 2), { statusCode: 409 })
  await send('position', 2, { position: plan.pickup })
  assert.deepEqual(row.delivery.lastPosition.toObject(), plan.pickup)
  await assert.rejects(send('arrive', 2), { statusCode: 409 })
  await send('arrive', 3)
  assert.ok(row.delivery.arrivedAt)
  await assert.rejects(send('fulfill', 3), { statusCode: 409 })
  assert.equal(sales.length, 0)
  await send('fulfill', 4)
  assert.ok(row.delivery.deliveredAt)
  assert.equal(row.status, 'fulfilled')
  await assert.rejects(send('fulfill', 4), { statusCode: 409 })
  assert.equal(sales.length, 1)
  assert.equal(sales[0].total, 500)
})

test('returns clear check-ins, preserve plans and allow a new dispatch', async t => {
  const { row, send } = setup(t)
  await send('dispatch', 0, { plan })
  await send('position', 1, { position: plan.dropoff })
  await send('arrive', 2)
  await send('return', 3)
  await assert.rejects(send('fulfill', 3), { statusCode: 409 })
  assert.equal(row.delivery.lastPosition, undefined)
  assert.equal(row.delivery.dispatchedAt, undefined)
  assert.equal(row.delivery.driver, plan.driver)
  await send('dispatch', 4, { plan })
  assert.equal(row.delivery.revision, 5)
})

test('ordinary fulfillment without dispatch remains available for counter sales', async t => {
  const { send, sales } = setup(t)
  await send('fulfill')
  assert.equal(sales.length, 1)
})

test('rejects invalid stops, invalid transitions and orders still in production', async t => {
  const { row, send } = setup(t)
  await assert.rejects(send('dispatch', 0, { plan: { ...plan, dropoff: plan.pickup } }), { name: 'ZodError' })
  await assert.rejects(send('dispatch', 0, { plan: { ...plan, pickup: { lat: 100, lng: 0 } } }), { name: 'ZodError' })
  await assert.rejects(send('arrive', 0), { statusCode: 409 })
  row.status = 'in_production'
  await assert.rejects(send('dispatch', 0, { plan }), { statusCode: 409 })
  assert.equal(row.delivery, undefined)
})

test('delivery queue uses order permissions and ignores a manager’s cross-branch selection', async t => {
  assert.equal(canAccess(user, 'orders'), true)
  assert.equal(canAccess({ role: 'production_manager' }, 'orders'), false)
  t.mock.method(BuyerOrder, 'find', query => {
    assert.equal(query.farmId, farmId)
    assert.equal(query.branchId, branchId)
    return { sort() { return this }, limit() { return this }, lean: async () => [] }
  })
  t.mock.method(Branch, 'find', query => {
    assert.deepEqual(query, { farmId, _id: branchId })
    return { lean: async () => [] }
  })
  await deliveries({ user, query: { branchId: String(id()) } }, {
    set() { return this }, json(data) { assert.deepEqual(data.orders, []) },
  }, e => { throw e })
})
