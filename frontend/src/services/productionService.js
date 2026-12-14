import { createResource, deleteResource, listResource, updateResource } from './apiResource'
import { apiFetch, queryString } from '@/lib/api'
import { PRODUCTION_TYPES } from '@/lib/productionTypes'

const PATH = '/production'

export async function listProduction(filters = {}) {
  return listResource(PATH, 'production', filters)
}

export function productionPage(filters, signal) {
  return apiFetch(PATH + queryString(filters), { signal })
}

export async function createProduction(payload) {
  return createResource(PATH, 'production', payload)
}

export async function updateProduction(id, patch) {
  return updateResource(PATH, 'production', id, patch)
}

export async function deleteProduction(id) {
  return deleteResource(PATH, id)
}

export async function getProductionTotals(filters, signal) {
  const { groups } = await productionPage({ ...filters, summary: 'totals' }, signal)
  const byType = {}
  for (const type of PRODUCTION_TYPES) {
    const group = groups.find(row => row.id === type.id)
    if (group) byType[type.id] = { ...group, unit: type.unit,
      quantity: type.id === 'weight' ? group.quantity / group.count : group.quantity }
  }
  return byType
}

export async function getProductionTrend(filters, signal) {
  const { groups } = await productionPage({ ...filters, summary: 'trend' }, signal)
  return groups
}
