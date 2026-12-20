import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import 'mingo/init/system'
import { aggregate } from 'mingo'
import { Production } from '../src/models/Production.js'
import { farmSummary, periodDates } from '../src/chatbot/farmSummary.js'
import { Branch } from '../src/models/Branch.js'
import { Complaint } from '../src/models/Complaint.js'
import { ProductionSubmission } from '../src/models/ProductionSubmission.js'
import { Sale } from '../src/models/Sale.js'
import { Animal } from '../src/models/Animal.js'
import { Enclosure } from '../src/models/Enclosure.js'
import { Worker } from '../src/models/Worker.js'
import { WorkerAttendance } from '../src/models/WorkerAttendance.js'
import { complaintScope } from '../src/controllers/complaintController.js'

const id = () => new mongoose.Types.ObjectId()
const farmId = id()
const branchId = id()
const user = role => ({ role, _id: id(), farmId, branchId })

async function query(account, body, narrate = async () => null) {
  const res = {
    set(key, value) { assert.equal(key, 'Cache-Control'); assert.equal(value, 'private, no-store') },
    sendStatus(code) { this.status = code },
    json(data) { this.status = 200; this.data = data },
  }
  await farmSummary({ user: account, body: { period: 'today', ...body } }, res, error => { throw error }, narrate)
  return res
}

function mockTotals(t, model, respond) {
  t.mock.method(model, 'aggregate', ([{ $match }, { $group }]) => ({
    option: () => [respond($match, $group)],
  }))
}

// Execute the actual aggregation pipeline against synthetic documents. No live DB.
function records(t, model, rows) {
  const docs = rows.map(row => ({ farmId, branchId, date: '2024-03-01', ...row }))
  t.mock.method(model, 'aggregate', pipeline => ({
    option(options) {
      assert.equal(options.maxTimeMS, 4000)
      assert.equal(options.allowDiskUse, false)
      return aggregate(JSON.parse(JSON.stringify(docs)), JSON.parse(JSON.stringify(pipeline)))
    },
  }))
}

const rank = (by, metric, extra) => ({
  sections: ['sales'], period: { from: '2024-03-01', to: '2024-03-07' }, ranking: { by, metric, ...extra },
})

test('lifetime sales aggregate old records in scope and reject unsupported operations', async t => {
  mockTotals(t, Sale, filter => {
    assert.equal(String(filter.farmId), String(farmId))
    assert.equal(String(filter.branchId), String(branchId))
    assert.equal(filter.date.$gte, undefined)
    assert.equal(filter.date.$gt, '')
    assert.match(filter.date.$lte, /^\d{4}-\d\d-\d\d$/)
    return { count: 13, sales: 5400, received: 4900, due: 500 }
  })
  const data = await query(user('manager'), { sections: ['sales'], period: 'allTime', localSummary: true })
  assert.equal(data.data.from, null)
  assert.equal(data.data.results.sales.sales, 5400)
  assert.equal((await query(user('manager'), { sections: ['expenses'], period: 'allTime' })).status, 400)
  assert.equal((await query(user('manager'), { sections: ['sales'], period: 'allTime', compareTo: 'previous' })).status, 400)
})

test('ranking tools reject arbitrary pipelines, unsupported combinations and missing permissions before querying', async t => {
  const sales = t.mock.method(Sale, 'aggregate', () => { throw new Error('unexpected read') })
  const request = rank('product', 'revenue')
  for (const extra of [
    { ranking: { by: '$buyer', metric: 'revenue' } }, { ranking: { by: 'day', metric: '$total' } },
    { ranking: { ...request.ranking, pipeline: [{ $out: 'sales' }] } },
    { ranking: { ...request.ranking, item: { $ne: null } } }, { sections: ['sales', 'production'] },
    { sections: ['production'] }, { product: 'milk' }, { summary: true }, { farmId: String(id()) },
  ]) assert.equal((await query(user('owner'), { ...request, ...extra })).status, 400)
  assert.equal((await query(user('worker'), request)).status, 403)
  assert.equal((await query(user('supervisor'), request)).status, 403)
  assert.equal((await query(user('manager'), rank('branch', 'revenue'))).status, 403)
  assert.equal((await query(user('manager'), { ...request, branchId: String(id()) })).status, 403)
  assert.equal(sales.mock.callCount(), 0)
})

