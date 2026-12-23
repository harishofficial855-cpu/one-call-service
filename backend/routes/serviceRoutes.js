import express from 'express';
import {
  getAllServices, getServiceById, getServiceCategories,
} from '../controllers/serviceController.js';
import {
  createProviderService,
  deleteProviderService,
  getProviderServices,
  updateProviderService,
  updateProviderServiceStatus,
} from '../controllers/serviceManagementController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/categories', getServiceCategories);
router.get('/provider', authMiddleware, roleMiddleware('provider'), getProviderServices);
router.put('/provider/:id', authMiddleware, roleMiddleware('provider'), updateProviderService);
router.delete('/provider/:id', authMiddleware, roleMiddleware('provider'), deleteProviderService);
router.patch('/provider/:id/status', authMiddleware, roleMiddleware('provider'), updateProviderServiceStatus);
router.get('/', getAllServices);
router.get('/:id', getServiceById);

router.post('/', authMiddleware, roleMiddleware('provider'), createProviderService);

export default router;
