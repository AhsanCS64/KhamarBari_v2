import assert from 'node:assert/strict'
import test from 'node:test'
import { reportFinance, reportPeriod } from '../src/lib/reportFinance.js'

test('the reported monthly balance includes the worker advance and preserves the unpaid invoice', () => {
  const date = '2026-12-14'
  const result = reportFinance({
    sales: [{ date, total: 5400, paidAmount: 0 }],
    expenses: [{ date, amount: 500 }],
    utilities: [{ paidDate: date, billingPeriod: '2026-11', amount: 300 }],
    payments: [{ date, type: 'advance', amount: 900 }, { date, type: 'deduction', amount: 100 }],
  }, { dateFrom: date, dateTo: date })
  assert.deepEqual(result.totals, {
    revenue: 5400, collected: 0, expenses: 500, utilities: 300, workerPayments: 900,
    totalExpenditure: 1700, profit: 3700,
  })
  assert.deepEqual(result.months, [{ month: '2026-12', ...result.totals }])
})

test('utility posting priority and dates match the Dhaka reporting range', () => {
  const data = { sales: [], expenses: [], payments: [], utilities: [
    { paidDate: '2026-11-30', createdAt: '2026-12-01T00:00:00Z', amount: 100 },
    { createdAt: '2026-11-30T18:01:00Z', billingPeriod: '2026-11', amount: 200 },
    { billingPeriod: '2026-12', amount: 300 },
  ] }
  assert.equal(reportFinance(data, { dateFrom: '2026-12-01', dateTo: '2026-12-01' }).totals.utilities, 500)
  assert.deepEqual(reportPeriod('thisMonth', new Date('2026-11-30T18:01:00Z')), {
    from: '2026-12-01', to: '2026-12-01',
  })
  assert.deepEqual(reportPeriod('last30', new Date('2026-11-30T18:01:00Z')), {
    from: '2026-11-02', to: '2026-12-01',
  })
})
