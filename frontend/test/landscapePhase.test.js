import test from 'node:test'
import assert from 'node:assert/strict'
import { landscapePhase } from '../src/lib/landscapePhase.js'

test('scenes follow the Dhaka solar day across UTC and local midnight', () => {
  const phases = ['night', 'sunrise', 'daylight', 'sunset', 'night', 'sunrise']
  let now = new Date('2026-12-13T18:00:00Z')
  for (const expected of phases) {
    const { light, until } = landscapePhase(now)
    assert.equal(light, expected)
    assert.ok(until > now)
    assert.equal(landscapePhase(new Date(until.getTime() - 1)).light, expected)
    now = until
  }
})

test('the same Dhaka clock time can have different lighting by season', () => {
  const at = date => landscapePhase(new Date(date + 'T18:00:00+06:00')).light
  assert.equal(at('2026-06-21'), 'daylight')
  assert.equal(at('2026-12-21'), 'night')
})
