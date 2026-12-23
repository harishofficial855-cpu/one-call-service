import { SERVICE_CATEGORIES } from '../models/Service.js';

export const findLegacyService = (user, services) => {
  const userId = user._id?.toString();
  if (userId) {
    const exactMatches = (services || []).filter(
      (service) => service.createdBy?.toString() === userId
    );
    if (exactMatches.length === 1) return exactMatches[0];
  }
  return null;
};

export const auditLegacyProviderMappings = (providerUsers = [], services = []) => {
  const audit = {
    exactIdMatches: [],
    ambiguousExactIdMatches: [],
    unmatched: [],
  };

  for (const user of providerUsers) {
    const userId = user._id?.toString();
    const exactMatches = userId
      ? (services || []).filter((service) => service.createdBy?.toString() === userId)
      : [];
    if (exactMatches.length > 0) {
      if (exactMatches.length > 1) {
        audit.ambiguousExactIdMatches.push({
          userId,
          name: user.name,
          phone: user.phone,
          serviceCount: exactMatches.length,
        });
        continue;
      }
      audit.exactIdMatches.push({
        userId,
        name: user.name,
        phone: user.phone,
        serviceCount: exactMatches.length,
        selectedServiceId: exactMatches[0]._id?.toString() || null,
      });
      continue;
    }

    audit.unmatched.push({ userId, name: user.name, phone: user.phone, reason: 'No exact createdBy match' });
  }

  return audit;
};

export const mapLegacyProvider = (user, services) => {
  const service = findLegacyService(user, services);
  const exactMatches = user._id
    ? (services || []).filter((item) => item.createdBy?.toString() === user._id.toString())
    : [];
  const mappingStatus = service
    ? 'verified-exact-id'
    : exactMatches.length > 1
      ? 'ambiguous-exact-id'
      : 'unresolved';
  const userCategory = typeof user.serviceCategory === 'string' ? user.serviceCategory.trim() : '';
  const trustedUserCategory = user.serviceCategoryAdminAssigned === true || SERVICE_CATEGORIES.includes(userCategory);
  const serviceCategory = service?.category || (trustedUserCategory ? userCategory : '');
  const experience = service?.experience || '';
  const description = service?.description || '';
  const location = service?.serviceLocation || service?.address || '';

  return {
    _id: user._id,
    userId: {
      _id: user._id,
      name: user.name,
      phone: user.phone,
    },
    approvalStatus: user.approvalStatus || 'Approved',
    serviceCategory,
    experience,
    description,
    specialization: [],
    location,
    serviceLocations: location ? [location] : [],
    availability: null,
    availableTime: service?.availableTime || '',
    isActive: user.isActive,
    isVerified: false,
    registrationSource: 'Legacy user registration',
    legacyMappingStatus: mappingStatus,
    createdAt: user.createdAt,
  };
};
