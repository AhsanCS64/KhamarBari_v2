const day = 86400000
export const rangeStart = (end, days) => new Date(Date.parse(end) - (days - 1) * day).toISOString().slice(0, 10)

export function productionSeries(rows, type, from, to, yieldMode = false) {
  if (!rows.length) return { points: [] }
  const dates = rows.map(row => row.id).sort()
  const start = from || dates[0]
  const end = to || dates.at(-1)
  const span = (Date.parse(end) - Date.parse(start)) / day
  const interval = span < 92 ? 'daily' : span < 1096 ? 'monthly' : 'yearly'
  const length = { daily: 10, monthly: 7, yearly: 4 }[interval]
  const buckets = new Map()
  let sum = 0
  let count = 0
  for (const row of rows) {
    const key = row.id.slice(0, length)
    const bucket = buckets.get(key) || { sum: 0, count: 0 }
    const n = yieldMode ? row.yieldCount : row.count
    if (!n) continue
    const value = yieldMode ? row.meatYieldKg : row.quantity
    bucket.sum += value
    bucket.count += n
    sum += value
    count += n
    buckets.set(key, bucket)
  }
  if (!count) return { points: [] }
  const points = []
  const cursor = new Date(start)
  if (length < 10) cursor.setUTCDate(1)
  if (length === 4) cursor.setUTCMonth(0)
  while (cursor.getTime() <= Date.parse(end)) {
    const date = cursor.toISOString().slice(0, 10)
    const bucket = buckets.get(date.slice(0, length))
    const quantity = !bucket ? null : type === 'weight' ? bucket.sum / bucket.count : bucket.sum
    points.push({ date, quantity, count: bucket?.count || 0 })
    if (length === 10) cursor.setUTCDate(cursor.getUTCDate() + 1)
    else if (length === 7) cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1)
  }
  return { points, interval, count, value: type === 'weight' ? sum / count : sum }
}
