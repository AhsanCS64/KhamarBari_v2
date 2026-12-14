import { connectDB } from '../src/config/db.js'
import app from '../src/app.js'

export default async function handler(req, res) {
  // Handle preflight, validation and FAQ without requiring a warm DB.
  if (/^\/api\/chatbot(?:\/|\?|$)/i.test(req.url)) return app(req, res)
  try {
    await connectDB()
  } catch (err) {
    console.error('Database connection error in serverless handler:', err)
    return res.status(503).json({
      error: 'Database connection failed. Please verify MONGODB_URI and MongoDB Atlas Network Access (allow 0.0.0.0/0).',
      details: err.message,
    })
  }
  return app(req, res)
}