test('sales leaders are scoped by farm, branch and period, with separate quantity and money measures', async t => {
  const product = { itemType: 'egg', quantity: 30, total: 300, buyer: 'private', notes: 'private' }
  records(t, Sale, [product, { ...product, quantity: 20, total: 200 },
    { itemType: 'fish', quantity: 10, total: 4680 },
    { ...product, branchId: id(), total: 10000 }, { ...product, farmId: id(), total: 10000 },
    { ...product, date: '2024-02-29', total: 5432 },
  ])
  const result = await query(user('manager'), { ...rank('product', 'revenue'), compareTo: 'previous' },
    () => assert.fail('No ranking may reach the model'))
  assert.equal(result.data.ranking.rows[0].item, 'fish')
  assert.equal(result.data.ranking.rows[0].value, 4680)
  assert.equal(result.data.comparison.ranking.rows[0].value, 5432)
  assert.doesNotMatch(JSON.stringify(result.data), /private|buyer|farmId|branchId/)
  const qty = await query(user('manager'), rank('product', 'quantity'))
  assert.equal(qty.data.ranking.rows[0].item, 'egg')
  assert.equal(qty.data.ranking.rows[0].value, 50)
  assert.equal(qty.data.ranking.mixedUnits, true)
  const kg = await query(user('manager'), rank('product', 'quantity', { unit: 'kg' }))
  assert.equal(kg.data.ranking.groups, 1)
  assert.equal(kg.data.ranking.rows[0].item, 'fish')
})

test('enclosure sales report unattributed revenue separately, look up labels in scope and omit IDs', async t => {
  const pen = id()
  records(t, Sale, [{ itemType: 'animal', quantity: 1, total: 400, enclosureId: pen },
    { itemType: 'milk', quantity: 1, total: 50, enclosureId: pen },
    { itemType: 'egg', quantity: 500, total: 5000 }])
  t.mock.method(Enclosure, 'find', (filter, fields) => {
    assert.equal(filter.farmId, farmId)
    assert.equal(filter.branchId, branchId)
    assert.equal(fields, 'name')
    return { maxTimeMS() { return this }, lean: async () => [{ _id: pen, name: 'North shed' }] }
  })
  const { data } = await query(user('manager'), rank('enclosure', 'revenue'))
  assert.equal(data.ranking.rows[0].name, 'North shed')
  assert.equal(data.ranking.rows[0].value, 450)
  assert.equal(data.ranking.skippedValue, 5000)
  assert.ok(!JSON.stringify(data).includes(String(pen)))
})

test('production rankings use saleable output, group fish yields, and distinguish crops', async t => {
  records(t, Production, [
    { type: 'egg', quantity: 20 }, { type: 'weight', quantity: 300 }, { type: 'birth', quantity: 120 },
    { type: 'harvest', meatType: 'fish', quantity: 30 },
    { type: 'slaughter', meatType: 'fish', quantity: 3, meatYieldKg: 10 },
    { type: 'harvest', cropName: 'Rice', cropKey: 'rice', quantity: 26 },
    { type: 'harvest', cropName: 'Corn', cropKey: 'corn', quantity: 25 },
  ])
  const { data } = await query(user('supervisor'), { ...rank('product', 'quantity'), sections: ['production'] })
  assert.deepEqual(data.ranking.rows.map(r => [r.name || r.item, r.value]), [['fish', 40], ['Rice', 26], ['Corn', 25], ['egg', 20]])
  assert.equal(data.ranking.mixedUnits, true)
})

test('Dhaka date rollover, Sunday weeks, completed calendar months and rolling periods', () => {
  const now = new Date('2024-02-29T18:00:00Z')
  assert.deepEqual(periodDates('today', now), { from: '2024-03-01', to: '2024-03-01' })
  assert.deepEqual(periodDates('lastMonth', now), { from: '2024-02-01', to: '2024-02-29' })
  assert.deepEqual(periodDates('lastWeek', now), { from: '2024-02-18', to: '2024-02-24' })
  assert.deepEqual(periodDates('seven', now), { from: '2024-02-24', to: '2024-03-01' })
  assert.deepEqual(periodDates({ days: 3 }, now), { from: '2024-02-28', to: '2024-03-01' })
  assert.deepEqual(periodDates('lastYear', now), { from: '2023-01-01', to: '2023-12-31' })
})

