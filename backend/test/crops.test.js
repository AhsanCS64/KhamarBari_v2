import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import { applyCropTransition, changeCropEntry, saveCropCycle } from '../src/controllers/cropController.js'
import { validateCropEntry } from '../src/controllers/cropRecords.js'
import { updateProduction } from '../src/controllers/productionController.js'
import { createSale } from '../src/controllers/saleController.js'
import { CropCycle } from '../src/models/CropCycle.js'
import { CropField } from '../src/models/CropField.js'
import { CropWork } from '../src/models/CropWork.js'
import { Farm } from '../src/models/Farm.js'
import { Production } from '../src/models/Production.js'
import { Sale } from '../src/models/Sale.js'

const id = () => new mongoose.Types.ObjectId()
const farmId = id()
const branchId = id()
const fieldId = id()
const cropCycleId = id()
const user = { farmId, branchId, role: 'manager' }

function queryOf(value) {
  const query = Promise.resolve(value)
  query.session = () => query
  return query
}

function sessionTest(t) {
  const session = {}
  t.mock.method(mongoose.connection, 'transaction', work => work(session))
  return session
}

async function call(handler, body, params = {}) {
  const response = { status: code => { response.code = code; return response }, json: data => { response.data = data } }
  await handler({ user, params, body }, response, error => { throw error })
  return response
}

const sampleCycle = (values = {}) => new CropCycle({
  _id: cropCycleId, farmId, branchId, fieldId, fieldName: 'North Field', areaAcres: 2.5,
  cropName: 'Rice', cropKey: 'rice', status: 'growing', plantedOn: '2025-11-01', ...values,
})

test('crop cycles require planting and protect the growing window', () => {
  const cycle = { status: 'planned' }
  assert.throws(() => applyCropTransition(cycle, 'start', '2025-12-02', '2025-12-01'), { statusCode: 400 })
  applyCropTransition(cycle, 'start', '2025-11-01', '2025-12-01')
  assert.equal(cycle.status, 'growing')
  assert.throws(() => validateCropEntry(cycle, '2025-10-31'), { statusCode: 400 })
  applyCropTransition(cycle, 'finish', null, '2025-11-28')
  assert.equal(cycle.closedOn, '2025-11-28')
  assert.throws(() => validateCropEntry(cycle, '2025-11-29'), { statusCode: 400 })
  applyCropTransition(cycle, 'reopen', null, '2025-12-01')
  assert.equal(cycle.closedOn, null)
})

test('crop plans inherit field scope, field area and a normalized crop stock key', async t => {
  const session = sessionTest(t)
  const field = new CropField({ _id: fieldId, farmId, branchId, name: 'North Field', areaAcres: 2.5 })
  t.mock.method(CropField, 'findOne', filter => {
    assert.equal(filter.farmId, farmId)
    assert.equal(filter.branchId, branchId)
    assert.equal(String(filter._id), String(fieldId))
    return queryOf(field)
  })
  t.mock.method(CropField, 'updateOne', async (_filter, _patch, options) => assert.equal(options.session, session))
  t.mock.method(CropCycle.prototype, 'save', async function () { return this })
  const { data, code } = await call(saveCropCycle, { fieldId: String(fieldId), cropName: '  Green  Gram  ' })
  assert.equal(code, 201)
  assert.equal(data.cycle.status, 'planned')
  assert.equal(data.cycle.cropKey, 'green gram')
  assert.equal(data.cycle.areaAcres, 2.5)
  assert.equal(String(data.cycle.branchId), String(branchId))
})

test('a second crop cannot start on a field with a growing cycle', async t => {
  sessionTest(t)
  t.mock.method(CropCycle, 'findOne', () => queryOf(sampleCycle({ status: 'planned', plantedOn: null })))
  t.mock.method(CropField, 'findOne', () => queryOf({ _id: fieldId, branchId, name: 'North Field', areaAcres: 2.5 }))
  t.mock.method(CropCycle, 'exists', filter => {
    assert.equal(filter.status, 'growing')
    assert.equal(String(filter.fieldId), String(fieldId))
    return queryOf({ _id: id() })
  })
  await assert.rejects(call(saveCropCycle, { action: 'start', plantedOn: '2025-11-01' }, { id: String(cropCycleId) }), { statusCode: 409 })
})

test('a planting correction cannot leave a harvest outside the growing window', async t => {
  sessionTest(t)
  const cycle = sampleCycle()
  t.mock.method(CropCycle, 'findOne', () => queryOf(cycle))
  t.mock.method(Production, 'exists', filter => {
    assert.equal(String(filter.cropCycleId), String(cropCycleId))
    assert.deepEqual(filter.date, { $lt: '2025-11-10' })
    return queryOf({ _id: id() })
  })
  await assert.rejects(call(saveCropCycle, { plantedOn: '2025-11-10' }, { id: String(cropCycleId) }), { statusCode: 409 })
  assert.equal(cycle.plantedOn, '2025-11-01')
})

