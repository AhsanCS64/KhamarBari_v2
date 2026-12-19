import { createHmac } from 'node:crypto'
import { isIP } from 'node:net'
import mongoose from 'mongoose'
import { connectDB } from '../config/db.js'
import { env } from '../config/env.js'

let indexReady
export function clientAddress(req) {
  // Direct Vercel deployments only. Never trust forwarding headers on local Express.
  const address = process.env.VERCEL === '1'
    ? req.get('x-forwarded-for')?.split(',')[0].trim()
    : req.socket.remoteAddress
  return address && isIP(address) ? address : 'unknown'
}

export async function incrementIfBelowLimit(collection, _id, limit, expiresAt) {
  const filter = { _id, hits: { $lt: limit } }
  const increment = { $inc: { hits: 1 } }
  try {
    const result = await collection.updateOne(filter, {
      ...increment,
      $setOnInsert: { expiresAt },
    }, { upsert: true, maxTimeMS: 1200 })
    return result.modifiedCount === 1 || result.upsertedCount === 1
  } catch (error) {
    if (error.code !== 11000) throw error
    // Another request may have created this window concurrently. The same
    // conditional update also rejects a counter that has reached its cap.
    const result = await collection.updateOne(filter, increment, { maxTimeMS: 1200 })
    return result.modifiedCount === 1
  }
}

function take(collection, key, duration, limit, now) {
  const windowId = Math.floor(now / duration)
  const id = createHmac('sha256', env.jwtSecret).update('public-chat:' + key + ':' + windowId).digest('hex')
  return incrementIfBelowLimit(collection, id, limit, new Date((windowId + 1) * duration))
}

export async function allowRequest(address) {
  if (!env.jwtSecret) throw new Error('Limiter unavailable')
  await connectDB()
  const counters = mongoose.connection.db.collection('public_chat_limits')
  indexReady ??= counters.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    .catch(error => { indexReady = undefined; throw error })
  await indexReady
  const now = Date.now()
  return await take(counters, address, 60000, 8, now)
    && await take(counters, address, 86400000, 80, now)
    && await take(counters, 'platform', 86400000, env.chatbot.dailyLimit, now)
}

export async function allowFarmNarration(userId, continuation = false) {
  if (!env.jwtSecret) throw new Error('Limiter unavailable')
  if (!userId) throw new Error('Authenticated farm narration requires a user id')
  await connectDB()
  const counters = mongoose.connection.db.collection('public_chat_limits')
  indexReady ??= counters.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    .catch(error => { indexReady = undefined; throw error })
  await indexReady
  const now = Date.now()
  return (continuation || await take(counters, 'farm-narration:' + userId, 60000, 8, now)
    && await take(counters, 'farm-narration:' + userId, 86400000, 80, now))
    && await take(counters, 'platform', 86400000, env.chatbot.dailyLimit, now)
}
