import express from 'express';
import {
  createBooking,
  getBookingById,
  getMyBookings,
  updateBookingStatus,
  cancelBooking,
  getAllBookings,
  respondToInspectionQuotation,
} from '../controllers/bookingController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.post('/', authMiddleware, roleMiddleware('customer'), createBooking);
router.get('/my-bookings', authMiddleware, roleMiddleware('customer'), getMyBookings);
router.post('/:bookingId/quotations/:quotationId/respond', authMiddleware, roleMiddleware('customer'), respondToInspectionQuotation);
router.get('/:id', authMiddleware, getBookingById);
router.put('/:id/status', authMiddleware, roleMiddleware('admin'), updateBookingStatus);
router.put('/:id/cancel', authMiddleware, roleMiddleware('customer', 'admin'), cancelBooking);
router.get('/', authMiddleware, roleMiddleware('admin'), getAllBookings);

export default router;
