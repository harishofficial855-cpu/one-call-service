import express from 'express';
import {
  createPayment,
  getPaymentById,
  getMyPayments,
  getAllPayments,
  updatePaymentStatus,
  initiateCashfreeRefund,
  cashfreeServicePaymentWebhook,
} from '../controllers/paymentController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { cashfreeProviderRegistrationWebhook } from '../controllers/providerRegistrationPaymentController.js';

const router = express.Router();

router.post('/cashfree/provider-registration/webhook', cashfreeProviderRegistrationWebhook);
router.post('/cashfree/service/webhook', cashfreeServicePaymentWebhook);
router.post('/', authMiddleware, roleMiddleware('customer'), createPayment);
router.get('/my-payments', authMiddleware, roleMiddleware('customer'), getMyPayments);
router.get('/:id', authMiddleware, getPaymentById);
router.get('/', authMiddleware, roleMiddleware('admin'), getAllPayments);
router.put('/:id', authMiddleware, roleMiddleware('admin'), updatePaymentStatus);
router.post('/:id/refunds', authMiddleware, roleMiddleware('admin'), initiateCashfreeRefund);

export default router;
