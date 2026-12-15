import Provider from '../models/Provider.js';
import { PROVIDER_REGISTRATION_PAYMENT_ELIGIBLE_STATUSES } from './providerPaymentEligibility.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const findEligibleProviders = (serviceCategory, location) => {
  const coverage = [...new Set([location.city, location.area, location.pincode]
    .filter((value) => typeof value === 'string' && value.trim())
    .map((value) => new RegExp(escapeRegex(value.trim()), 'i')))];
  if (!coverage.length) return [];

  return Provider.find({
    serviceCategory,
    isActive: true,
    isVerified: true,
    $and: [
      { $or: [
        { registrationPaymentStatus: { $in: PROVIDER_REGISTRATION_PAYMENT_ELIGIBLE_STATUSES } },
        { registrationPaymentStatus: { $exists: false } },
      ] },
      { $or: [
        { serviceLocations: { $in: coverage } },
        { location: { $in: coverage } },
      ] },
    ],
  }).select('_id userId');
};
