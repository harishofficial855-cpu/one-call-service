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
import { requestProviderPhoneOtp, verifyProviderPhoneOtpCode } from '../controllers/providerOtpController.js';
import { providerRegistrationUploads } from '../middleware/providerRegistrationUploads.js';

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.post('/customer/login', loginCustomer);
router.post('/provider/login', loginProvider);
router.post('/provider/phone-otp/request', providerRegistrationRateLimit, requestProviderPhoneOtp);
router.post('/provider/phone-otp/verify', providerRegistrationRateLimit, verifyProviderPhoneOtpCode);
router.post('/provider/register', providerRegistrationRateLimit, providerRegistrationUploads, registerProvider);
router.post('/google', loginWithGoogle);
router.post('/password-reset/request', passwordResetRateLimit, requestCustomerPasswordReset);
router.post('/password-reset/confirm', passwordResetRateLimit, resetCustomerPassword);
router.get('/me', authMiddleware, getProfile);
router.put('/profile', authMiddleware, updateProfile);
router.put('/change-password', authMiddleware, changePassword);

export default router;
