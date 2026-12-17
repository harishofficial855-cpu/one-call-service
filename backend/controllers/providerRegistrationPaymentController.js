import { createHash } from 'node:crypto';
import Provider from '../models/Provider.js';
import ProviderRegistration from '../models/ProviderRegistration.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { createNotifications } from '../services/notifications.js';
import {
  getCashfreePaymentLink,
  verifyCashfreeWebhookSignature,
  PROVIDER_REGISTRATION_FEE,
} from '../services/cashfree.js';

const moneyInPaise = (amount) => {
  const parsed = Number(amount);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : NaN;
};

export const isVerifiedProviderRegistrationLink = (registration, link) => {
  const amountPaid = moneyInPaise(link?.link_amount_paid);
  const amountDue = moneyInPaise(link?.link_amount);
  return Boolean(
    link &&
    link.link_id === registration.cashfreeLinkId &&
    String(link.link_notes?.registration_id || '') === String(registration._id) &&
    (!registration.cashfreeCfLinkId || String(link.cf_link_id) === String(registration.cashfreeCfLinkId)) &&
    link.link_status === 'PAID' &&
    link.link_currency === 'INR' &&
    amountDue === PROVIDER_REGISTRATION_FEE * 100 &&
    amountPaid === PROVIDER_REGISTRATION_FEE * 100 &&
    link.link_partial_payments !== true
  );
};

const confirmProviderRegistrationPayment = async (registration, link, eventData = {}) => {
  if (!isVerifiedProviderRegistrationLink(registration, link)) return false;

  const paymentTime = eventData.payment_time || eventData.event_time || link.payment_time;
  const parsedPaymentTime = paymentTime ? new Date(paymentTime) : null;
  const paidAt = parsedPaymentTime && !Number.isNaN(parsedPaymentTime.getTime()) ? parsedPaymentTime : new Date();
  const providerUpdate = await Provider.updateOne(
    { _id: registration.providerId, registrationPaymentStatus: { $in: ['Pending', 'Paid'] } },
    { $set: { registrationPaymentStatus: 'Paid', registrationPaidAt: paidAt } }
  );
  if (providerUpdate.matchedCount !== 1) {
    throw new Error('Provider profile was not available while confirming registration payment.');
  }

  const registrationUpdate = await ProviderRegistration.updateOne(
    { _id: registration._id, paymentStatus: { $ne: 'Paid' } },
    {
      $set: {
        paymentStatus: 'Paid',
        cashfreeCfLinkId: link.cf_link_id || registration.cashfreeCfLinkId,
        paymentAmount: Number(link.link_amount_paid),
        cashfreePaymentId: eventData.cf_payment_id || eventData.payment_id || link.cf_payment_id || registration.cashfreePaymentId,
        transactionId: eventData.transaction_id || eventData.order?.transaction_id || link.transaction_id || link.order?.transaction_id || registration.transactionId,
        cashfreeOrderId: eventData.cf_order_id || eventData.order_id || eventData.order?.order_id || link.order?.order_id || registration.cashfreeOrderId,
        paymentEventType: eventData.type || 'PAYMENT_LINK_STATUS_VERIFIED',
        paidAt,
      },
    }
  );
  if (registrationUpdate.modifiedCount === 1) {
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    await createNotifications(admins.map(({ _id }) => ({
      userId: _id,
      type: 'Provider Registration Paid',
      title: 'Provider registration payment verified',
      message: 'A new provider registration has paid the ₹1,000 fee and is ready for admin review.',
    })));
  }
  return true;
};

export const getProviderRegistrationPaymentStatus = asyncHandler(async (req, res) => {
  const reference = typeof req.body?.reference === 'string' ? req.body.reference : '';
  if (!/^[a-f0-9]{64}$/i.test(reference)) {
    return res.status(400).json({ success: false, message: 'A valid payment reference is required.' });
  }

  const referenceHash = createHash('sha256').update(reference).digest('hex');
  const registration = await ProviderRegistration.findOne({ publicReferenceHash: referenceHash });
  if (!registration) {
    return res.status(404).json({ success: false, message: 'Provider registration was not found.' });
  }

  if (registration.paymentStatus !== 'Paid') {
    const link = await getCashfreePaymentLink(registration.cashfreeLinkId);
    await confirmProviderRegistrationPayment(registration, link);
  }
  const updatedRegistration = await ProviderRegistration.findById(registration._id);
  const user = await User.findById(registration.userId).select('approvalStatus');

  return res.status(200).json({
    success: true,
    paymentStatus: updatedRegistration.paymentStatus,
    approvalStatus: user?.approvalStatus || 'Pending',
    paymentUrl: updatedRegistration.paymentStatus === 'Pending' ? updatedRegistration.paymentUrl : undefined,
  });
});

export const cashfreeProviderRegistrationWebhook = asyncHandler(async (req, res) => {
  const rawBody = req.rawBody;
  const timestamp = req.get('x-webhook-timestamp');
  const signature = req.get('x-webhook-signature');
  const secret = process.env.CASHFREE_CLIENT_SECRET?.trim();

  if (!verifyCashfreeWebhookSignature(rawBody, timestamp, signature, secret)) {
    return res.status(401).json({ success: false, message: 'Invalid Cashfree webhook signature.' });
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid Cashfree webhook payload.' });
  }

  if (event.type !== 'PAYMENT_LINK_EVENT') {
    return res.status(200).json({ success: true, ignored: true });
  }
  const eventData = event.data;
  if (!eventData || typeof eventData.link_id !== 'string') {
    return res.status(400).json({ success: false, message: 'Cashfree payment link ID is missing.' });
  }

  const registration = await ProviderRegistration.findOne({ cashfreeLinkId: eventData.link_id });
  if (!registration) {
    console.warn('Cashfree provider-registration webhook referenced an unknown payment link.');
    return res.status(200).json({ success: true, ignored: true });
  }

  if (registration.paymentStatus === 'Paid') {
    return res.status(200).json({ success: true, duplicate: true });
  }

  if (eventData.link_status === 'PAID') {
    const link = await getCashfreePaymentLink(registration.cashfreeLinkId);
    const confirmed = await confirmProviderRegistrationPayment(registration, link, eventData);
    if (!confirmed) {
      return res.status(409).json({ success: false, message: 'Cashfree payment details did not match this registration.' });
    }
  }

  return res.status(200).json({ success: true });
});
