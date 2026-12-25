import { editAssignments } from '../controllers/buyerOrderController.js'
import { Router } from 'express'
import { listProduction, createProduction, updateProduction, deleteProduction } from '../controllers/productionController.js'
import { listSubmissions, productionReviewRoles, reviewSubmission, submitProduction } from '../controllers/productionReviewController.js'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth, requireService('production'))
router.get('/submissions', listSubmissions)
router.post('/submissions', requireRole('supervisor'), submitProduction)
router.patch('/submissions/:id', requireRole(...productionReviewRoles), reviewSubmission)
router.get('/', listProduction)
router.post('/', requireRole('owner', 'admin', 'manager', 'production_manager'), createProduction)
router.put('/:id/assignments', requireRole(...productionReviewRoles), editAssignments)
router.patch('/:id', requireRole('owner', 'admin', 'manager', 'production_manager'), updateProduction)
router.delete('/:id', requireRole('owner', 'admin'), deleteProduction)
export default router
