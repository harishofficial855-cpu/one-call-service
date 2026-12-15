import express from 'express';
import {
  register,
  registerProvider,
  login,
  loginCustomer,
  loginProvider,
  loginWithGoogle,
  requestCustomerPasswordReset,
  resetCustomerPassword,
  getProfile,
  updateProfile,
  changePassword,
} from '../controllers/authController.js';
import { authMiddleware } from '../middleware/auth.js';
import { passwordResetRateLimit } from '../middleware/passwordResetRateLimit.js';
import { providerRegistrationRateLimit } from '../middleware/providerRegistrationRateLimit.js';
import { getProviderRegistrationPaymentStatus } from '../controllers/providerRegistrationPaymentController.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/customer/login', loginCustomer);
router.post('/provider/login', loginProvider);
router.post('/provider/register', providerRegistrationRateLimit, registerProvider);
router.post('/provider/registration-payment-status', providerRegistrationRateLimit, getProviderRegistrationPaymentStatus);
router.post('/google', loginWithGoogle);
router.post('/password-reset/request', passwordResetRateLimit, requestCustomerPasswordReset);
router.post('/password-reset/confirm', passwordResetRateLimit, resetCustomerPassword);
router.get('/me', authMiddleware, getProfile);
router.put('/profile', authMiddleware, updateProfile);
router.put('/change-password', authMiddleware, changePassword);

export default router;
