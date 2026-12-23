import express from 'express';
import {
  loginAdmin,
  requestAdminPasswordReset,
  resetAdminPassword,
  renameResendApiKey,
  getDashboardStats,
  getAllCustomers,
  getCustomerById,
  getAllProviders,
  verifyProvider,
  activateUser,
  deleteUser,
  getAdminCommissions,
  getProviderAvailabilityOverview,
} from '../controllers/adminController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { adminLoginRateLimit } from '../middleware/adminLoginRateLimit.js';
import { adminPasswordResetRateLimit } from '../middleware/adminPasswordResetRateLimit.js';
import {
  getAnalyticsReport,
  getLeadAnalytics,
  getLeadAiSummary,
  getLeadEventDetails,
} from '../controllers/trackingController.js';
import {
  getRegistrations,
  updateProviderServiceCategory,
  updateRegistrationStatus,
} from '../controllers/adminRegistrationController.js';
import { trackingRateLimit } from '../middleware/trackingRateLimit.js';
import { activeAdminMiddleware } from '../middleware/activeAdmin.js';
import { getAdminProviderUpload } from '../controllers/providerUploadController.js';
import {
  createAdminProviderWork,
  deleteAdminProviderWork,
  getAdminProviderWorks,
  updateAdminProviderWork,
} from '../controllers/providerWorkController.js';
import {
  listProviderVerifications,
  getProviderVerification,
  createProviderVerification,
  approveProviderVerification,
  rejectProviderVerification,
  revokeProviderVerification,
} from '../controllers/providerServiceVerificationController.js';
import {
  getAdminCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/categoryController.js';
import {
  createAdminService,
  deleteAdminService,
  getAdminServices,
  updateAdminService,
  updateAdminServiceStatus,
} from '../controllers/serviceManagementController.js';
import { deleteAdminProvider } from '../controllers/adminProviderDeletionController.js';

const router = express.Router();

router.post('/login', adminLoginRateLimit, loginAdmin);
router.post('/password-reset/request', adminPasswordResetRateLimit, requestAdminPasswordReset);
router.post('/password-reset/confirm', adminPasswordResetRateLimit, resetAdminPassword);
router.post('/email/resend-api-key/rename', authMiddleware, roleMiddleware('admin'), renameResendApiKey);
router.get('/stats', authMiddleware, roleMiddleware('admin'), getDashboardStats);
router.get('/commissions', authMiddleware, roleMiddleware('admin'), getAdminCommissions);
router.get('/provider-availability', authMiddleware, roleMiddleware('admin'), getProviderAvailabilityOverview);
router.get('/services', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, getAdminServices);
router.post('/services', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, createAdminService);
router.put('/services/:id', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, updateAdminService);
router.patch('/services/:id/status', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, updateAdminServiceStatus);
router.delete('/services/:id', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, deleteAdminService);
router.get('/categories', authMiddleware, roleMiddleware('admin'), getAdminCategories);
router.post('/categories', authMiddleware, roleMiddleware('admin'), createCategory);
router.put('/categories/:id', authMiddleware, roleMiddleware('admin'), updateCategory);
router.delete('/categories/:id', authMiddleware, roleMiddleware('admin'), deleteCategory);
router.get('/analytics', authMiddleware, roleMiddleware('admin'), getAnalyticsReport);
router.get('/leads', authMiddleware, roleMiddleware('admin'), getLeadAnalytics);
router.get('/leads/summary', authMiddleware, roleMiddleware('admin'), trackingRateLimit, getLeadAiSummary);
router.get('/leads/:id', authMiddleware, roleMiddleware('admin'), getLeadEventDetails);
router.get('/customers', authMiddleware, roleMiddleware('admin'), getAllCustomers);
router.get('/customers/:id', authMiddleware, roleMiddleware('admin'), getCustomerById);
router.get('/providers', authMiddleware, roleMiddleware('admin'), getAllProviders);
router.put('/providers/:id/verify', authMiddleware, roleMiddleware('admin'), verifyProvider);
router.patch('/providers/:providerUserId/service-category', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, updateProviderServiceCategory);
router.delete('/providers/:providerUserId', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, deleteAdminProvider);
router.get('/registrations', authMiddleware, roleMiddleware('admin'), getRegistrations);
router.patch('/registrations/:role/:id', authMiddleware, roleMiddleware('admin'), updateRegistrationStatus);
router.get('/provider-uploads/:id', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, getAdminProviderUpload);
router.get('/providers/:providerUserId/works', authMiddleware, roleMiddleware('admin'), getAdminProviderWorks);
router.post('/providers/:providerUserId/works', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, createAdminProviderWork);
router.put('/providers/:providerUserId/works/:workId', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, updateAdminProviderWork);
router.delete('/providers/:providerUserId/works/:workId', authMiddleware, roleMiddleware('admin'), activeAdminMiddleware, deleteAdminProviderWork);
router.put('/users/:id/activate', authMiddleware, roleMiddleware('admin'), activateUser);
router.delete('/users/:id', authMiddleware, roleMiddleware('admin'), deleteUser);
router.get('/provider-verifications', authMiddleware, activeAdminMiddleware, listProviderVerifications);
router.get('/providers/:providerUserId/service-verification', authMiddleware, activeAdminMiddleware, getProviderVerification);
router.post('/providers/:providerUserId/service-verification', authMiddleware, activeAdminMiddleware, createProviderVerification);
router.post('/providers/:providerUserId/service-verification/:verificationId/approve', authMiddleware, activeAdminMiddleware, approveProviderVerification);
router.post('/providers/:providerUserId/service-verification/:verificationId/reject', authMiddleware, activeAdminMiddleware, rejectProviderVerification);
router.post('/providers/:providerUserId/service-verification/:verificationId/revoke', authMiddleware, activeAdminMiddleware, revokeProviderVerification);

export default router;
