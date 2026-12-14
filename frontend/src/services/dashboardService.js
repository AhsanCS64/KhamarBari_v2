import { apiFetch, queryString } from '@/lib/api'

export function getDashboardSummary(branchId, signal) {
  return apiFetch('/dashboard/summary' + queryString({ branchId }), { signal })
}

export function getDailyBrief(branchId, signal) {
  return apiFetch('/dashboard/chashi/brief' + queryString({ branchId }), { signal })
}
