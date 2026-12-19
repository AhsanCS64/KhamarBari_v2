import { Production } from '../models/Production.js'
import { Sale } from '../models/Sale.js'
import { WorkerAttendance } from '../models/WorkerAttendance.js'
import { dateKey, finances } from '../controllers/dashboardController.js'
import { reject } from '../controllers/herdRecords.js'
import { offsetDay } from './dailyBriefSections.js'
import { dailyFields, periodDates, validateFarmQuery } from './farmSummary.js'

const sources = { production: Production, sales: Sale, workers: WorkerAttendance }
export const trendMetrics = {
  ...Object.fromEntries(Object.entries(dailyFields).map(([key, fields]) => [key, Object.keys(fields)])),
  expenses: ['expenses', 'net'],
}

// At most one grouped query per non-financial source, independent of bucket count.
async function dailyRows(section, scope, range, metrics) {
  const { from, to } = range
  if (section === 'expenses') {
    const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1
    const rows = await finances(scope, new Date(to + 'T00:00:00Z'), days)
    return rows.map(({ date, income, expense }) => ({ _id: date, expenses: expense, net: income - expense }))
  }
  const group = { _id: '$date' }
  for (const key of metrics) group[key] = { $sum: dailyFields[section][key] }
  return sources[section].aggregate([
    { $match: { ...scope, date: { $gte: from, $lte: to } } },
    { $group: group },
  ]).option({ maxTimeMS: 4000 })
}

export async function farmTrends(user, scope, now, { period, interval, metrics }, read = dailyRows) {
  const keys = [...new Set(metrics)]
  const sections = Object.keys(trendMetrics).filter(section => keys.some(key => trendMetrics[section].includes(key)))
  const query = validateFarmQuery(user, { sections, period })
  const range = periodDates(query.period, now)
  if (range.to > dateKey(now)) reject(400, 'Future date')
  const byDate = new Map(), rows = []
  for (let date = range.from; date <= range.to; date = offsetDay(date, 1)) {
    if (!rows.length || interval === 'day' || (interval === 'week' && new Date(date).getUTCDay() === 0) ||
        (interval === 'month' && date.endsWith('-01'))) {
      if (rows.length === 31) reject(400, 'Choose a coarser interval')
      rows.push({ from: date, ...Object.fromEntries(keys.map(key => [key, 0])) })
    }
    rows.at(-1).to = date
    byDate.set(date, rows.at(-1))
  }
  await Promise.all(sections.map(async section => {
    const fields = keys.filter(key => trendMetrics[section].includes(key))
    for (const record of await read(section, scope, range, fields)) {
      const bucket = byDate.get(record._id)
      if (!bucket) continue
      for (const key of fields) bucket[key] += record[key] ?? 0
    }
  }))
  const data = { ...range, rows, today: dateKey(now), allBranches: !scope.branchId }
  return { facts: data, evidence: { question: { sections, period, interval, metrics: keys }, data } }
}
