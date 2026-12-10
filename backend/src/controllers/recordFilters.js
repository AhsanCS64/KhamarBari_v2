import { z } from 'zod'

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i)
export const pageQuery = z.coerce.number().int().min(1).max(1000000)
export const limitQuery = z.coerce.number().int().min(1).max(100)
export const searchQuery = z.string().trim().max(120)

export function literalSearch(value) {
  return { $regex: value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' }
}
