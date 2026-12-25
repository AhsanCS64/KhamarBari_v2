import { BuyerOrder } from '../models/BuyerOrder.js'
import { productionOutput, stockKey, STOCK_UNITS } from './productionStock.js'

export const rounded = amount => Number(amount.toFixed(9))

// Replay by product because editing an order can replace its item IDs.
// A tracker release consumes any legacy pooled balance first, then newest links.
export function productionLinks(order, item) {
  const links = new Map()
  let linked = 0
  for (const change of order.history ?? []) {
    if (change.action !== 'assign' || stockKey(change) !== stockKey(item)) continue
    if (change.productionId) {
      const id = String(change.productionId)
      const delta = rounded(change.assigned - change.previous)
      const next = rounded((links.get(id) || 0) + delta)
      links.delete(id)
      if (next > 0) links.set(id, next)
      linked = rounded(linked + delta)
    } else if (linked > change.assigned) {
      for (const [id, amount] of [...links].reverse()) {
        const release = Math.min(amount, rounded(linked - change.assigned))
        if (amount === release) links.delete(id)
        else links.set(id, rounded(amount - release))
        linked = rounded(linked - release)
        if (linked <= change.assigned) break
      }
    }
  }
  return links
}

export async function recordAllocations(scope, records, session = null) {
  const allocations = new Map()
  for (const record of records) {
    const output = productionOutput(record)
    if (!output?.branchId) continue
    allocations.set(String(record._id), {
      product: output.item, cropKey: output.cropKey, unit: STOCK_UNITS[output.item],
      quantity: output.quantity, unassigned: output.quantity, assignments: [],
    })
  }
  if (!allocations.size) return allocations
  const orders = await BuyerOrder.find({
    ...scope, status: { $in: ['confirmed', 'in_production', 'ready', 'fulfilled'] },
    'history.productionId': { $in: [...allocations.keys()] },
  }, 'reference buyer status items history').session(session).lean()
  for (const order of orders) {
    for (const item of order.items) {
      if (!item.assigned) continue
      for (const [id, quantity] of productionLinks(order, item)) {
        const allocation = allocations.get(id)
        if (!allocation || stockKey(allocation) !== stockKey(item)) continue
        allocation.assignments.push({
          orderId: String(order._id), reference: order.reference, buyer: order.buyer, status: order.status, quantity,
        })
        allocation.unassigned = rounded(allocation.unassigned - quantity)
      }
    }
  }
  return allocations
}
