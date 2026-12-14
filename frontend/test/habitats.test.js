import assert from 'node:assert/strict'
import test from 'node:test'
import { checkDate, filterHabitats, occupancyPercent } from '../src/lib/habitats.js'

test('occupancy reserves empty and full percentages for actual capacity boundaries', () => {
  assert.deepEqual([0, 1, 12000, 19999, 20000].map(occupied =>
    occupancyPercent({ occupied, capacity: 20000 })), [0, 0.1, 60, 99.9, 100])
})

const habitats = [
  { name: 'A', occupied: 8, capacity: 10, health: 'healthy', flaggedCount: 1, branchId: 'north', lastCheck: '2026-12-01' },
  { name: 'B', occupied: 10, capacity: 10, sickCount: 2, health: 'healthy', lastCheck: 'just now' },
  { name: 'C', occupied: 0, capacity: 4, health: 'healthy' },
]
const names = options => filterHabitats(habitats, { type: 'all', search: '', ...options },
  new Map([['north', 'Hill Farm']]), new Map()).map(row => row.name)

test('attention includes sick counts and flagged tags even when group health is healthy', () => {
  assert.deepEqual(names({ status: 'attention' }), ['A', 'B'])
  assert.deepEqual(names({ search: ' HILL ', status: 'attention' }), ['A'])
  assert.deepEqual(names({ status: 'full' }), ['B'])
  assert.deepEqual(names({ status: 'space' }), ['A', 'C'])
})

test('sorting preserves source order and legacy check labels are treated as undated', () => {
  assert.equal(checkDate(habitats[1]), '')
  assert.deepEqual(names({ sort: 'check' }), ['B', 'C', 'A'])
  assert.deepEqual(names({ sort: 'capacity' }), ['B', 'A', 'C'])
  assert.deepEqual(names({}), ['A', 'B', 'C'])
})
