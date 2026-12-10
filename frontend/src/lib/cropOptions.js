export const CROP_STATUSES = ['planned', 'growing', 'completed', 'cancelled']
export const CROP_WORK_TYPES = ['irrigation', 'fertilizing', 'weeding', 'inspection', 'other']

export function cropDueStatus(cycle, today) {
  if (cycle.status !== 'growing' || !cycle.expectedHarvestOn) return null
  if (cycle.expectedHarvestOn < today) return 'overdue'
  if (cycle.expectedHarvestOn === today) return 'dueToday'
  return null
}
