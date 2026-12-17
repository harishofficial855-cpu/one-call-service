export const SITE_URL = 'https://one-call-service-d3r2.vercel.app';

export const BUSINESS = {
  name: 'One Call Service',
  telephone: '+919989730775',
  email: 'harishoffical855@gmail.com',
  areaServed: ['Warangal', 'Hanamkonda'],
};

const serviceTypes = [
  {
    slug: 'plumber',
    name: 'Plumber',
    category: 'Plumber',
    keywords: 'plumber, plumbing service, pipe repair, Warangal, Hanamkonda',
    description: 'Explore current plumbing service listings in {city}. Review each listing to confirm the provider, work scope, and contact details before requesting a service.',
    includes: 'Plumbing requests may include pipe, tap, drain, or fitting work. The exact work offered depends on each provider listing, so confirm the task and scope with the provider.',
  },
  {
    slug: 'electrician',
    name: 'Electrician',
    category: 'Electrician',
    keywords: 'electrician, electrical service, home electrician, Warangal, Hanamkonda',
    description: 'Explore current electrician service listings in {city}. Review each listing to confirm the provider, work scope, and contact details before requesting a service.',
    includes: 'Electrical requests may involve troubleshooting or fixture work. The exact work offered depends on each provider listing, so confirm the task and scope with the provider.',
  },
  {
    slug: 'home-cleaning',
    name: 'Home Cleaning',
    category: 'House Cleaning',
    keywords: 'home cleaning, house cleaning, cleaning service, Warangal, Hanamkonda',
    description: 'Explore current home cleaning service listings in {city}. Review each listing to confirm the provider, work scope, and contact details before requesting a service.',
    includes: 'Home cleaning requests may cover household rooms and surfaces. The exact tasks depend on each provider listing, so confirm the areas and scope with the provider.',
  },
  {
    slug: 'home-construction',
    name: 'Home Construction',
    category: 'Home Construction',
    keywords: 'home construction, construction service, Warangal, Hanamkonda',
    description: 'Explore current home construction service listings in {city}. Review each listing to confirm the provider, work scope, and contact details before requesting a service.',
    includes: 'Construction requests can vary by project. Review the provider listing and agree on the work scope directly before requesting a service.',
  },
];

export const SERVICE_AREAS = serviceTypes.flatMap((service) =>
  BUSINESS.areaServed.map((city) => {
    const citySlug = city.toLowerCase().replace(/\s+/g, '-');
    const slug = `${service.slug}-${citySlug}`;
    return {
      ...service,
      city,
      slug,
      path: `/local-services/${slug}`,
      title: `${service.name} in ${city} | One Call Service`,
      metaDescription: service.description.replaceAll('{city}', city),
      keywords: service.keywords.replaceAll('Warangal, Hanamkonda', city),
      searchPath: `/services?category=${encodeURIComponent(service.category)}&location=${encodeURIComponent(city)}`,
      serviceSchema: {
        '@context': 'https://schema.org',
        '@type': 'Service',
        name: `${service.name} in ${city}`,
        serviceType: service.name,
        areaServed: { '@type': 'City', name: city },
        provider: { '@id': `${SITE_URL}/#business` },
        url: `${SITE_URL}/local-services/${slug}`,
      },
    };
  })
);

export function getServiceArea(slug) {
  return SERVICE_AREAS.find((area) => area.slug === slug);
}

export const LOCAL_BUSINESS_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  '@id': `${SITE_URL}/#business`,
  name: BUSINESS.name,
  url: `${SITE_URL}/`,
  telephone: BUSINESS.telephone,
  email: BUSINESS.email,
  areaServed: BUSINESS.areaServed.map((name) => ({ '@type': 'City', name })),
};
