import assert from 'node:assert/strict'
import test from 'node:test'
import { canAccess, STAFF_ROLES } from '../src/utils/access.js'
import { scoped } from '../src/controllers/herdRecords.js'
import { complaintActions, complaintScope } from '../src/controllers/complaintController.js'
import { allocateOrders } from '../src/controllers/orderForecast.js'

const user = role => ({ _id: role, role, farmId: 'farm-a', branchId: 'branch-a' })
const today = '2026-11-15'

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
