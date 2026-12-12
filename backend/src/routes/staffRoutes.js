import { Router } from 'express'
import { requireAuth, requireService } from '../middleware/auth.js'
import { listStaff, createStaff, updateStaff } from '../controllers/staffController.js'

const router = Router()
router.use(requireAuth, requireService('staff'))
router.get('/', listStaff)
router.post('/', createStaff)
router.patch('/:id', updateStaff)
export default router
