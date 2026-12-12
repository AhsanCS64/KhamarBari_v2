import { Router } from 'express'
import { listProduction, createProduction, updateProduction, deleteProduction } from '../controllers/productionController.js'
import { listSubmissions, reviewSubmission, submitProduction } from '../controllers/productionReviewController.js'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth, requireService('production'))
router.get('/submissions', listSubmissions)
router.post('/submissions', requireRole('supervisor'), submitProduction)
router.patch('/submissions/:id', requireRole('owner', 'admin', 'manager', 'production_manager'), reviewSubmission)
router.get('/', listProduction)
router.post('/', requireRole('owner', 'admin', 'manager', 'production_manager'), createProduction)
router.patch('/:id', requireRole('owner', 'admin', 'manager', 'production_manager'), updateProduction)
router.delete('/:id', requireRole('owner', 'admin'), deleteProduction)
export default router