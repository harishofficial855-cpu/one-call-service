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
  getProviderAvailability,
  updateProviderAvailability,
  blockProviderSlot,
  getAvailableSlots,
  getProviderEarnings,
} from '../controllers/providerController.js';
import { getOwnProviderUpload } from '../controllers/providerUploadController.js';
import {
  createOwnProviderWork,
  deleteOwnProviderWork,
  getOwnProviderWorks,
  updateOwnProviderWork,
} from '../controllers/providerWorkController.js';
import { submitInspectionQuotation } from '../controllers/bookingController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.post('/', authMiddleware, roleMiddleware('provider'), createProviderProfile);
router.get('/profile', authMiddleware, roleMiddleware('provider'), getProviderProfile);
router.get('/my/works', authMiddleware, roleMiddleware('provider'), getOwnProviderWorks);
router.post('/my/works', authMiddleware, roleMiddleware('provider'), createOwnProviderWork);
router.put('/my/works/:workId', authMiddleware, roleMiddleware('provider'), updateOwnProviderWork);
router.delete('/my/works/:workId', authMiddleware, roleMiddleware('provider'), deleteOwnProviderWork);
router.get('/availability', authMiddleware, roleMiddleware('provider'), getProviderAvailability);
router.get('/earnings', authMiddleware, roleMiddleware('provider'), getProviderEarnings);
router.put('/availability', authMiddleware, roleMiddleware('provider'), updateProviderAvailability);
router.post('/availability/block-slot', authMiddleware, roleMiddleware('provider'), blockProviderSlot);
router.get('/bookings', authMiddleware, roleMiddleware('provider'), getProviderBookings);
router.post('/bookings/accept', authMiddleware, roleMiddleware('provider'), acceptBooking);
router.post('/bookings/reject', authMiddleware, roleMiddleware('provider'), rejectBooking);
router.post('/bookings/:bookingId/quotation', authMiddleware, roleMiddleware('provider'), submitInspectionQuotation);
router.put('/bookings/:bookingId/status', authMiddleware, roleMiddleware('provider'), updateProviderBookingStatus);
router.get('/slots/available', getAvailableSlots);
router.get('/', getAllProviders);
router.get('/uploads/:id', authMiddleware, roleMiddleware('provider'), getOwnProviderUpload);
router.get('/:id', getProviderById);
router.put('/', authMiddleware, roleMiddleware('provider'), updateProviderProfile);

export default router;
