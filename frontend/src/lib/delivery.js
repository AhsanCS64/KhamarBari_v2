// District centers only position the map. A dispatcher must choose the actual stops.
export function deliveryStage(order) {
  if (order.status === 'fulfilled') return 'delivered'
  if (order.delivery?.arrivedAt) return 'arrived'
  return order.delivery?.dispatchedAt ? 'road' : 'ready'
}

export function parsePin(value) {
  const match = value?.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  if (!match) return null
  const [, lat, lng] = match.map(Number)
  return Math.abs(lat) <= 85 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

export const coordinates = pin => pin ? pin.lat.toFixed(6) + ', ' + pin.lng.toFixed(6) : ''

export function directions(from, to) {
  const params = new URLSearchParams({ api: '1', origin: coordinates(from), destination: coordinates(to), travelmode: 'driving' })
  return 'https://www.google.com/maps/dir/?' + params
}

export function routeKey(from, to) {
  return [from, to].map(p => p.lng.toFixed(6) + ',' + p.lat.toFixed(6)).join(';')
}

let previousRequest = 0
export async function roadPreview(key, signal) {
  if (Date.now() - previousRequest < 1100) throw new Error('Please wait')
  previousRequest = Date.now()
  const server = import.meta.env.VITE_ROUTING_URL || 'https://router.project-osrm.org'
  const response = await fetch(server + '/route/v1/driving/' + key + '?overview=full&geometries=geojson', { signal })
  if (!response.ok) throw new Error('Routing unavailable')
  const { routes, waypoints } = await response.json()
  const route = routes?.[0]
  if (!route?.geometry?.coordinates?.length || waypoints.some(p => p.distance > 1000)) throw new Error('No road nearby')
  return {
    km: route.distance / 1000, minutes: Math.max(1, Math.ceil(route.duration / 60)),
    line: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
  }
}
