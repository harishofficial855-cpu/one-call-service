import express from 'express';
import {
  getDoctorProfile,
  getPublicDoctors,
  loginDoctor,
  registerDoctor,
  updateDoctorProfile,
} from '../controllers/doctorController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();
router.post('/register', registerDoctor);
router.post('/login', loginDoctor);
router.get('/public', getPublicDoctors);
router.get('/me', authMiddleware, roleMiddleware('doctor'), getDoctorProfile);
router.put('/profile', authMiddleware, roleMiddleware('doctor'), updateDoctorProfile);

export default router;
