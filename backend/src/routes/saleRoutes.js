import { Router } from 'express'
import { getSaleStock, listSales, createSale, updateSale, deleteSale } from '../controllers/saleController.js'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth, requireService('sales'))
router.get('/', listSales)
router.get('/stock', getSaleStock)
router.post('/', requireRole('owner', 'admin', 'manager'), createSale)
router.patch('/:id', requireRole('owner', 'admin', 'manager'), updateSale)
router.delete('/:id', requireRole('owner', 'admin'), deleteSale)
export default router
