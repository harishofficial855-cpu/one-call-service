import express from 'express';
import {
  getAllServices, getServiceById, getAdminServices, createService,
  updateService, deleteService, getServiceCategories,
} from '../controllers/serviceController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/categories', getServiceCategories);
router.get('/admin', authMiddleware, roleMiddleware('admin'), getAdminServices);
router.get('/', getAllServices);
router.get('/:id', getServiceById);

// Any logged-in user can register a service (provider or admin)
router.post('/', authMiddleware, roleMiddleware('provider', 'admin'), createService);

// Only admin can update or delete
router.put('/:id', authMiddleware, roleMiddleware('admin'), updateService);
router.delete('/:id', authMiddleware, roleMiddleware('admin'), deleteService);

export default router;