test('invalid filters, dates, requests to compare snapshots and unexpected payloads are rejected', async () => {
  for (const extra of [
    { sections: ['not-a-service'] }, { sections: ['inventory'], compareTo: 'week' },
    { period: { days: 367 } }, { period: { days: 0 } },
    { period: { from: '2024-01-01', to: '2025-01-01' } },
    { period: { from: '2025-01-01', to: '2024-01-01' } },
    { period: { from: '2025-02-29', to: '2025-03-01' } },
    { period: { from: '2999-01-01', to: '2999-01-02' } },
    { compareTo: 'all' }, { product: 'arbitrary' }, { sections: ['expenses'], product: 'milk' },
    { message: 'raw text' }, { branchId: 'missing' }, { farmId: String(id()) },
  ]) {
    assert.equal((await query(user('owner'), { sections: ['sales'], ...extra })).status, 400)
  }
})

test('a request cannot include a disallowed section or switch farms or assigned branches', async t => {
  for (const [role, sections] of [
    ['worker', ['complaints', 'sales', 'animals']], ['manager', ['branches']], ['admin', ['staff']],
    ['crop_manager', ['reviews']], ['production_manager', ['orders']], ['supervisor', ['tracker']],
  ]) assert.equal((await query(user(role), { sections })).status, 403)
  const other = id()
  assert.equal((await query(user('manager'), { sections: ['sales'], branchId: String(other) })).status, 403)
  t.mock.method(Branch, 'exists', async filter => {
    assert.deepEqual(filter, { _id: other, farmId, status: 'active' })
    return null
  })
  assert.equal((await query(user('owner'), { sections: ['sales'], branchId: String(other) })).status, 403)
})

test('comparison keeps the product, farm and branch on both sides and returns only allowed figures', async t => {
  const filters = []
  mockTotals(t, Sale, (filter, group) => {
    filters.push(filter)
    assert.deepEqual(group.sold, { $sum: '$quantity' })
    return { count: 1, sales: filters.length * 25, sold: 5, buyer: 'private', _id: id() }
  })
  const { data } = await query(user('manager'), {
    sections: ['sales', 'sales'], period: { from: '2024-03-01', to: '2024-03-03' },
    compareTo: 'previous', product: 'milk',
  })
  assert.equal(data.allBranches, false)
  assert.deepEqual(filters, [
    { farmId, branchId, itemType: 'milk', date: { $gte: '2024-03-01', $lte: '2024-03-03' } },
    { farmId, branchId, itemType: 'milk', date: { $gte: '2024-02-27', $lte: '2024-02-29' } },
  ])
  assert.deepEqual(data.results.sales, { count: 1, sales: 25, received: 0, due: 0, sold: 5 })
  assert.equal(data.comparison.results.sales.sales, 50)
})

test('complaint counts inherit visibility rules and the selected branch for all roles', async t => {
  t.mock.method(Branch, 'exists', async () => true)
  let scope
  mockTotals(t, Complaint, filter => {
    assert.deepEqual(filter, scope)
    return { count: 1, returned: 1, description: 'private' }
  })
  for (const role of ['owner', 'admin', 'manager', 'supervisor', 'worker']) {
    const account = user(role)
    scope = { ...complaintScope(account), branchId }
    const { data } = await query(account, { sections: ['complaints'], branchId: String(branchId) })
    assert.equal(data.results.complaints.returned, 1)
    assert.equal('description' in data.results.complaints, false)
  }
})

test('reviewers see pending counts while supervisors see only their own submission statuses', async t => {
  const supervisor = user('supervisor')
  mockTotals(t, ProductionSubmission, filter => {
    assert.deepEqual(filter, { farmId, branchId, submittedBy: supervisor._id })
    return { count: 2, approved: 1, pending: 1 }
  })
  t.mock.method(ProductionSubmission, 'countDocuments', async filter => {
    assert.deepEqual(filter, { farmId, branchId, status: 'pending' })
    return 3
  })
  const request = { sections: ['reviews'] }
  assert.equal((await query(supervisor, request)).data.results.reviews.approved, 1)
  assert.deepEqual((await query(user('production_manager'), request)).data.results.reviews, { pending: 3 })
})

