import assert from 'node:assert/strict'
import test from 'node:test'
import { coordinates, deliveryStage, directions, parsePin, routeKey } from '../src/lib/delivery.js'

test('manual pins accept coordinate pairs and reject ambiguous text and out-of-map values', () => {
  const pin = { lat: 23.8, lng: 90.4 }
  assert.deepEqual(parsePin('23.8,90.4'), pin)
  assert.deepEqual(parsePin(coordinates(pin)), pin)
  for (const input of ['Dhaka', '23,', '0, 181', '86, 0', '1,2,3', '1e2, 0', '']) assert.equal(parsePin(input), null)
})

test('routing uses longitude first while Google Maps uses latitude first', () => {
  const start = parsePin('23.85, 90.27'), end = parsePin('23.807, 90.352')
  assert.equal(routeKey(start, end), '90.270000,23.850000;90.352000,23.807000')
  const url = new URL(directions(start, end))
  assert.equal(url.searchParams.get('origin'), coordinates(start))
  assert.equal(url.searchParams.get('destination'), coordinates(end))
})

test('delivery stages distinguish a saved plan from a dispatched or delivered order', () => {
  const order = { status: 'ready', delivery: { driver: 'Ali' } }
  assert.equal(deliveryStage(order), 'ready')
  order.delivery.dispatchedAt = new Date()
  assert.equal(deliveryStage(order), 'road')
  order.delivery.arrivedAt = new Date()
  assert.equal(deliveryStage(order), 'arrived')
  order.status = 'fulfilled'
  assert.equal(deliveryStage(order), 'delivered')
})
