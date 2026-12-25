import { Router } from 'express'
import {
  listAnimals, getAnimal, createAnimal, updateAnimal, deleteAnimal, addAnimalPhoto, deleteAnimalPhoto,
} from '../controllers/animalController.js'
import { requireAuth, requireRole, requireService } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

router.get('/', requireService('animals', 'production'), listAnimals)
router.get('/:id', requireService('animals'), getAnimal)
router.post('/', requireRole('owner', 'admin', 'manager'), createAnimal)
router.post('/:id/photos', requireRole('owner', 'admin', 'manager'), addAnimalPhoto)
router.delete('/:id/photos/:photoId', requireRole('owner', 'admin', 'manager'), deleteAnimalPhoto)
router.patch('/:id', requireRole('owner', 'admin', 'manager'), updateAnimal)
router.delete('/:id', requireRole('owner', 'admin'), deleteAnimal)

export default router
