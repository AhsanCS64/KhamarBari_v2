import { createResource, deleteResource, listResource, updateResource } from './apiResource'
import { apiFetch, queryString } from '@/lib/api'

const PATH = '/sales'

export async function listSales(filters = {}) {
  return listResource(PATH, 'sales', filters)
}

export async function createSale(payload) {
  return createResource(PATH, 'sale', payload)
}

export async function updateSale(id, patch) {
  return updateResource(PATH, 'sale', id, patch)
}

export async function deleteSale(id) {
  return deleteResource(PATH, id)
}

export async function getSalesTotals(filters = {}) {
  const { data, error } = await listSales(filters)
  const revenue = data.reduce((sum, sale) => sum + Number(sale.total || 0), 0)
  const collected = data.reduce((sum, sale) => sum + Number(sale.paidAmount || 0), 0)
  const outstanding = data.reduce((sum, sale) => sum + Number(sale.outstanding || 0), 0)
  return { data: { revenue, collected, outstanding, count: data.length }, error }
}

export async function getProductionStock(branchId, signal) {
  const result = await apiFetch(PATH + '/stock' + queryString({ branchId: branchId || 'unassigned' }), { signal })
  return result.stock
}
