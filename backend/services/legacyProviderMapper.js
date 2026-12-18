export const normalizeMatchValue = (value) => (
  typeof value === 'string'
    ? (() => {
      const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (/^\d{12}$/.test(normalized) && normalized.startsWith('91')) return normalized.slice(2);
      if (/^0\d{10}$/.test(normalized)) return normalized.slice(1);
      return normalized;
    })()
    : ''
);

export const nestedAddressLocation = (address) => {
  if (!address || typeof address !== 'object') return '';
  return [address.area, address.city, address.street, address.state]
    .find((value) => typeof value === 'string' && value.trim())?.trim() || '';
};

const sortDeterministically = (items) => [...items].sort((left, right) => {
  const leftTime = new Date(left.createdAt || 0).getTime();
  const rightTime = new Date(right.createdAt || 0).getTime();
  if (leftTime !== rightTime) return rightTime - leftTime;
  return String(right._id || '').localeCompare(String(left._id || ''));
});

export const findLegacyService = (user, services, providerUsers = []) => {
  const userId = user._id?.toString();
  if (userId) {
    const exactMatches = (services || []).filter(
      (service) => service.createdBy?.toString() === userId
    );
    if (exactMatches.length) return sortDeterministically(exactMatches)[0];
  }

  const phone = normalizeMatchValue(user.phone);
  if (phone) {
    const providerMatches = (providerUsers || []).filter(
      (provider) => normalizeMatchValue(provider.phone) === phone
    );
    if (providerMatches.length === 1) {
      const serviceMatches = (services || []).filter(
        (service) => normalizeMatchValue(service.phone) === phone
      );
      if (serviceMatches.length === 1) return serviceMatches[0];
    }
  }

  const name = normalizeMatchValue(user.name);
  if (name) {
    const providerMatches = (providerUsers || []).filter(
      (provider) => normalizeMatchValue(provider.name) === name
    );
    if (providerMatches.length === 1) {
      const serviceMatches = (services || []).filter(
        (service) => normalizeMatchValue(service.providerName) === name
      );
      if (serviceMatches.length === 1) return serviceMatches[0];
    }
  }

  return null;
};

export const mapLegacyProvider = (user, services, providerUsers = []) => {
  const service = findLegacyService(user, services, providerUsers);
  const addressLocation = nestedAddressLocation(user.address);
  const serviceCategory = user.serviceCategory || user.serviceName || service?.category || '';
  const experience = user.experience || service?.experience || '';
  const description = user.serviceDescription || service?.description || '';
  const location = user.serviceLocation
    || addressLocation
    || service?.serviceLocation
    || service?.address
    || '';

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
    availableTime: user.availableTime || service?.availableTime || '',
    isActive: user.isActive,
    isVerified: true,
    registrationSource: 'Legacy user registration',
    createdAt: user.createdAt,
  };
};
