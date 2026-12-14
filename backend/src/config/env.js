import dotenv from 'dotenv'
dotenv.config()

const required = ['MONGODB_URI', 'JWT_SECRET']
const missing = required.filter((k) => !process.env[k])

if (missing.length > 0) {
  console.warn(`⚠ Missing required env vars: ${missing.join(', ')}`)
  console.warn('  Ensure MONGODB_URI and JWT_SECRET are set in environment settings.')
  if (process.env.NODE_ENV !== 'production' && !process.env.VERCEL) {
    console.warn('  Copy .env.example → .env and fill in the values for local standalone dev.')
  }
}

const dailyLimit = Number(process.env.CHATBOT_DAILY_LIMIT)
const chatOrigins = process.env.CHATBOT_ORIGINS || process.env.CORS_ORIGIN ||
  (process.env.VERCEL || process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173')

export const env = {
  chatbot: {
    enabled: process.env.CHATBOT_ENABLED !== 'false',
    key: process.env.GEMINI_API_KEY?.trim() || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
    origins: chatOrigins.split(',').map(s => s.trim()).filter(s => /^https?:\/\/[^/\s*]+$/.test(s)),
    dailyLimit: Number.isSafeInteger(dailyLimit) && dailyLimit > 0 ? dailyLimit : 500,
  },
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || ((process.env.NODE_ENV === 'production' || process.env.VERCEL) ? null : 'khamarbari_dev_secret_fallback'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  isProd: process.env.NODE_ENV === 'production',
}