test('only dated attendance is repeated for a comparison, not current headcount', async t => {
  const count = t.mock.method(Worker, 'countDocuments', async () => 7)
  mockTotals(t, WorkerAttendance, filter => {
    assert.equal(filter.farmId, farmId)
    return { count: 6, present: 6 }
  })
  const { data } = await query(user('owner'), { sections: ['workers'], compareTo: 'yesterday' })
  assert.equal(data.results.workers.workers, 7)
  assert.equal(data.comparison.results.workers.present, 6)
  assert.equal('workers' in data.comparison.results.workers, false)
  assert.equal(count.mock.callCount(), 1)
})

test('Gemini receives only the validated question shape and role-filtered aggregates', async t => {
  t.mock.method(Branch, 'exists', async () => true)
  mockTotals(t, Sale, filter => {
    assert.deepEqual(filter, { farmId, branchId, date: { $gte: '2024-03-01', $lte: '2024-03-01' } })
    return { count: 1, sales: 240, received: 200, due: 40 }
  })
  let prompt
  const result = await query(user('manager'), {
    sections: ['sales'], branchId: String(branchId), language: 'en',
    period: { from: '2024-03-01', to: '2024-03-01' },
  }, async input => {
    prompt = input
    return 'You asked for today’s sales. The verified totals are below.'
  })
  assert.equal(result.status, 200)
  assert.equal(result.data.answerStatus, 'generated')
  assert.equal(result.data.answerText, 'You asked for today’s sales. The verified totals are below.')
  assert.deepEqual(Object.keys(prompt).sort(), [
    'alerts', 'allBranches', 'comparisonPeriod', 'language', 'period', 'product', 'results', 'sections', 'species', 'summary',
  ])
  assert.deepEqual(prompt.results.current.sales, { count: 1, sales: 240, received: 200, due: 40 })
  assert.equal(JSON.stringify(prompt).includes(String(farmId)), false)
  assert.equal(JSON.stringify(prompt).includes(String(branchId)), false)
})

test('dashboard summaries skip the provider and return scoped figures immediately', async t => {
  mockTotals(t, Sale, () => ({ count: 1, sales: 20, received: 20, due: 0 }))
  let calls = 0
  const result = await query(user('manager'), { sections: ['sales'], localSummary: true }, () => calls++)
  assert.equal(calls, 0)
  assert.equal(result.data.answerStatus, 'deterministic')
  assert.equal(result.data.results.sales.sales, 20)
})

test('farm report remains available when Gemini narration fails', async t => {
  mockTotals(t, Sale, () => ({ count: 1, sales: 20, received: 20, due: 0 }))
  t.mock.method(console, 'error', () => {})
  const result = await query(user('manager'), { sections: ['sales'] }, async () => {
    throw new Error('Gemini unavailable')
  })
  assert.equal(result.status, 200)
  assert.equal(result.data.answerStatus, 'report_only')
  assert.equal(result.data.answerText, null)
  assert.equal(result.data.results.sales.sales, 20)
})

test('cow totals combine enclosure headcounts with active tags without double counting', async t => {
  const occupied = id()
  const tracked = id()
  const unplaced = id()
  const otherSpecies = id()
  t.mock.method(Branch, 'exists', async () => true)
  t.mock.method(Enclosure, 'find', (filter, fields) => {
    assert.deepEqual(filter, { farmId, branchId, speciesId: 'cow' })
    assert.equal(fields, '_id occupied')
    return { lean: async () => [
      { _id: occupied, occupied: 8 },
      { _id: tracked, occupied: 2 },
    ] }
  })
  t.mock.method(Animal, 'aggregate', pipeline => {
    assert.deepEqual(pipeline[0].$match, { farmId, branchId, status: 'active', species: 'cow' })
    return { option: async () => [
      { _id: occupied, count: 6 },
      { _id: tracked, count: 4 },
      { _id: null, count: 2 },
      { _id: otherSpecies, count: 1 },
    ] }
  })
  const result = await query(user('manager'), {
    sections: ['animals'], branchId: String(branchId), species: 'cow',
  }, async () => { throw new Error('Species totals should not need Gemini') })
  assert.equal(result.status, 200)
  assert.equal(result.data.results.animals.species_cow, 15)
  assert.equal(result.data.answerStatus, 'deterministic')
  assert.equal(result.data.answerText, null)
})
