import { apiFetch, queryString } from '@/lib/api'
import { createResource, deleteResource, listResource, updateResource } from './apiResource'

const PATH = '/animals'

export function searchAnimals(filters, signal) {
  return apiFetch(`${PATH}${queryString({ status: 'active', ...filters })}`, { signal })
}

export async function getAnimal(id, signal) {
  const { animal } = await apiFetch(`${PATH}/${id}`, { signal })
  return animal
}

export async function addAnimalPhoto(id, input) {
  const { photo } = await apiFetch(`${PATH}/${id}/photos`, { method: 'POST', body: JSON.stringify(input) })
  return photo
}

export function deleteAnimalPhoto(id, photoId) {
  return apiFetch(`${PATH}/${id}/photos/${photoId}`, { method: 'DELETE' })
}

export async function listAnimals(filters = {}) {
  return listResource(PATH, 'animals', filters)
}

export async function createAnimal(payload) {
  return createResource(PATH, 'animal', payload)
}

export async function updateAnimal(id, patch) {
  return updateResource(PATH, 'animal', id, patch)
}

export async function deleteAnimal(id) {
  return deleteResource(PATH, id)
}
