import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const { rewrites } = JSON.parse(await readFile(new URL('../frontend/vercel.json', import.meta.url), 'utf8'))
const site = new URL(process.env.SITE_URL || 'https://khamar-bari-v2-rho.vercel.app')
const api = (process.env.VITE_API_URL || rewrites.find(rule => rule.source === '/api/:path*')
  .destination.replace(/\/:path\*$/, '')).replace(/\/+$/, '')

async function check(url, { page = false, status = 200 } = {}) {
  const response = await fetch(url, {
    headers: page ? {} : { Accept: 'application/json', Origin: site.origin },
    signal: AbortSignal.timeout(15000),
  })
  assert.equal(response.status, status, `${url} returned HTTP ${response.status}`)
  const type = response.headers.get('content-type') || ''
  if (page) {
    assert.match(type, /^text\/html\b/i)
    assert.match(await response.text(), /<title>[^<]*KhamarBari/i)
  } else {
    assert.match(type, /^application\/json\b/i, `${url} returned ${type} instead of JSON`)
    const body = await response.json()
    if (status === 200) assert.equal(body.status, 'ok', `${url} reported an unhealthy API`)
    else assert.equal(typeof body.error, 'string', `${url} did not return an API error`)
    if (new URL(url).origin !== site.origin) {
      const allowed = response.headers.get('access-control-allow-origin')
      assert.ok(allowed === site.origin || allowed === '*', `${url} does not allow ${site.origin}`)
    }
  }
  console.log('OK', String(url), response.status, type)
}

await check(site, { page: true })
await check(new URL('/login', site), { page: true })
await check(api + '/health')
await check(new URL('/api/health', site))
await check(new URL('/api/dashboard/summary', site), { status: 401 })
