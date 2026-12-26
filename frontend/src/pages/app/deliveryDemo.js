import { farmDate } from '@/lib/farmDates'
import { routeKey } from '@/lib/delivery'
import sampleRoute from '@/lib/sampleRoute.json'

const pickup = { lat: 23.8495, lng: 90.2707 }
const dropoff = { lat: 23.807, lng: 90.352 }
const plan = { pickup, dropoff, driver: 'Rafiq Hasan', vehicle: 'Chilled van 02', phone: '', minutes: 35 }
export const sampleKey = routeKey(pickup, dropoff)
export const samplePosition = { lat: sampleRoute.line[200][0], lng: sampleRoute.line[200][1] }

export function demoQueue() {
  const today = farmDate()
  const time = minutes => new Date(Date.now() - minutes * 60000).toISOString()
  const common = { branchId: 'savar', deliveryDate: today, readyOn: today, status: 'ready' }
  return {
    branches: [{ id: 'savar', name: 'Savar Farm', location: 'Savar, Dhaka' }],
    orders: [
      { ...common, id: 'sample1', reference: 'DEMO-1042', buyer: 'Mirpur Fresh Market', deliveryLocation: 'Mirpur, Dhaka',
        delivery: plan, items: [{ product: 'milk', quantity: 120, unit: 'L' }, { product: 'egg', quantity: 300, unit: 'pcs' }] },
      { ...common, id: 'sample2', reference: 'DEMO-1041', buyer: 'Uttara Grocers', deliveryLocation: 'Uttara, Dhaka',
        delivery: { ...plan, driver: 'Farhan Ali', vehicle: 'Pickup 03', dropoff: { lat: 23.875, lng: 90.38 },
          dispatchedAt: time(15), lastPosition: { lat: 23.891, lng: 90.318 }, positionAt: time(4) },
        items: [{ product: 'harvest', cropName: 'Tomato', quantity: 65, unit: 'kg' }] },
      { ...common, id: 'sample3', reference: 'DEMO-1040', buyer: 'Dhanmondi Kitchen', deliveryLocation: 'Dhanmondi, Dhaka',
        delivery: { ...plan, driver: 'Hasan Khan', vehicle: 'Chilled van 01', dropoff: { lat: 23.746, lng: 90.376 },
          dispatchedAt: time(55), arrivedAt: time(5) },
        items: [{ product: 'fish', quantity: 32, unit: 'kg' }] },
    ],
  }
}

// Only in-memory sample orders use this path. Never contact the farm API in demo mode.
export function demoUpdate(order, input) {
  const now = new Date().toISOString()
  const trip = { ...(input.plan || order.delivery), revision: (order.delivery?.revision || 0) + 1 }
  switch (input.action) {
    case 'dispatch': trip.dispatchedAt = now; break
    case 'position': trip.lastPosition = input.position; trip.positionAt = now; break
    case 'arrive': trip.arrivedAt = now; break
    case 'fulfill': trip.deliveredAt = now; break
    case 'return':
      for (const field of ['dispatchedAt', 'lastPosition', 'positionAt', 'arrivedAt']) delete trip[field]
      break
  }
  return { ...order, delivery: trip, status: trip.deliveredAt ? 'fulfilled' : 'ready' }
}
