export const needsAttention = row => row.sickCount > 0 || row.flaggedCount > 0 || (row.health && row.health !== 'healthy')
export const utilization = row => row.capacity ? row.occupied / row.capacity : 0
export function occupancyPercent(row) {
  const ratio = utilization(row)
  if (ratio <= 0) return 0
  if (ratio >= 1) return 100
  return Math.min(99.9, Math.max(0.1, Math.round(ratio * 1000) / 10))
}
export const checkDate = row => /^\d{4}-\d{2}-\d{2}$/.test(row.lastCheck) ? row.lastCheck : ''

export function filterHabitats(rows, { type, status, search, sort }, branchNames, speciesNames) {
  const term = search.trim().toLowerCase()
  const matches = rows.filter(row => {
    if (type !== 'all' && row.type !== type) return false
    if (status === 'attention' && !needsAttention(row)) return false
    if (status === 'full' && utilization(row) < 1) return false
    if (status === 'space' && row.occupied >= row.capacity) return false
    if (status === 'empty' && row.occupied !== 0) return false
    if (status === 'untagged' && row.occupied <= (row.taggedCount || 0)) return false
    return !term || [row.name, row.speciesId, speciesNames.get(row.speciesId), row.speciesNote, row.barnId, branchNames.get(row.branchId)]
      .some(value => value?.toLowerCase().includes(term))
  })
  if (sort === 'name') matches.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  if (sort === 'capacity') matches.sort((a, b) => utilization(b) - utilization(a))
  if (sort === 'check') matches.sort((a, b) => checkDate(a).localeCompare(checkDate(b)))
  return matches
}
