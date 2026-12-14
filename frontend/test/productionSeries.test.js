import test from 'node:test'
import assert from 'node:assert/strict'
import { productionSeries, rangeStart } from '../src/lib/productionSeries.js'

const rows = [
  { id: '2026-12-14', quantity: 10, count: 1, yieldCount: 1, meatYieldKg: 42 },
  { id: '2026-12-12', quantity: 15, count: 2, yieldCount: 1, meatYieldKg: 34 },
]

test('custom dates preserve gaps and separate meat kilograms from heads', () => {
  const start = rangeStart('2026-12-14', 4)
  const series = productionSeries(rows, 'slaughter', start, '2026-12-14', true)
  assert.deepEqual(series.points.map(p => p.quantity), [null, 34, null, 42])
  assert.equal(series.count, 2)
  assert.equal(series.value, 76)
  assert.equal(productionSeries(rows, 'slaughter').value, 25)
  assert.equal(productionSeries([], 'milk').points.length, 0)
})

test('monthly averages weight each measurement equally across dates', () => {
  const series = productionSeries(rows, 'weight', '2026-08-31', '2027-01-02')
  assert.equal(series.interval, 'monthly')
  assert.equal(series.value, 25 / 3)
  assert.equal(series.points[4].quantity, 25 / 3)
  assert.equal(series.points.length, 6)
})

test('presets include leap day and single and multi-year ranges retain entries', () => {
  assert.equal(rangeStart('2024-03-01', 2), '2024-02-29')
  assert.equal(productionSeries(rows.slice(0, 1), 'milk').points.length, 1)
  assert.equal(productionSeries(rows, 'milk', '2020-01-01').points.length, 7)
})
