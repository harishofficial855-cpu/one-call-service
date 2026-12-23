const normalize = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
export const MIN_PUBLIC_PROVIDER_WORKS = 7;

export const hasCompleteProviderCatalog = (provider) => (
  Array.isArray(provider.works) && provider.works.length >= MIN_PUBLIC_PROVIDER_WORKS
);

const isPublicProviderEligible = (provider) => (
  provider.isActive === true &&
  hasCompleteProviderCatalog(provider) &&
  (
    provider.registrationSource === 'Legacy user registration'
      ? !['Pending', 'Rejected'].includes(provider.approvalStatus)
      : provider.isVerified === true
  )
);

export const filterPublicProviders = (providers, { search = '', category = '', location = '' } = {}) => {
  const query = normalize(search);
  const selectedCategory = normalize(category);
  const selectedLocation = normalize(location);

  return providers.filter((provider) => {
    if (!isPublicProviderEligible(provider)) return false;
    if (['Pending', 'Rejected'].includes(provider.approvalStatus)) return false;

    const name = normalize(provider.userId?.name);
    const providerCategory = normalize(provider.serviceCategory);
    const locations = [provider.location, ...(Array.isArray(provider.serviceLocations) ? provider.serviceLocations : [])]
      .map(normalize)
      .filter(Boolean);

    return (!query || name.includes(query))
      && (!selectedCategory || providerCategory === selectedCategory)
      && (!selectedLocation || locations.includes(selectedLocation));
  });
};

export const getPublicProviderCategories = (providers) => [...new Set(
  providers.filter(isPublicProviderEligible)
    .map((provider) => provider.serviceCategory)
    .filter((value) => typeof value === 'string' && value.trim())
)].sort((left, right) => left.localeCompare(right));

export const getPublicProviderLocations = (providers) => [...new Set(
  providers.filter(isPublicProviderEligible).flatMap((provider) => [
    provider.location,
    ...(Array.isArray(provider.serviceLocations) ? provider.serviceLocations : []),
  ]).filter((value) => typeof value === 'string' && value.trim())
)].sort((left, right) => left.localeCompare(right));
