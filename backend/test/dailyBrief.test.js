import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../src/app.js'
import { orderAttention, readDailyBrief } from '../src/chatbot/dailyBrief.js'
import { allocateOrders } from '../src/controllers/orderForecast.js'
import { Branch } from '../src/models/Branch.js'
import { BuyerOrder } from '../src/models/BuyerOrder.js'
import { Inventory } from '../src/models/Inventory.js'
import { ProductionSubmission } from '../src/models/ProductionSubmission.js'

const id = () => new mongoose.Types.ObjectId()
const farmId = id()
const branchId = id()
const today = '2024-03-01'
const through = '2024-03-07'
const now = new Date('2024-02-29T18:00:00Z')
const user = (role, assigned = branchId) => ({ role, farmId, branchId: assigned, _id: id() })

function order(readyBy, quantity, status = 'in_production') {
  return {
    _id: id(), branchId, reference: 'PO-142', readyBy, status,
    items: [{ product: 'egg', quantity, unit: 'pcs' }],
  }
}

function mockBranches(t, filter, result) {
  return t.mock.method(Branch, 'find', actual => {
    assert.deepEqual(actual, filter)
    return { maxTimeMS: () => ({ lean: async () => result }) }
  })
}

test('shortfalls use the full allocation and the readiness deadline', () => {
  const deadline = '2024-03-07'
  const older = order(today, 30)
  const atRisk = order(deadline, 100)
  const supplies = [
    { date: today, product: 'egg', quantity: 60, actual: true },
    { date: deadline, product: 'egg', quantity: 30 },
    { date: '2024-03-08', product: 'egg', quantity: 40, projected: true },
  ]
  const [first, forecast] = allocateOrders([older, atRisk], supplies, today)
  assert.equal(orderAttention(first, today, through), null)
  const alert = orderAttention(forecast, today, through)
  assert.equal(alert.reason, 'shortfall')
  assert.equal(alert.estimatedOn, '2024-03-08')
  assert.deepEqual(alert.items, [
    { product: 'egg', cropName: undefined, unit: 'pcs', actual: 30, planned: 30, projected: 40, gap: 40 },
  ])
  assert.equal(orderAttention(forecast, today, '2024-03-06'), null)
})

test('overdue, insufficient-history and already-ready orders have distinct results', () => {
  const [ready, overdue, unknown] = allocateOrders([
    order(today, 10, 'ready'), order('2024-02-29', 10), order(today, 20),
  ], [{ date: today, product: 'egg', quantity: 20, actual: true }], today)
  assert.equal(orderAttention(ready, today, through), null)
  const missed = orderAttention(overdue, today, through)
  assert.equal(missed.reason, 'overdue')
  assert.deepEqual(missed.items, [])
  const uncertain = orderAttention(unknown, today, through)
  assert.equal(uncertain.reason, 'uncertain')
  assert.equal(uncertain.items[0].gap, 20)
  assert.ok(missed.rank < uncertain.rank)
})

test('the company brief ranks three alerts and includes shared stock and active branches only', async t => {
  mockBranches(t, { farmId, status: 'active' }, [{ _id: branchId, name: 'North' }])
  t.mock.method(BuyerOrder, 'distinct', (key, filter) => {
    assert.equal(key, 'branchId')
    assert.deepEqual(filter, {
      farmId, branchId: { $in: [branchId] },
      status: { $in: ['confirmed', 'in_production'] }, readyBy: { $lte: through },
    })
    return { maxTimeMS: async () => [] }
  })
  const empty = id(), low = id(), older = id(), recent = id()
  const owner = user('owner', null)
  t.mock.method(Inventory, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match, { farmId, branchId: { $in: [branchId, null] } })
    return { option: async () => [
      { _id: empty, name: 'Feed', branchId: null, empty: true, quantity: 0, minimumThreshold: 10, unit: 'kg' },
      { _id: low, name: 'Bedding', branchId, empty: false, quantity: 1, minimumThreshold: 2, unit: 'bag' },
    ] }
  })
  t.mock.method(ProductionSubmission, 'find', filter => {
    assert.deepEqual(filter, { farmId, branchId: { $in: [branchId] }, status: 'pending', submittedBy: { $ne: owner._id } })
    const payload = { type: 'egg', quantity: 20, unit: 'pcs', notes: 'private' }
    return { sort: () => ({ limit: () => ({ maxTimeMS: () => ({ lean: async () => [
      { _id: older, branchId, createdAt: new Date('2024-02-27T18:00:00Z'), payload },
      { _id: recent, branchId, createdAt: now, payload },
    ] }) }) }) }
  })
  const brief = await readDailyBrief(owner, 'all', now)
  assert.equal(brief.today, today)
  assert.equal(brief.through, through)
  assert.deepEqual(brief.alerts.map(alert => alert.id), [empty, older, low])
  assert.deepEqual(brief.alerts.map(alert => alert.branchName), [null, 'North', 'North'])
  assert.equal(brief.alerts[1].submittedOn, '2024-02-28')
  assert.doesNotMatch(JSON.stringify(brief), /private|sortDate|rank/)
})

test('branch and role limits apply before reading any operational records', async t => {
  await assert.rejects(readDailyBrief(user('worker'), 'all', now), { statusCode: 403 })
  await assert.rejects(readDailyBrief(user('supervisor'), 'all', now), { statusCode: 403 })
  await assert.rejects(readDailyBrief(user('manager'), String(id()), now), { statusCode: 403 })
  const otherBranch = id().toString()
  mockBranches(t, { farmId, status: 'active', _id: otherBranch }, [])
  await assert.rejects(readDailyBrief(user('owner'), otherBranch, now), { statusCode: 403 })
})

test('a crop manager reads only tracker inputs for their assigned branch', async t => {
  mockBranches(t, { farmId, status: 'active', _id: branchId }, [{ _id: branchId, name: 'North' }])
  t.mock.method(BuyerOrder, 'distinct', (_, filter) => {
    assert.deepEqual(filter.branchId, { $in: [branchId] })
    return { maxTimeMS: async () => [] }
  })
  t.mock.method(Inventory, 'aggregate', () => assert.fail('Read inventory without permission'))
  t.mock.method(ProductionSubmission, 'find', () => assert.fail('Read reviews without permission'))
  const result = await readDailyBrief(user('crop_manager'), 'all', now)
  assert.deepEqual(result.alerts, [])
})

test('the daily brief route requires a signed-in user', async t => {
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening', resolve))
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/dashboard/chashi/brief')
  assert.equal(response.status, 401)
})
