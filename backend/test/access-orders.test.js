import assert from 'node:assert/strict'
import test from 'node:test'
import { canAccess, STAFF_ROLES } from '../src/utils/access.js'
import { scoped } from '../src/controllers/herdRecords.js'
import { complaintActions, complaintScope } from '../src/controllers/complaintController.js'
import { allocateOrders, dailyOutput, projectedSupply } from '../src/controllers/orderForecast.js'

const user = role => ({ _id: role, role, farmId: 'farm-a', branchId: 'branch-a' })
const today = '2026-11-15'

test('fish processing uses meat yield and pond harvest uses kg, excluding unrelated output', () => {
  const fish = { product: 'fish', unit: 'kg', quantity: 150 }
  const records = [
    { type: 'slaughter', meatType: 'fish', date: today, quantity: 200, meatYieldKg: 36 },
    { type: 'slaughter', meatType: 'fish', date: today, quantity: 170, meatYieldKg: 40 },
    { type: 'harvest', date: today, quantity: 500 },
    { type: 'slaughter', meatType: 'beef', date: today, meatYieldKg: 80 },
  ]
  const estimate = () => allocateOrders([{ ...order('fish', 'in_production', '2026-11-30', 150), items: [fish] }], [
    { ...fish, actual: true, quantity: 76, date: today },
    ...projectedSupply(dailyOutput(records), [], today),
  ], today)[0]
  for (const sameDay of [true, false]) {
    const row = estimate()
    assert.equal(row.estimatedOn, '2026-11-17')
    assert.equal(row.items[0].actual, 76)
    assert.equal(row.items[0].projected, 74)
    assert.equal(row.items[0].rate, 38)
    assert.equal(row.items[0].batchEstimate, sameDay)
    records[1] = { type: 'harvest', meatType: 'fish', date: '2026-11-14', quantity: 40 }
  }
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

function order(id, status, readyBy, quantity) {
  return { _id: id, status, readyBy, items: [milk(quantity)] }
}

test('ready orders take stock first and forecasts allocate each dated batch only once', () => {
  const supply = [
    { ...milk(120), date: today, actual: true },
    { ...milk(180), date: '2026-11-16' },
    { ...milk(240), date: '2026-11-19' },
  ]
  const rows = allocateOrders([
    order('large', 'confirmed', '2026-11-18', 500),
    order('reserved', 'ready', '2026-11-20', 20),
    order('last', 'confirmed', '2026-11-20', 30),
  ], supply, today)
  assert.equal(rows[0].orderStatus, 'ready')
  assert.equal(rows[1].status, 'late')
  assert.equal(rows[1].estimatedOn, '2026-11-19')
  assert.equal(rows[1].items[0].actual, 100)
  assert.equal(rows[2].status, 'unknown')
  assert.equal(rows[2].estimatedOn, null)
})

test('a multi-item order becomes ready when its last product is available', () => {
  const egg = { product: 'egg', unit: 'pcs', quantity: 15 }
  const base = order('mixed', 'in_production', '2026-11-18', 3)
  const [forecast] = allocateOrders([{ ...base, items: [...base.items, egg] }], [
    { ...milk(5), date: today, actual: true },
    { ...egg, date: '2026-11-17' },
  ], today)
  assert.equal(forecast.estimatedOn, '2026-11-17')
  assert.equal(forecast.status, 'on_track')
})

test('same-day stock beats plans and the deadline gap excludes later batches', () => {
  const [row] = allocateOrders([order('priority', 'confirmed', today, 20)], [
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
  const [row] = allocateOrders([order('missed', 'confirmed', '2026-11-14', 20)], [
    { ...milk(30), date: '2026-11-13' }, { ...milk(4), date: today, actual: true },
  ], today)
  assert.equal(row.estimatedOn, null)
  assert.equal(row.status, 'late')
  assert.equal(row.items[0].missing, 16)
})

test('daily averages include zero days, skip scheduled dates and never count as actual stock', () => {
  const history = [10, 11, 14].map(d => ({ _id: { product: 'milk', date: '2026-11-' + d }, quantity: 14 }))
  const plan = { ...milk(1), date: '2026-11-16' }
  const projected = projectedSupply(history, [plan], today)
  assert.equal(projected.length, 89)
  assert.equal(projected[0].date, '2026-11-17')
  assert.equal(projected[0].quantity, 8.4)
  const [first, second] = allocateOrders([
    order('a', 'in_production', '2026-11-17', 4),
    order('b', 'confirmed', '2026-11-18', 6),
  ], [plan, ...projected], today)
  assert.equal(first.estimatedOn, '2026-11-17')
  assert.equal(first.items[0].actual, 0)
  assert.equal(first.items[0].projected, 3)
  assert.equal(second.estimatedOn, '2026-11-18')
})

test('projections start with two dates including today and use the latest four dates', () => {
  const history = [15, 14, 13, 12, 11].map(d => ({ _id: { product: 'milk', date: '2026-11-' + d }, quantity: d }))
  assert.deepEqual(projectedSupply(history.slice(0, 1), [], today), [])
  for (const size of [2, 3, 4, 5]) {
    const supply = projectedSupply(history.slice(0, size).reverse(), [], today)
    assert.equal(supply[0].rate, [14.5, 14, 13.5, 13.5][size - 2])
    const [row] = allocateOrders([order('a', 'confirmed', '2026-11-17', 27)], supply, today)
    assert.equal(row.estimatedOn, '2026-11-17')
    assert.equal(row.items[0].actual, 0)
  }
})

test('eggs are allocated whole across the observed seven-day span', () => {
  const history = [8, 9, 10, 14].map(d => ({ _id: { product: 'egg', date: '2026-11-' + String(d).padStart(2, '0') }, quantity: 5 }))
  const days = projectedSupply(history, [], today)
  assert.ok(days.every(row => Number.isInteger(row.quantity)))
  assert.equal(days.slice(0, 7).reduce((total, row) => total + row.quantity, 0), 20)
})
