import Provider from '../models/Provider.js';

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
    $or: [
      { serviceLocations: { $in: coverage } },
      { location: { $in: coverage } },
    ],
  }).select('_id userId');
};
