export const normalizeServicesResponse = (data) => {
  if (!Array.isArray(data?.services)) return [];
  return data.services.filter((service) => (
    service &&
    typeof service === 'object' &&
    service._id &&
    typeof service.name === 'string'
  )).map((service) => ({
    ...service,
    category: typeof service.category === 'string' ? service.category : 'Other',
    description: typeof service.description === 'string' ? service.description : '',
    image: typeof service.image === 'string' ? service.image : '',
    profilePhoto: typeof service.profilePhoto === 'string' ? service.profilePhoto : '',
    basePrice: Number.isFinite(Number(service.basePrice)) ? Number(service.basePrice) : 0,
    rating: Number.isFinite(Number(service.rating)) ? Number(service.rating) : 0,
    reviewCount: Number.isFinite(Number(service.reviewCount)) ? Number(service.reviewCount) : 0,
  }));
};

export const fetchServices = async (path = '') => {
  const { default: api } = await import('./api.js');
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data } = await api.get(`/services${path}`, { timeout: 30000 });
      return normalizeServicesResponse(data);
    } catch (error) {
      lastError = error;
      if (attempt === 0 && (
        error.code === 'ECONNABORTED' ||
        !error.response ||
        error.response.status >= 500
      )) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
};
