import { Router } from 'express'
import { listProduction, createProduction, updateProduction, deleteProduction } from '../controllers/productionController.js'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth, requireService('production'))
router.get('/', listProduction)
router.post('/', requireRole('owner', 'admin', 'manager', 'supervisor', 'production_manager'), createProduction)
router.patch('/:id', requireRole('owner', 'admin', 'manager', 'production_manager'), updateProduction)
router.delete('/:id', requireRole('owner', 'admin'), deleteProduction)
export default router