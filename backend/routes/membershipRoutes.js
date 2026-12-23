import express from 'express';
import {
  createMembershipPlan,
  deactivateMembershipPlan,
  getAllMembershipPlans,
  getMembershipPlans,
  getMyMembership,
  purchaseMembership,
  updateMembershipPlan,
} from '../controllers/membershipController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();

router.get('/plans', getMembershipPlans);
router.get('/my', authMiddleware, roleMiddleware('customer'), getMyMembership);
router.post('/plans/:planId/purchase', authMiddleware, roleMiddleware('customer'), purchaseMembership);
router.get('/admin/plans', authMiddleware, roleMiddleware('admin'), getAllMembershipPlans);
router.post('/admin/plans', authMiddleware, roleMiddleware('admin'), createMembershipPlan);
router.put('/admin/plans/:id', authMiddleware, roleMiddleware('admin'), updateMembershipPlan);
router.delete('/admin/plans/:id', authMiddleware, roleMiddleware('admin'), deactivateMembershipPlan);

export default router;
