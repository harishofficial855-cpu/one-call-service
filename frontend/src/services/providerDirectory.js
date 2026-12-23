const normalize = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');

export const getPublicProviderWorks = (provider) => (
  Array.isArray(provider.works)
    ? provider.works.filter((work) => (
      typeof work?.name === 'string' &&
      work.name.trim().length > 0 &&
      Number.isFinite(Number(work.basePrice)) &&
      Number(work.basePrice) > 0 &&
      work.isActive !== false &&
      work.isDeleted !== true &&
      work.moderationStatus !== 'Suspended' &&
      (!work.approvalStatus || work.approvalStatus === 'Approved')
    ))
    : []
);

export const hasPublicWorks = (provider) => getPublicProviderWorks(provider).length > 0;

export const getPublicProviderCategory = (provider) => (
  (typeof provider.serviceCategory === 'string' && provider.serviceCategory.trim())
    || getPublicProviderWorks(provider).find((work) => typeof work.category === 'string' && work.category.trim())?.category
    || ''
);

const isPublicProviderEligible = (provider) => (
  provider.isActive === true &&
  provider.approvalStatus === 'Approved' &&
  hasPublicWorks(provider) &&
  (
    provider.registrationSource === 'Legacy user registration' ||
    provider.isVerified === true
  )
);

const getProviderLocations = (provider) => [
  provider.location,
  ...(Array.isArray(provider.serviceLocations) ? provider.serviceLocations : []),
  ...getPublicProviderWorks(provider).map((work) => work.serviceLocation),
].filter((value) => typeof value === 'string' && value.trim());

export const filterPublicProviders = (providers, { search = '', category = '', location = '' } = {}) => {
  const query = normalize(search);
  const selectedCategory = normalize(category);
  const selectedLocation = normalize(location);

  return providers.filter((provider) => {
    if (!isPublicProviderEligible(provider)) return false;

    const works = getPublicProviderWorks(provider);
    const providerCategory = getPublicProviderCategory(provider);
    const searchable = [
      provider.userId?.name,
      providerCategory,
      ...works.flatMap((work) => [work.name, work.category]),
    ].map(normalize);
    const locations = getProviderLocations(provider).map(normalize);

    return (!query || searchable.some((value) => value.includes(query)))
      && (!selectedCategory || normalize(providerCategory) === selectedCategory || works.some((work) => normalize(work.category) === selectedCategory))
      && (!selectedLocation || locations.includes(selectedLocation));
  });
};

export const getPublicProviderCategories = (providers) => [...new Set(
  providers.filter(isPublicProviderEligible)
    .flatMap((provider) => [
      getPublicProviderCategory(provider),
      ...getPublicProviderWorks(provider).map((work) => work.category),
    ])
    .filter((value) => typeof value === 'string' && value.trim())
)].sort((left, right) => left.localeCompare(right));

export const getPublicProviderLocations = (providers) => [...new Set(
  providers.filter(isPublicProviderEligible).flatMap(getProviderLocations)
)].sort((left, right) => left.localeCompare(right));
