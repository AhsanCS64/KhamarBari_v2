import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import app from '../src/app.js'
import { orderAttention, readDailyBrief } from '../src/chatbot/dailyBrief.js'
import { metricFromRows } from '../src/chatbot/dailyBriefSections.js'
import { allocateOrders } from '../src/controllers/orderForecast.js'
import { Branch } from '../src/models/Branch.js'
import { BuyerOrder } from '../src/models/BuyerOrder.js'
import { CropCycle } from '../src/models/CropCycle.js'
import { Production } from '../src/models/Production.js'
import { Sale } from '../src/models/Sale.js'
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
  const asOf = '2024-03-06'
  const older = order(asOf, 30)
  const atRisk = order(deadline, 100)
  older.items[0].assigned = 30
  atRisk.items[0].assigned = 30
  atRisk.history = [{ action: 'assign', product: 'egg', at: new Date(asOf), assigned: 30 }]
  const supplies = [
    { date: asOf, product: 'egg', quantity: 60, actual: true },
    { date: deadline, product: 'egg', quantity: 30 },
  ]
  const [first, forecast] = allocateOrders([older, atRisk], supplies, asOf)
  assert.equal(orderAttention(first, asOf, through), null)
  const alert = orderAttention(forecast, asOf, through)
  assert.equal(alert.reason, 'shortfall')
  assert.equal(alert.estimatedOn, '2024-03-09')
  assert.deepEqual(alert.items, [
    { product: 'egg', cropName: undefined, unit: 'pcs', actual: 30, planned: 30, projected: 40, gap: 40 },
  ])
  assert.equal(orderAttention(forecast, asOf, asOf), null)
})

test('overdue, insufficient-history and already-ready orders have distinct results', () => {
  const past = order('2024-02-29', 10)
  past.items[0].assigned = 10
  const [ready, overdue, unknown] = allocateOrders([
    order(today, 10, 'ready'), past, order(today, 20),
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
    return { option: async () => [{ counts: [{ count: 5, empty: 1 }], records: [
      { _id: empty, name: 'Feed', branchId: null, empty: true, quantity: 0, minimumThreshold: 10, unit: 'kg' },
      { _id: low, name: 'Bedding', branchId, empty: false, quantity: 1, minimumThreshold: 2, unit: 'bag' },
    ] }] }
  })
  t.mock.method(ProductionSubmission, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match, { farmId, branchId: { $in: [branchId] }, status: 'pending', submittedBy: { $ne: owner._id } })
    const payload = { type: 'egg', quantity: 20, unit: 'pcs', notes: 'private' }
    return { option: async () => [{ counts: [{ count: 2 }], records: [
      { _id: older, branchId, createdAt: new Date('2024-02-27T18:00:00Z'), payload },
      { _id: recent, branchId, createdAt: now, payload },
    ] }] }
  })
  t.mock.method(Production, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match.branchId, { $in: [branchId, null] })
    assert.deepEqual($match.date, { $gte: '2024-02-23', $lte: today })
    return { option: async () => [
      { _id: { branchId, type: 'milk', date: '2024-02-29' }, value: 24 },
      { _id: { branchId, type: 'milk', date: '2024-02-28' }, value: 20 },
    ] }
  })
  t.mock.method(Sale, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match.branchId, { $in: [branchId, null] })
    return { option: async () => [] }
  })
  const delivery = id()
  t.mock.method(BuyerOrder, 'aggregate', ([{ $match }, { $project }]) => {
    assert.deepEqual($match, { farmId, branchId: { $in: [branchId] },
      status: { $in: ['confirmed', 'in_production', 'ready'] }, deliveryDate: { $gt: '', $lte: through } })
    assert.deepEqual(Object.keys($project), ['branchId', 'status', 'title', 'due'])
    return { option: async () => [{ overdue: [], upcoming: [],
      counts: [{ _id: 'today', count: 4, ready: 3 }],
      today: [{ _id: delivery, branchId, due: today, status: 'ready', title: 'PO-142' }],
    }] }
  })
  t.mock.method(CropCycle, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match.expectedHarvestOn, { $gt: '', $lte: through })
    return { option: async () => [{ counts: [], overdue: [], today: [], upcoming: [] }] }
  })
  const brief = await readDailyBrief(owner, 'all', now)
  assert.equal(brief.today, today)
  assert.equal(brief.through, through)
  assert.deepEqual(brief.alerts.map(alert => alert.id), [empty, older, low])
  assert.deepEqual(brief.alerts.map(alert => alert.branchName), [null, 'North', 'North'])
  assert.equal(brief.alerts[1].submittedOn, '2024-02-28')
  assert.deepEqual(brief.attention, { count: 7, orderRisks: 0, outOfStock: 1, lowStock: 4, pendingReviews: 2 })
  assert.deepEqual(brief.scope, { branchName: null, activeBranches: 1 })
  assert.deepEqual(brief.coverage, { branchesToday: 0, branchesYesterday: 1, repeatBranches: 0, hasEntriesToday: false })
  assert.equal(brief.metrics[0].yesterday, 24)
  assert.equal(brief.metrics[0].change, 4)
  assert.equal(brief.metrics[0].today, null)
  assert.equal(brief.agenda.deliveries.today.count, 4)
  assert.equal(brief.agenda.deliveries.today.ready, 3)
  assert.equal(brief.agenda.deliveries.today.records[0].branchName, 'North')
  assert.deepEqual(brief.unavailable, [])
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

