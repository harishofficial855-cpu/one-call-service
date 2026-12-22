import mongoose from 'mongoose';
import { randomUUID } from 'node:crypto';
import MembershipPlan from '../models/MembershipPlan.js';
import Subscription from '../models/Subscription.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { createCashfreeOrder } from '../services/cashfree.js';
import { createNotifications } from '../services/notifications.js';

const validatePlan = (body) => {
  const { name, price, durationDays, discountPercent = 0, maxDiscount = null, maxDiscountUses = 0, benefits = [] } = body || {};
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
      !Number.isFinite(Number(price)) || Number(price) < 0 ||
      !Number.isInteger(Number(durationDays)) || Number(durationDays) < 1 || Number(durationDays) > 3650 ||
      !Number.isFinite(Number(discountPercent)) || Number(discountPercent) < 0 || Number(discountPercent) > 100 ||
      (maxDiscount !== null && maxDiscount !== undefined && (!Number.isFinite(Number(maxDiscount)) || Number(maxDiscount) < 0)) ||
      !Number.isInteger(Number(maxDiscountUses)) || Number(maxDiscountUses) < 0 ||
      !Array.isArray(benefits) || benefits.length > 20 ||
      benefits.some((benefit) => typeof benefit !== 'string' || !benefit.trim() || benefit.length > 200)) {
    return null;
  }
  return {
    name: name.trim(),
    description: typeof body.description === 'string' ? body.description.trim() : '',
    price: Number(price),
    durationDays: Number(durationDays),
    discountPercent: Number(discountPercent),
    maxDiscount: maxDiscount === '' ? null : maxDiscount === null || maxDiscount === undefined ? null : Number(maxDiscount),
    maxDiscountUses: Number(maxDiscountUses),
    benefits: benefits.map((benefit) => benefit.trim()),
    ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
  };
};

export const getMembershipPlans = asyncHandler(async (req, res) => {
  const plans = await MembershipPlan.find({ isActive: true }).sort({ price: 1, createdAt: -1 }).lean();
  return res.status(200).json({ success: true, count: plans.length, plans });
});

export const getAllMembershipPlans = asyncHandler(async (req, res) => {
  const plans = await MembershipPlan.find().sort({ createdAt: -1 }).lean();
  return res.status(200).json({ success: true, count: plans.length, plans });
});

export const createMembershipPlan = asyncHandler(async (req, res) => {
  const planData = validatePlan(req.body);
  if (!planData) return res.status(400).json({ success: false, message: 'Membership plan details are invalid.' });
  const plan = await MembershipPlan.create(planData);
  return res.status(201).json({ success: true, plan });
});

export const updateMembershipPlan = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Membership plan ID is invalid.' });
  }
  const planData = validatePlan(req.body);
  if (!planData) return res.status(400).json({ success: false, message: 'Membership plan details are invalid.' });
  const plan = await MembershipPlan.findByIdAndUpdate(
    req.params.id,
    { $set: planData },
    { returnDocument: 'after', runValidators: true }
  );
  if (!plan) return res.status(404).json({ success: false, message: 'Membership plan not found.' });
  return res.status(200).json({ success: true, plan });
});

export const deactivateMembershipPlan = asyncHandler(async (req, res) => {
  const plan = await MembershipPlan.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: false } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!plan) return res.status(404).json({ success: false, message: 'Membership plan not found.' });
  return res.status(200).json({ success: true, plan });
});

export const purchaseMembership = asyncHandler(async (req, res) => {
  const { planId } = req.params;
  if (!mongoose.isValidObjectId(planId)) {
    return res.status(400).json({ success: false, message: 'Membership plan ID is invalid.' });
  }
  const plan = await MembershipPlan.findOne({ _id: planId, isActive: true });
  if (!plan) return res.status(404).json({ success: false, message: 'Active membership plan not found.' });
  const pendingSubscription = await Subscription.findOne({
    userId: req.user.id,
    planId,
    status: 'Pending',
    paymentStatus: 'Pending',
  }).select('+cashfreeIdempotencyKey +paymentSessionId');
  if (pendingSubscription?.paymentSessionId) {
    return res.status(200).json({
      success: true,
      subscriptionId: pendingSubscription._id,
      paymentSessionId: pendingSubscription.paymentSessionId,
      amount: pendingSubscription.price,
      currency: 'INR',
      status: pendingSubscription.paymentStatus,
      cashfreeEnvironment: process.env.CASHFREE_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
    });
  }

  const user = await User.findById(req.user.id).select('name email phone');
  if (!user?.phone) return res.status(400).json({ success: false, message: 'A verified phone number is required to purchase membership.' });
  const subscription = pendingSubscription || await Subscription.create({
    userId: req.user.id,
    planId: plan._id,
    planName: plan.name,
    price: plan.price,
    durationDays: plan.durationDays,
    benefits: plan.benefits,
    discountPercent: plan.discountPercent,
    maxDiscount: plan.maxDiscount,
    maxDiscountUses: plan.maxDiscountUses,
    isActive: false,
    status: plan.price === 0 ? 'Active' : 'Pending',
    paymentStatus: plan.price === 0 ? 'Paid' : 'Pending',
    startDate: plan.price === 0 ? new Date() : null,
    endDate: plan.price === 0 ? new Date(Date.now() + plan.durationDays * 86400000) : null,
    cashfreeIdempotencyKey: plan.price === 0 ? undefined : randomUUID(),
  });
  if (plan.price === 0) {
    subscription.isActive = true;
    await subscription.save();
    return res.status(201).json({ success: true, subscription });
  }

  const orderId = `ocs-member-${subscription._id}`;
  const order = await createCashfreeOrder({
    orderId,
    amount: subscription.price,
    customerId: req.user.id,
    customerName: user.name,
    customerPhone: user.phone,
    customerEmail: user.email,
    note: `Membership ${subscription.planName}`,
    tags: { subscription_id: String(subscription._id) },
    idempotencyKey: subscription.cashfreeIdempotencyKey,
    returnUrl: process.env.CASHFREE_MEMBERSHIP_RETURN_URL || process.env.CASHFREE_SERVICE_RETURN_URL,
  });
  subscription.cashfreeOrderId = order.orderId;
  subscription.transactionId = order.cfOrderId;
  subscription.paymentSessionId = order.paymentSessionId;
  await subscription.save();
  return res.status(201).json({
    success: true,
    subscriptionId: subscription._id,
    paymentSessionId: order.paymentSessionId,
    amount: subscription.price,
    currency: 'INR',
    status: 'Pending',
    cashfreeEnvironment: process.env.CASHFREE_ENVIRONMENT === 'production' ? 'production' : 'sandbox',
  });
});

export const getMyMembership = asyncHandler(async (req, res) => {
  const subscriptions = await Subscription.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
  return res.status(200).json({ success: true, subscriptions });
});

export const notifyMembershipPaid = async (subscription) => {
  await createNotifications([{
    userId: subscription.userId,
    type: 'Payment Successful',
    title: 'Membership activated',
    message: `${subscription.planName} membership is active until ${subscription.endDate.toISOString().slice(0, 10)}.`,
  }]);
};
