import express from 'express';
import {
  createHospitalRequest,
  getAllHospitalRequests,
  getHospitalProfile,
  getHospitalRequestProviders,
  getHospitalRequests,
  loginHospital,
  registerHospital,
  updateHospitalProfile,
  updateHospitalRequest,
} from '../controllers/hospitalController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();
const hospitalAuth = [authMiddleware, roleMiddleware('hospital')];
const adminAuth = [authMiddleware, roleMiddleware('admin')];

router.post('/register', registerHospital);
router.post('/login', loginHospital);
router.get('/me', ...hospitalAuth, getHospitalProfile);
router.put('/profile', ...hospitalAuth, updateHospitalProfile);
router.post('/requests', ...hospitalAuth, createHospitalRequest);
router.get('/requests', ...hospitalAuth, getHospitalRequests);
router.get('/requests/:id/providers', ...hospitalAuth, getHospitalRequestProviders);
router.get('/admin/requests', ...adminAuth, getAllHospitalRequests);
router.put('/admin/requests/:id', ...adminAuth, updateHospitalRequest);

export default router;
