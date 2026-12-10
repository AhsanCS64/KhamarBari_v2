import { apiFetch, queryString } from '@/lib/api'

const path = '/crops'
export const getCropSummary = (branchId, signal) => apiFetch(path + '/summary' + queryString({ branchId }), { signal })
export const listCropRecords = (kind, filters, signal) => apiFetch(path + '/' + kind + queryString(filters), { signal })
export const getCropCycle = (id, signal) => apiFetch(path + '/cycles/' + id, { signal })
export const listCropEntries = (id, filters, signal) => apiFetch(path + '/cycles/' + id + '/entries' + queryString(filters), { signal })

export function saveCropRecord(kind, id, data) {
  return apiFetch(path + '/' + kind + (id ? '/' + id : ''), { method: id ? 'PATCH' : 'POST', body: JSON.stringify(data) })
}

export function saveCropEntry(cycleId, kind, id, data) {
  return saveCropRecord('cycles/' + cycleId + '/' + kind, id, data)
}

export function removeCropEntry(cycleId, kind, id) {
  return apiFetch(path + '/cycles/' + cycleId + '/' + kind + '/' + id, { method: 'DELETE' })
}
