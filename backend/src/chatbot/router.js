import express from 'express'
import cors from 'cors'
import { env } from '../config/env.js'
import { restricted, requestedMetric } from './policy.js'
import { allowRequest, clientAddress } from './limit.js'
import { request, answer, fallback } from './assistant.js'

export function chatbotRouter({ allow = allowRequest, respond = answer, settings = env.chatbot } = {}) {
  const router = express.Router()
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.vary('Origin')
    const origin = req.get('Origin')
    if (!settings.enabled) return res.status(404).json({ error: 'disabled' })
    if (!origin || !settings.origins.includes(origin)) return res.status(403).json({ error: 'origin' })
    if (req.method !== 'POST' && req.method !== 'OPTIONS') return res.status(405).json({ error: 'method' })
    next()
  })
  router.use(cors({ origin: settings.origins, methods: ['POST'], allowedHeaders: ['Content-Type'], credentials: false, maxAge: 600 }))
  router.post('/message', (req, res, next) => {
    if (!req.is('application/json')) return res.status(415).json({ error: 'json' })
    if (Number(req.get('Content-Length')) > 4096) return res.status(413).json({ error: 'size' })
    next()
  }, express.json({ limit: '4kb', inflate: false }), async (req, res) => {
    const parsed = request.safeParse(req.body)
    if (!parsed.success || Object.keys(req.query).length) return res.status(400).json({ error: 'invalid' })
    const input = parsed.data
    if (restricted(input.message)) return res.json(fallback(input))
    if (!settings.key && !requestedMetric(input.message, input.previous)) return res.json(fallback(input))
    let timer
    try {
      const allowed = await Promise.race([
        allow(clientAddress(req)),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3000) }),
      ])
      if (!allowed) return res.status(429).set('Retry-After', '60').json({ error: 'limit' })
      return res.json(await respond(input))
    } catch {
      return res.json(fallback(input))
    } finally {
      clearTimeout(timer)
    }
  })
  router.use((_req, res) => res.status(404).json({ error: 'unknown' }))
  router.use((error, _req, res, _next) => {
    res.status(error.status === 413 ? 413 : 400).json({ error: 'invalid' })
  })
  return router
}
export default chatbotRouter()
