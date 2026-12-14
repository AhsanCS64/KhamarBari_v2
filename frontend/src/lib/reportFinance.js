import { farmDate } from './farmDates.js'

export function reportPeriod(preset, now = new Date()) {
  const to = farmDate(now)
  const from = preset === 'last30'
    ? new Date(Date.parse(to) - 29 * 86400000).toISOString().slice(0, 10)
    : to.slice(0, 7) + '-01'
  return { from, to }
}

// Use the same posting day as dashboardController.finances and Chashi.
function utilityDate(bill) {
  if (bill.paidDate) return bill.paidDate.slice(0, 10)
  if (bill.createdAt) return farmDate(new Date(bill.createdAt))
  return bill.billingPeriod && bill.billingPeriod + '-01'
}

const disbursements = new Set(['salary', 'advance', 'bonus'])
const empty = () => ({ revenue: 0, collected: 0, expenses: 0, utilities: 0, workerPayments: 0 })

function withBalance(row) {
  const totalExpenditure = row.expenses + row.utilities + row.workerPayments
  return { ...row, totalExpenditure, profit: row.revenue - totalExpenditure }
}

// The monthly chart, CSV, overview and worker totals all use this one ledger.
export function reportFinance({ sales, expenses, utilities, payments }, { dateFrom, dateTo } = {}) {
  const byMonth = new Map()
  function post(date, field, value) {
    if (!date || (dateFrom && date < dateFrom) || (dateTo && date > dateTo)) return
    const month = date.slice(0, 7)
    if (!byMonth.has(month)) byMonth.set(month, { month, ...empty() })
    byMonth.get(month)[field] += Number(value ?? 0)
  }
  for (const sale of sales) {
    post(sale.date, 'revenue', sale.total)
    post(sale.date, 'collected', sale.paidAmount)
  }
  for (const row of expenses) post(row.date, 'expenses', row.amount)
  for (const bill of utilities) post(utilityDate(bill), 'utilities', bill.amount)
  for (const row of payments) {
    if (disbursements.has(row.type)) post(row.date, 'workerPayments', row.amount)
  }

  const months = [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)).map(withBalance)
  const totals = empty()
  for (const field of Object.keys(totals)) {
    for (const row of months) totals[field] += row[field]
  }
  return { months, totals: withBalance(totals) }
}
