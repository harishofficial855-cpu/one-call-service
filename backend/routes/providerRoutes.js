import express from 'express';
import {
  createProviderProfile,
  getProviderProfile,
  getProviderById,
  updateProviderProfile,
  getProviderBookings,
  acceptBooking,
  rejectBooking,
  updateProviderBookingStatus,
  getAllProviders,
} from '../controllers/providerController.js';
import { getOwnProviderUpload } from '../controllers/providerUploadController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.post('/', authMiddleware, roleMiddleware('provider'), createProviderProfile);
router.get('/profile', authMiddleware, roleMiddleware('provider'), getProviderProfile);
router.get('/bookings', authMiddleware, roleMiddleware('provider'), getProviderBookings);
router.post('/bookings/accept', authMiddleware, roleMiddleware('provider'), acceptBooking);
router.post('/bookings/reject', authMiddleware, roleMiddleware('provider'), rejectBooking);
router.put('/bookings/:bookingId/status', authMiddleware, roleMiddleware('provider'), updateProviderBookingStatus);
router.get('/', getAllProviders);
router.get('/uploads/:id', authMiddleware, roleMiddleware('provider'), getOwnProviderUpload);
router.get('/:id', getProviderById);
router.put('/', authMiddleware, roleMiddleware('provider'), updateProviderProfile);

export default router;
