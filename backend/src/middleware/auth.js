import { verifyToken } from '../utils/jwt.js'
import { User } from '../models/User.js'
import { Branch } from '../models/Branch.js'
import { canAccess, companyWide, STAFF_ROLES } from '../utils/access.js'

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || ''
    if (!header.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or invalid Authorization header' })
    }
    const token = header.slice(7)
    const payload = verifyToken(token)

    const user = await User.findById(payload.userId)
    if (!user || user.status !== 'active' || (payload.authVersion ?? 0) !== (user.authVersion ?? 0)) {
      return res.status(401).json({ error: 'User not found or inactive' })
    }

    if (!companyWide(user.role) && (!STAFF_ROLES.includes(user.role) || !user.branchId ||
      !await Branch.exists({ _id: user.branchId, farmId: user.farmId, status: 'active' }))) {
      return res.status(403).json({ error: 'An active branch assignment is required' })
    }

    req.user = user
    req.farmId = user.farmId
    next()
  } catch (err) {
    return res.status(401).json({ error: 'Authentication failed' })
  }
}

export function requireService(...services) {
  return (req, res, next) => services.some(service => canAccess(req.user, service))
    ? next()
    : res.status(403).json({ error: 'You do not have access to this service' })
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' })
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires one of: ${roles.join(', ')}` })
    }
    next()
  }
}