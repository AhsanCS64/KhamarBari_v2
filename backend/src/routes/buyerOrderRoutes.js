import { Router } from 'express'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'
import { deliveries, updateDelivery, assignmentSources, assignStock, deletePlan, listOrders, moveOrder, orderProducts, saveOrder, savePlan, tracker } from '../controllers/buyerOrderController.js'

const router = Router()
router.use(requireAuth)
router.get('/deliveries', requireService('orders'), deliveries)
router.put('/:id/delivery', requireService('orders'), updateDelivery)
router.get('/tracker', requireService('tracker'), tracker)
const planRoles = requireRole('owner', 'admin', 'manager', 'production_manager')
router.post('/plans', planRoles, savePlan)
router.delete('/plans/:id', planRoles, deletePlan)
router.get('/products', requireService('orders'), orderProducts)
router.get('/', requireService('orders'), listOrders)
router.post('/', requireService('orders'), saveOrder)
router.patch('/:id', requireService('orders'), saveOrder)
router.post('/:id/actions', planRoles, moveOrder)
router.get('/:id/items/:itemId/sources', planRoles, assignmentSources)
router.put('/:id/items/:itemId/assignment', planRoles, assignStock)
export default router
