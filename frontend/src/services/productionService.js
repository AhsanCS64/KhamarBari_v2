import { createResource, deleteResource, listResource, updateResource } from './apiResource'
import { apiFetch, queryString } from '@/lib/api'
import { farmDate } from '@/lib/farmDates'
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

export async function getProductionTrend(options = {}, signal) {
  const { type = 'milk', days = 14, ...filters } = options
  const dates = []
  const now = Date.now()
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    dates.push(farmDate(new Date(now - offset * 86400000)))
  }
  const { groups } = await productionPage({
    ...filters, type, summary: 'trend', dateFrom: dates[0], dateTo: dates.at(-1),
  }, signal)
  const byDate = new Map(groups.map(row => [row.id, row]))
  return dates.map(date => {
    const row = byDate.get(date)
    return { date: date.slice(5), quantity: row ? (type === 'weight' ? row.quantity / row.count : row.quantity) : (type === 'weight' ? null : 0) }
  })
}
