import { createHash, randomBytes, randomUUID } from 'node:crypto';
import ProviderRegistration from '../models/ProviderRegistration.js';
import { createProviderPaymentLink, PROVIDER_REGISTRATION_FEE } from './cashfree.js';

export const createProviderRegistrationPayment = async ({ userId, providerId, customer }) => {
  const publicReference = randomBytes(32).toString('hex');
  const registration = await ProviderRegistration.create({
    userId,
    providerId,
    amount: PROVIDER_REGISTRATION_FEE,
    currency: 'INR',
    paymentStatus: 'Pending',
    approvalStatus: 'Pending',
    publicReferenceHash: createHash('sha256').update(publicReference).digest('hex'),
  });

  let paymentLink;
  try {
    paymentLink = await createProviderPaymentLink({
      registrationId: registration._id,
      publicReference,
      customerName: customer.name,
      customerPhone: customer.phone,
      customerEmail: customer.email,
      idempotencyKey: randomUUID(),
    });

    registration.cashfreeLinkId = paymentLink.linkId;
    registration.cashfreeCfLinkId = paymentLink.cfLinkId;
    registration.paymentUrl = paymentLink.paymentUrl;
    await registration.save();
  } catch (error) {
    await ProviderRegistration.deleteOne({ _id: registration._id });
    throw error;
  }

  return { registration, paymentLink };
};
