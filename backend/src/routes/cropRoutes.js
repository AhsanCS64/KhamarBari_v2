import { Router } from 'express'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'
import {
  changeCropEntry, getCropDetail, getCropSummary, listCropCycles, listCropEntries, listCropFields, saveCropCycle, saveCropField,
} from '../controllers/cropController.js'

const router = Router()
const edit = requireRole('owner', 'admin', 'manager', 'crop_manager')
const remove = requireRole('owner', 'admin')
router.use(requireAuth, requireService('crops'))
router.get('/summary', getCropSummary)
router.get('/fields', listCropFields)
router.post('/fields', edit, saveCropField)
router.patch('/fields/:id', edit, saveCropField)
router.get('/cycles', listCropCycles)
router.get('/cycles/:id', getCropDetail)
router.post('/cycles', edit, saveCropCycle)
router.patch('/cycles/:id', edit, saveCropCycle)
router.get('/cycles/:id/entries', listCropEntries)
for (const kind of ['harvests', 'work']) {
  const path = '/cycles/:cycleId/' + kind
  router.post(path, edit, changeCropEntry(kind, 'create'))
  router.patch(path + '/:id', edit, changeCropEntry(kind, 'update'))
  router.delete(path + '/:id', remove, changeCropEntry(kind, 'delete'))
}

export default router
