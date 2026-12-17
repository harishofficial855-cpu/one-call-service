import express from 'express';
import {
  getLeadAnalytics,
  getLeadAiSummary,
  getLeadEventDetails,
} from '../controllers/trackingController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { trackingRateLimit } from '../middleware/trackingRateLimit.js';

const router = express.Router();

router.get('/leads', authMiddleware, roleMiddleware('admin'), getLeadAnalytics);
router.get('/leads/summary', authMiddleware, roleMiddleware('admin'), trackingRateLimit, getLeadAiSummary);
router.get('/leads/:id', authMiddleware, roleMiddleware('admin'), getLeadEventDetails);

export default router;
