import { apiFetch, queryString } from '@/lib/api'

export function getDashboardSummary(branchId, signal) {
  return apiFetch('/dashboard/summary' + queryString({ branchId }), { signal })
}
