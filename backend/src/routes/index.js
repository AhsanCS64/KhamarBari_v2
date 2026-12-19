import { Router } from 'express'
import authRoutes from './authRoutes.js'
import branchRoutes from './branchRoutes.js'
import animalRoutes from './animalRoutes.js'
import expenseRoutes from './expenseRoutes.js'
import saleRoutes from './saleRoutes.js'
import productionRoutes from './productionRoutes.js'
import inventoryRoutes from './inventoryRoutes.js'
import utilityRoutes from './utilityRoutes.js'
import workerRoutes from './workerRoutes.js'
import farmRoutes from './farmRoutes.js'
import enclosureRoutes from './enclosureRoutes.js'
import cropRoutes from './cropRoutes.js'
import staffRoutes from './staffRoutes.js'
import complaintRoutes from './complaintRoutes.js'
import buyerOrderRoutes from './buyerOrderRoutes.js'
import { requireAuth, requireService } from '../middleware/auth.js'
import { getDashboard } from '../controllers/dashboardController.js'
import { farmSummary } from '../chatbot/farmSummary.js'
import { farmAgent } from '../chatbot/farmAgent.js'
import { dailyBrief } from '../chatbot/dailyBrief.js'

const router = Router()

router.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

router.use('/auth', authRoutes)
router.get('/dashboard/summary', requireAuth, requireService('overview'), getDashboard)
router.get('/dashboard/chashi/brief', requireAuth, dailyBrief)
router.post('/dashboard/chashi', requireAuth, farmSummary)
router.post('/dashboard/chashi/ask', requireAuth, farmAgent)
router.use('/staff', staffRoutes)
router.use('/complaints', complaintRoutes)
router.use('/orders', buyerOrderRoutes)
router.use('/farms', farmRoutes)
router.use('/enclosures', enclosureRoutes)
router.use('/branches', branchRoutes)
router.use('/animals', animalRoutes)
router.use('/crops', cropRoutes)
router.use('/expenses', expenseRoutes)
router.use('/sales', saleRoutes)
router.use('/production', productionRoutes)
router.use('/inventory', inventoryRoutes)
router.use('/utilities', utilityRoutes)
router.use('/workers', workerRoutes)

export default router