test('a crop manager gets scoped deliveries and harvests without accessing sales, stock or production', async t => {
  mockBranches(t, { farmId, status: 'active', _id: branchId }, [{ _id: branchId, name: 'North' }])
  t.mock.method(BuyerOrder, 'distinct', (_, filter) => {
    assert.deepEqual(filter.branchId, { $in: [branchId] })
    return { maxTimeMS: async () => [] }
  })
  t.mock.method(Inventory, 'aggregate', () => assert.fail('Read inventory without permission'))
  t.mock.method(ProductionSubmission, 'aggregate', () => assert.fail('Read reviews without permission'))
  t.mock.method(Production, 'aggregate', () => assert.fail('Read production without permission'))
  t.mock.method(Sale, 'aggregate', () => assert.fail('Read sales without permission'))
  t.mock.method(BuyerOrder, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match.branchId, { $in: [branchId] })
    return { option: async () => [{ counts: [], overdue: [], today: [], upcoming: [] }] }
  })
  t.mock.method(CropCycle, 'aggregate', ([{ $match }]) => {
    assert.deepEqual($match.branchId, { $in: [branchId] })
    return { option: async () => { throw new Error('internal harvest error') } }
  })
  const result = await readDailyBrief(user('crop_manager'), 'all', now)
  assert.deepEqual(result.alerts, [])
  assert.deepEqual(result.unavailable, ['harvests'])
  assert.deepEqual(Object.keys(result.agenda), ['deliveries'])
  assert.doesNotMatch(JSON.stringify(result), /internal harvest error/)
})

test('comparisons distinguish missing entries, recorded zeroes, and different reporting branches', () => {
  const otherBranch = id()
  const prior = (branch, value) => ({ _id: { date: '2024-02-28', branchId: branch }, value })
  const yesterday = (branch, value) => ({ _id: { date: '2024-02-29', branchId: branch }, value })
  const zero = metricFromRows('egg', today, [prior(branchId, 0), yesterday(branchId, 8)])
  assert.equal(zero.previous, 0)
  assert.equal(zero.today, null)
  assert.equal(zero.change, 8)
  assert.equal(zero.percent, null)
  assert.equal(zero.history.length, 7)
  assert.deepEqual(zero.history.at(-1), { date: '2024-02-29', value: 8 })
  const mismatch = metricFromRows('egg', today, [prior(otherBranch, 4), yesterday(branchId, 8)])
  assert.equal(mismatch.change, null)
  assert.equal(mismatch.percent, null)
  assert.equal(mismatch.previous, 4)
  const missing = metricFromRows('egg', today, [prior(branchId, 4)])
  assert.equal(missing.yesterday, null)
  assert.equal(missing.change, null)
})

test('the daily brief route requires a signed-in user', async t => {
  const server = app.listen(0, '127.0.0.1')
  t.after(() => server.close())
  await new Promise(resolve => server.once('listening', resolve))
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/api/dashboard/chashi/brief')
  assert.equal(response.status, 401)
})
