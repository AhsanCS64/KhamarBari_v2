import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { finishSetup } from '../controllers/staffController.js'
import { register, login, me, updateMe, changeMyPassword } from '../controllers/authController.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.post('/register', register)
router.post('/login', login)
router.post('/staff-setup', rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7' }), finishSetup)
router.get('/me', requireAuth, me)
router.patch('/me', requireAuth, updateMe)
router.patch('/me/password', requireAuth, changeMyPassword)

export default router