test('a field harvest creates one crop-linked production record and locks stock in the same transaction', async t => {
  const session = sessionTest(t)
  t.mock.method(CropCycle, 'findOne', () => queryOf(sampleCycle()))
  t.mock.method(CropCycle, 'updateOne', async (_filter, _patch, options) => assert.equal(options.session, session))
  t.mock.method(Farm, 'updateOne', async (_filter, _patch, options) => assert.equal(options.session, session))
  t.mock.method(Production.prototype, 'save', async function (options) { assert.equal(options.session, session); return this })
  const { data, code } = await call(changeCropEntry('harvests', 'create'), {
    date: '2025-11-30', quantity: 100.5, meatType: 'fish', branchId: String(id()),
  }, { cycleId: String(cropCycleId) })
  assert.equal(code, 201)
  assert.equal(data.entry.type, 'harvest')
  assert.equal(data.entry.unit, 'kg')
  assert.equal(data.entry.quantity, 100.5)
  assert.equal(data.entry.cropKey, 'rice')
  assert.equal(data.entry.cropFieldName, 'North Field')
  assert.equal(String(data.entry.cropCycleId), String(cropCycleId))
  assert.equal(String(data.entry.branchId), String(branchId))
  assert.equal(data.entry.meatType, undefined)
})

test('field work uses the same crop cycle and records dated activities without changing stock', async t => {
  const session = sessionTest(t)
  t.mock.method(CropCycle, 'findOne', () => queryOf(sampleCycle()))
  t.mock.method(CropCycle, 'updateOne', async (_filter, _patch, options) => assert.equal(options.session, session))
  t.mock.method(CropWork.prototype, 'save', async function () { return this })
  const { data } = await call(changeCropEntry('work', 'create'), {
    date: '2025-11-30', type: 'irrigation', notes: 'East rows',
  }, { cycleId: String(cropCycleId) })
  assert.equal(data.entry.type, 'irrigation')
  assert.equal(String(data.entry.cycleId), String(cropCycleId))
})

test('the generic production endpoint cannot edit a linked field harvest', async t => {
  sessionTest(t)
  t.mock.method(Production, 'findOne', () => queryOf(Production.hydrate({ _id: id(), farmId, cropCycleId, type: 'harvest' })))
  await assert.rejects(call(updateProduction, { quantity: 12 }, { id: String(id()) }), { statusCode: 409, message: 'Manage this harvest from its crop cycle' })
})

test('crop sales can only draw on the chosen crop and branch balance', async t => {
  const session = sessionTest(t)
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Production, 'findOne', filter => {
    assert.equal(filter.cropKey, 'potato')
    assert.equal(String(filter.branchId), String(branchId))
    return queryOf({ cropName: 'Potato' })
  })
  t.mock.method(Sale.prototype, 'save', async function (options) { assert.equal(options.session, session); return this })
  for (const [model, amount] of [[Production, 8], [Sale, 10]]) {
    t.mock.method(model, 'aggregate', pipeline => {
      assert.equal(pipeline[0].$match.cropKey, 'potato')
      assert.equal(String(pipeline[0].$match.branchId), String(branchId))
      return queryOf([{ _id: 'potato', name: 'Potato', amount }])
    })
  }
  await assert.rejects(call(createSale, {
    itemType: 'harvest', cropKey: 'potato', date: '2025-12-01', quantity: 10, unit: 'kg', unitPrice: 20, buyer: 'Market',
  }), { statusCode: 409 })
})

test('harvest deletion checks the same crop balance used by existing sales', async t => {
  sessionTest(t)
  t.mock.method(CropCycle, 'findOne', () => queryOf(sampleCycle({ status: 'completed', closedOn: '2025-12-01' })))
  t.mock.method(CropCycle, 'updateOne', async () => ({ modifiedCount: 1 }))
  t.mock.method(Farm, 'updateOne', async () => ({ modifiedCount: 1 }))
  const harvest = Production.hydrate({ _id: id(), farmId, branchId, cropCycleId, cropKey: 'rice', type: 'harvest', quantity: 10 })
  t.mock.method(Production, 'findOne', () => queryOf(harvest))
  t.mock.method(harvest, 'deleteOne', async () => {})
  t.mock.method(Production, 'aggregate', pipeline => {
    assert.equal(pipeline[0].$match.cropKey, 'rice')
    return queryOf([])
  })
  t.mock.method(Sale, 'aggregate', () => queryOf([{ _id: 'rice', name: 'Rice', amount: 6 }]))
  await assert.rejects(call(changeCropEntry('harvests', 'delete'), null, {
    cycleId: String(cropCycleId), id: String(harvest._id),
  }), { statusCode: 409 })
})
