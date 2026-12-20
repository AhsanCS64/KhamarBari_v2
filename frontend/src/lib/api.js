import { useAuthStore } from '@/store/authStore'

const API_URL = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000/api' : '/api')
).replace(/\/+$/, '')

function normalizeIds(value) {
  if (Array.isArray(value)) return value.map(normalizeIds)
  if (!value || typeof value !== 'object') return value

  const normalized = Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, normalizeIds(item)])
  )
  if (normalized._id && !normalized.id) normalized.id = normalized._id
  return normalized
}

export async function apiFetch(endpoint, options = {}) {
  const token = useAuthStore.getState().token
  const url = `${API_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`

  let response
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        ...(options.body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...options.headers,
      },
    })
  } catch (netErr) {
    if (options.signal?.aborted) throw netErr
    console.error(`[API] Failed to fetch from ${url}:`, netErr)
    throw new Error(
      `Unable to connect to server at ${url}. ${
        url.includes('localhost')
          ? 'Production build is pointing to localhost. Please set VITE_API_URL in your Vercel Environment Variables.'
          : 'Please check your backend deployment or internet connection.'
      }`
    )
  }

  const text = await response.text()
  // A static site's SPA fallback can return index.html with HTTP 200.
  if (response.ok && text && !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Expected a JSON response. Check that VITE_API_URL points to the backend and ends with /api.')
  }
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      if (response.ok) throw new Error('The API returned invalid JSON.')
      data = { error: text }
    }
  }

  if (!response.ok) {
    throw Object.assign(new Error(data?.error || `Request failed (${response.status})`), { status: response.status })
  }

  return normalizeIds(data)
}

export function queryString(filters = {}) {
  const params = new URLSearchParams()
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== 'all') {
      params.set(key, String(value))
    }
  })
  const query = params.toString()
  return query ? `?${query}` : ''
}
