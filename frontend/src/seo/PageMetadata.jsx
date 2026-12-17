import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getServiceArea, LOCAL_BUSINESS_SCHEMA, SITE_URL } from './servicePages';

const PAGE_METADATA = {
  '/': {
    title: 'One Call Service | Home Services in Warangal & Hanamkonda',
    description: 'Find home service listings in Warangal and Hanamkonda, Telangana. Explore service details and request a service through One Call Service.',
    keywords: 'home services Warangal, home services Hanamkonda, One Call Service',
  },
  '/services': {
    title: 'Browse Home Services in Warangal & Hanamkonda | One Call Service',
    description: 'Browse current service listings, search by category or location, review provider details, and request a service through One Call Service.',
    keywords: 'browse services, home services, Warangal, Hanamkonda',
  },
  '/offers': {
    title: 'Current Offers | One Call Service',
    description: 'View current offers published on One Call Service. Offers may change; check the listing for current details.',
    keywords: 'service offers, One Call Service',
  },
  '/about': {
    title: 'About One Call Service | Local Service Listings',
    description: 'Learn how One Call Service helps customers explore service listings and connect with providers in Warangal and Hanamkonda.',
    keywords: 'about One Call Service, local service listings, Warangal, Hanamkonda',
  },
  '/contact': {
    title: 'Contact One Call Service',
    description: 'Contact One Call Service by phone or email for questions about the service platform and its listings.',
    keywords: 'contact One Call Service, Warangal',
  },
  '/register-provider': {
    title: 'Register a Service | One Call Service',
    description: 'Create a provider account and submit a service listing for customers to discover on One Call Service.',
    keywords: 'register service provider, list a service, One Call Service',
  },
  '/hospital': {
    title: 'Hospital Services | One Call Service',
    description: 'Find approved hospital service providers in your area and contact them directly by phone or WhatsApp.',
    keywords: 'hospital services, patient care, hospital maintenance, One Call Service',
  },
  '/hospital/login': { title: 'Hospital Sign In | One Call Service', description: 'Sign in to your One Call Service hospital account.', noindex: true },
  '/hospital/register': { title: 'Hospital Account Registration | One Call Service', description: 'Create a hospital account to manage your hospital profile.', noindex: true },
  '/hospital/provider-register': { title: 'Hospital Service Provider Registration | One Call Service', description: 'Submit a hospital service provider application for One Call Service review.', noindex: true },
  '/hospital/profile': { title: 'Hospital Profile | One Call Service', description: 'Manage your hospital account profile.', noindex: true },
  '/login': { title: 'Sign In | One Call Service', description: 'Sign in to your One Call Service account.', noindex: true },
  '/register': { title: 'Create an Account | One Call Service', description: 'Create a One Call Service customer account.', noindex: true },
  '/booking': { title: 'Request a Service | One Call Service', description: 'Request a service through your One Call Service account.', noindex: true },
  '/notifications': { title: 'Notifications | One Call Service', description: 'View your One Call Service notifications.', noindex: true },
  '/dashboard': { title: 'Customer Dashboard | One Call Service', description: 'Manage your One Call Service account.', noindex: true },
  '/my-bookings': { title: 'My Bookings | One Call Service', description: 'View your One Call Service bookings.', noindex: true },
  '/provider/dashboard': { title: 'Provider Dashboard | One Call Service', description: 'Manage your provider account and listings.', noindex: true },
  '/admin': { title: 'Admin Sign In | One Call Service', description: 'One Call Service administration.', noindex: true },
  '/admin/forgot-password': { title: 'Reset Admin Password | One Call Service', description: 'Reset access to One Call Service administration.', noindex: true },
  '/admin/dashboard': { title: 'Admin Dashboard | One Call Service', description: 'One Call Service administration dashboard.', noindex: true },
};

function setMeta(attribute, key, content) {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

function setCanonical(url) {
  let element = document.head.querySelector('link[rel="canonical"]');
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', 'canonical');
    document.head.appendChild(element);
  }
  element.setAttribute('href', url);
}

export function updatePageMetadata({ title, description, keywords, path, noindex = false }) {
  const normalizedPath = path.replace(/\/+$/, '') || '/';
  const canonical = `${SITE_URL}${normalizedPath}`;
  document.title = title;
  setMeta('name', 'description', description);
  setMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');
  if (keywords) setMeta('name', 'keywords', keywords);
  setCanonical(canonical);
  setMeta('property', 'og:type', 'website');
  setMeta('property', 'og:url', canonical);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:site_name', 'One Call Service');
  setMeta('name', 'twitter:card', 'summary');
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
}

function setJsonLd(id, schema) {
  let element = document.getElementById(id);
  if (!schema) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement('script');
    element.id = id;
    element.type = 'application/ld+json';
    document.head.appendChild(element);
  }
  element.textContent = JSON.stringify(schema);
}

export default function PageMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const normalizedPath = pathname.replace(/\/+$/, '') || '/';
    const area = getServiceArea(normalizedPath.split('/').pop());
    const isServiceListing = normalizedPath.startsWith('/services/');
    const isBookingConfirmation = normalizedPath.startsWith('/booking/confirmation/');
    const page = area || PAGE_METADATA[normalizedPath] || (isBookingConfirmation
      ? { title: 'Booking Confirmation | One Call Service', description: 'View your One Call Service booking confirmation.', noindex: true }
      : {
        title: isServiceListing
          ? `Service listing ${normalizedPath.split('/').pop()} | One Call Service`
          : 'Page Not Found | One Call Service',
        description: 'Explore One Call Service listings and information.',
        noindex: !isServiceListing,
      });

    updatePageMetadata({
      title: page.title,
      description: page.metaDescription || page.description,
      keywords: page.keywords,
      path: normalizedPath,
      noindex: page.noindex,
    });

    const verification = import.meta.env.VITE_GOOGLE_SITE_VERIFICATION;
    if (verification) setMeta('name', 'google-site-verification', verification);
    setJsonLd('local-business-schema', LOCAL_BUSINESS_SCHEMA);
    setJsonLd('service-schema', area?.serviceSchema);
  }, [pathname]);

  return null;
}
