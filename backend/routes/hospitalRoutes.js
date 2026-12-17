import express from 'express';
import {
  getAllHospitalRequests,
  getHospitalProfile,
  getPublicHospitals,
  getHospitalRequestProviders,
  getHospitalRequests,
  cancelHospitalRequest,
  createHospitalRequest,
  getHospitalServiceProviders,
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
router.get('/public', getPublicHospitals);
router.get('/me', ...hospitalAuth, getHospitalProfile);
router.put('/profile', ...hospitalAuth, updateHospitalProfile);
router.get('/providers', getHospitalServiceProviders);
router.get('/requests', ...hospitalAuth, getHospitalRequests);
router.post('/requests', ...hospitalAuth, createHospitalRequest);
router.patch('/requests/:id/cancel', ...hospitalAuth, cancelHospitalRequest);
router.get('/requests/:id/providers', ...hospitalAuth, getHospitalRequestProviders);
router.get('/admin/requests', ...adminAuth, getAllHospitalRequests);
router.put('/admin/requests/:id', ...adminAuth, updateHospitalRequest);

export default router;
