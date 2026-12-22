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
  onboardCashfreeVendor,
  refreshCashfreeVendorStatus,
} from '../controllers/providerController.js';
import { submitInspectionQuotation } from '../controllers/bookingController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.post('/', authMiddleware, roleMiddleware('provider'), createProviderProfile);
router.get('/profile', authMiddleware, roleMiddleware('provider'), getProviderProfile);
router.get('/availability', authMiddleware, roleMiddleware('provider'), getProviderAvailability);
router.get('/earnings', authMiddleware, roleMiddleware('provider'), getProviderEarnings);
router.post('/cashfree/vendor', authMiddleware, roleMiddleware('provider'), onboardCashfreeVendor);
router.get('/cashfree/vendor', authMiddleware, roleMiddleware('provider'), refreshCashfreeVendorStatus);
router.put('/availability', authMiddleware, roleMiddleware('provider'), updateProviderAvailability);
router.post('/availability/block-slot', authMiddleware, roleMiddleware('provider'), blockProviderSlot);
router.get('/bookings', authMiddleware, roleMiddleware('provider'), getProviderBookings);
router.post('/bookings/accept', authMiddleware, roleMiddleware('provider'), acceptBooking);
router.post('/bookings/reject', authMiddleware, roleMiddleware('provider'), rejectBooking);
router.post('/bookings/:bookingId/quotation', authMiddleware, roleMiddleware('provider'), submitInspectionQuotation);
router.put('/bookings/:bookingId/status', authMiddleware, roleMiddleware('provider'), updateProviderBookingStatus);
router.get('/slots/available', getAvailableSlots);
router.get('/', getAllProviders);
router.get('/:id', getProviderById);
router.put('/', authMiddleware, roleMiddleware('provider'), updateProviderProfile);

export default router;
