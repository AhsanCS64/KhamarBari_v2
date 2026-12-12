import { Router } from 'express'
import { requireAuth, requireService } from '../middleware/auth.js'
import { changeComplaint, complaintAttachment, createComplaint, listComplaints } from '../controllers/complaintController.js'

const router = Router()
router.use(requireAuth, requireService('complaints'))
router.get('/', listComplaints)
router.post('/', createComplaint)
router.patch('/:id', changeComplaint)
router.get('/:id/attachment', complaintAttachment)
export default router
