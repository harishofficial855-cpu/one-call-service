import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Clock3, MapPin, Search, ShieldCheck,
  Sparkles, Star, Wrench, Zap, Droplets, SprayCan, Scissors,
  Paintbrush, Computer, ChefHat, Shield, Tent, HeartPulse, Home as HomeIcon,
  HeartHandshake, Flower2, HelpCircle, UserCircle,
} from 'lucide-react';
import api from '../services/api';
import ServiceCardMenu from '../components/ServiceCardMenu';
import ProviderContactButtons from '../components/ProviderContactButtons';
import EditServiceModal from '../components/EditServiceModal';
import Toast from '../components/Toast';
import { SERVICE_AREAS } from '../seo/servicePages';
import PromoVideoBanner from '../components/PromoVideoBanner';
import CustomerVideoReviews from '../components/CustomerVideoReviews';
import { API_URL } from '../services/apiConfig';
import { fetchServices } from '../services/serviceApi';
import PublicProviderDirectory from '../components/PublicProviderDirectory';
import { categorySlug, fetchPublishedCategoryPages } from '../services/categoryLandingApi';
import { trackProviderClick } from '../services/tracking';

const absoluteMediaUrl = (url) => !url?.startsWith('/')
  ? url
  : `${API_URL.replace(/\/api\/?$/, '')}${url}`;

const CATEGORY_ICONS = [
  [/haircut/i, Scissors],
  [/plumb/i, Wrench],
  [/electric/i, Zap],
  [/water/i, Droplets],
  [/clean/i, SprayCan],
  [/paint/i, Paintbrush],
  [/construction|build/i, Wrench],
  [/electronic|repair/i, Computer],
  [/chef|food/i, ChefHat],
  [/security/i, Shield],
  [/tent/i, Tent],
  [/nurse|physio/i, HeartPulse],
  [/care/i, HeartHandshake],
  [/yoga|diet/i, Flower2],
];
const LANDING_CATEGORY_ICONS = {
  scissors: Scissors,
  sparkles: Sparkles,
  flower: Flower2,
  health: HeartPulse,
  home: HomeIcon,
  repair: Computer,
};

export function getCategoryIcon(category) {
  return CATEGORY_ICONS.find(([pattern]) => pattern.test(category))?.[1] || HelpCircle;
}

function Hero({ onSearch }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const submitSearch = (event) => {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('search', query.trim());
    onSearch(params.toString());
  };

  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#09264D] via-[#123C78] to-[#2859A8]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full border-[48px] border-white/5" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 right-1/4 h-80 w-80 rounded-full bg-[#FFC928]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute left-[-6rem] top-1/3 h-72 w-72 rounded-full bg-blue-300/10 blur-3xl" />
      <div className="container-custom relative flex min-h-[480px] items-center py-14 sm:min-h-[540px] sm:py-20">
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-blue-100 backdrop-blur">
            <Sparkles className="h-4 w-4 text-[#FFC928]" aria-hidden="true" />
            ONE CALL SERVICE
          </div>
          <h1 className="max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
            Your City, Your Service,
            <span className="block text-[#FFC928]">One Call!</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-blue-50/90 sm:text-lg">
            Find trusted local professionals for your everyday needs.
          </p>
          <form onSubmit={submitSearch} className="mt-8 flex max-w-2xl flex-col gap-2 rounded-2xl bg-white p-2 shadow-2xl shadow-blue-950/30 transition-shadow focus-within:shadow-[#FFC928]/20 sm:flex-row">
            <label className="flex min-w-0 flex-1 items-center gap-3 px-3">
              <Search className="h-5 w-5 shrink-0 text-blue-600" aria-hidden="true" />
              <span className="sr-only">Search services</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="What service do you need?"
                className="min-w-0 flex-1 py-3 text-sm text-[#172033] outline-none placeholder:text-slate-400"
              />
            </label>
            <button type="submit" className="rounded-xl bg-[#123C78] px-6 py-3 font-bold text-white transition hover:bg-[#09264D] focus:outline-none focus:ring-2 focus:ring-[#FFC928] focus:ring-offset-2">
              Explore services
            </button>
          </form>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button
              type="button"
              onClick={() => navigate('/services')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-white/90 transition hover:text-white"
            >
              Browse all available services <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <Link to="/register-provider" className="inline-flex items-center gap-2 text-sm font-semibold text-[#FFC928] transition hover:text-white">
              Register as a service provider <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ServiceCard({ service, onDeleted, onEdit }) {
  const CategoryIcon = getCategoryIcon(service.category || '');
  const image = service.image || '';
  const [imageFailed, setImageFailed] = useState(false);
  const [profileImageFailed, setProfileImageFailed] = useState(false);

  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-950/10">
      <Link to={`/services/${service._id}`} className="relative block h-32 overflow-hidden bg-blue-50 sm:h-48" aria-label={`View ${service.name}`}>
        {image && !imageFailed ? (
          <img src={absoluteMediaUrl(image)} alt={service.name} loading="lazy" onError={() => setImageFailed(true)} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-blue-50 to-sky-100">
            <CategoryIcon className="h-14 w-14 text-blue-600" strokeWidth={1.5} aria-hidden="true" />
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-blue-800 shadow-sm">
          {service.category}
        </span>
        {service.rating > 0 && service.reviewCount > 0 && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1.5 text-xs font-bold text-slate-800">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
            {service.rating.toFixed(1)} <span className="font-medium text-slate-500">({service.reviewCount})</span>
          </span>
        )}
      </Link>
      <div className="p-3 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Link to={`/services/${service._id}`} className="text-sm font-bold text-slate-900 transition hover:text-blue-700 sm:text-lg">
              {service.name}
            </Link>
            {service.providerName && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                {service.profilePhoto && !profileImageFailed
                  ? <img src={service.profilePhoto} alt="" onError={() => setProfileImageFailed(true)} className="h-5 w-5 rounded-full object-cover" />
                  : <UserCircle className="h-4 w-4 text-blue-600" aria-hidden="true" />}
                <span>{service.providerName}</span>
                <BadgeCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
              </p>
            )}
          </div>
          {service.basePrice != null && (() => {
            const sellingPrice = Number(service.basePrice);
            const originalPrice = Number(service.originalPrice);
            const hasDiscount = Number.isFinite(originalPrice) && originalPrice > sellingPrice;
            const discount = hasDiscount ? Math.round((originalPrice - sellingPrice) / originalPrice * 100) : 0;
            return (
              <p className="shrink-0 text-right text-base font-extrabold text-blue-800 sm:text-lg">
                ₹{sellingPrice.toLocaleString('en-IN')}
                {hasDiscount && <span className="ml-1 text-xs font-medium text-slate-400 line-through">₹{originalPrice.toLocaleString('en-IN')}</span>}
                <span className="block text-[10px] font-medium text-slate-400 sm:text-[11px]">{service.priceType === 'Fixed' ? 'fixed price' : service.priceType === 'Inspection' ? 'inspection charge' : 'starting price'}</span>
                {discount > 0 && <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{discount}% off</span>}
              </p>
            );
          })()}
        </div>
        {service.description && <p className="mt-2 line-clamp-2 text-xs leading-5 text-slate-600 sm:mt-3 sm:text-sm sm:leading-6">{service.description}</p>}
        {(service.serviceLocation || service.estimatedTime || service.availableTime) && (
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-500">
            {service.serviceLocation && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 text-blue-600" />{service.serviceLocation}</span>}
            {(service.estimatedTime || service.availableTime) && <span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5 text-blue-600" />{service.estimatedTime || service.availableTime}</span>}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:mt-5 sm:pt-4">
          <Link to={`/services/${service._id}`} className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:text-blue-900 sm:gap-2 sm:text-sm">
            View details <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </Link>
          <Link to="/booking" state={{ serviceId: service._id }} className="rounded-lg bg-blue-700 px-2 py-2 text-[10px] font-bold text-white hover:bg-blue-800 sm:px-3 sm:text-xs">
            Add / Book
          </Link>
          <ServiceCardMenu service={service} onDeleted={onDeleted} onEdit={onEdit} />
        </div>
        <ProviderContactButtons
          phoneNumber={service.phone}
          whatsappNumber={service.phone}
          serviceName={service.name}
          callLabel="Call Now"
          whatsappLabel="WhatsApp"
          size="tiny"
          className="mt-3 grid grid-cols-2 gap-2"
          onCallClick={() => trackProviderClick(service._id, 'call')}
          onWhatsAppClick={() => trackProviderClick(service._id, 'whatsapp')}
        />
      </div>
    </article>
  );
}

export default function Home() {
  const [services, setServices] = useState([]);
  const [serviceImages, setServiceImages] = useState([]);
  const [landingCategories, setLandingCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState('');
  const [editService, setEditService] = useState(null);
  const [toast, setToast] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    fetchServices()
      .then((services) => {
        if (active) setServices(services.filter((service) => !service.createdBy));
      })
      .catch(() => {
        if (active) setLoadError('We could not load services right now. Please try again shortly.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/locations')
      .then(({ data }) => {
        if (active) setLocations(data.locations || []);
      })
      .catch(() => {
        if (active) setLocationsError('We could not load service areas right now. Please try again shortly.');
      })
      .finally(() => {
        if (active) setLocationsLoading(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/media/public/service-image')
      .then(({ data }) => { if (active) setServiceImages(data.media || []); })
      .catch(() => { if (active) setServiceImages([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    fetchPublishedCategoryPages()
      .then((pages) => { if (active) setLandingCategories(pages); })
      .catch(() => { if (active) setLandingCategories([]); });
    return () => { active = false; };
  }, []);

  const categories = useMemo(
    () => {
      const bySlug = new Map();
      const landingByName = new Map(landingCategories.map((category) => [
        categorySlug(category.name),
        category,
      ]));
      for (const service of services) {
        if (service.category) {
          const configured = landingByName.get(categorySlug(service.category));
          const slug = configured?.slug || categorySlug(service.category);
          if (!bySlug.has(slug)) bySlug.set(slug, configured || { name: service.category, slug });
        }
      }
      for (const category of landingCategories) {
        if (category.name && category.slug) bySlug.set(category.slug, category);
      }
      return [...bySlug.values()];
    },
    [services, landingCategories]
  );

  const showToast = useCallback((message, type = 'success') => setToast({ message, type }), []);
  const handleDeleted = useCallback((id, message, type = 'success') => {
    if (id) setServices((current) => current.filter((service) => service._id !== id));
    showToast(message, type);
  }, [showToast]);
  const handleSaved = useCallback((updated) => {
    setServices((current) => current.map((service) => service._id === updated._id ? updated : service));
    setEditService(null);
    showToast('Service updated successfully.');
  }, [showToast]);

  const goToSearch = (search) => navigate(search ? `/services?${search}` : '/services');
  const mensSalonServices = services.filter((service) => {
    const text = `${service.name || ''} ${service.category || ''}`.toLowerCase();
    if (text.includes('shoulder')) return false;
    return /^(haircut|facial|neck massage)/i.test(service.name || '') ||
      /(?:haircut|facial|neck massage)/i.test(`${service.name || ''} ${service.category || ''}`);
  }).filter((service, index, all) => (
    all.findIndex((item) => `${item.name || ''}`.toLowerCase() === `${service.name || ''}`.toLowerCase()) === index
  ));
  const trendingServices = [...services]
    .filter((service) => service.reviewCount > 0)
    .sort((a, b) => (b.reviewCount - a.reviewCount) || (b.rating - a.rating))
    .slice(0, 6);

  return (
    <div className="w-full bg-slate-50">
      <Hero onSearch={goToSearch} />
      <PromoVideoBanner />

      <section className="container-custom py-14 sm:py-20">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Explore</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Service categories</h2>
            <p className="mt-2 text-slate-600">Choose from categories with services currently available.</p>
          </div>
          <Link to="/services" className="hidden items-center gap-2 pb-1 text-sm font-bold text-blue-700 hover:text-blue-900 sm:inline-flex">
            All services <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-2xl bg-slate-200" />)}
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">{loadError}</div>
        ) : categories.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((category) => {
              const CategoryIcon = LANDING_CATEGORY_ICONS[category.icon] || getCategoryIcon(category.name);
              return (
                <Link
                  key={category.slug}
                  to={`/category/${category.slug}`}
                  className="group flex min-h-28 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 transition group-hover:bg-blue-700 group-hover:text-white">
                    <CategoryIcon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold leading-5 text-slate-800">{category.name}</span>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-slate-200 bg-white px-6 py-8 text-center text-slate-600">No services available right now.</p>
        )}
      </section>

      {mensSalonServices.length > 0 && (
        <section className="bg-[#F7F9FC] py-14 sm:py-20">
          <div className="container-custom">
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Men&apos;s salon</p>
            <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">Original salon services</h2>
            <p className="mt-2 text-slate-600">Men&apos;s salon listings currently available on One Call Service.</p>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {mensSalonServices
                .filter((service) => !/shoulder/i.test(service.name || ''))
                .map((service) => {
                  const image = serviceImages.find((item) => String(item.serviceId) === String(service._id));
                  return (
                    <Link key={service._id} to={`/services/${service._id}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
                      {image?.url ? (
                        <img src={absoluteMediaUrl(image.url)} alt={service.name} loading="lazy" className="h-52 w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                      ) : (
                        <div className="flex h-52 items-center justify-center bg-gradient-to-br from-slate-100 to-blue-50">
                          <Scissors className="h-12 w-12 text-blue-700" />
                        </div>
                      )}
                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-lg font-bold text-slate-900">{service.name}</h3>
                          <p className="shrink-0 font-extrabold text-blue-800">₹{service.basePrice}</p>
                        </div>
                        {service.description && <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{service.description}</p>}
                        {service.reviewCount > 0 ? (
                          <p className="mt-4 flex items-center gap-1 text-sm font-bold text-slate-700">
                            <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> {service.rating.toFixed(1)} ({service.reviewCount})
                          </p>
                        ) : (
                          <p className="mt-4 text-sm text-slate-500">No approved reviews yet</p>
                        )}
                      </div>
                    </Link>
                  );
                })}
            </div>
          </div>
        </section>
      )}

      <PublicProviderDirectory />

      <section className="bg-white py-14 sm:py-20">
        <div className="container-custom">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Featured services</p>
              <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Services near you</h2>
            </div>
            <Link to="/services" className="hidden items-center gap-2 pb-1 text-sm font-bold text-blue-700 hover:text-blue-900 sm:inline-flex">
              Browse services <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-80 animate-pulse rounded-2xl bg-slate-100" />)}
            </div>
          ) : loadError ? (
            <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">{loadError}</div>
          ) : services.length ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {services.slice(0, 6).map((service) => (
                <ServiceCard key={service._id} service={service} onDeleted={handleDeleted} onEdit={setEditService} />
              ))}
            </div>
          ) : (
            <div className="rounded-3xl border border-dashed border-blue-200 bg-blue-50/60 px-6 py-14 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-blue-700 shadow-sm">
                <Wrench className="h-7 w-7" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-xl font-bold text-slate-900">No services available right now.</h3>
              <p className="mt-2 text-sm text-slate-600">Please check back later or browse all service listings.</p>
              <Link to="/services" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800">
                Browse services <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
          <Link to="/services" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-5 py-3 text-sm font-bold text-blue-700 hover:bg-blue-50 sm:hidden">
            View all services <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {trendingServices.length > 0 && (
        <section className="bg-slate-50 py-14 sm:py-20">
          <div className="container-custom">
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Most reviewed</p>
            <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">Trending services</h2>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
              {trendingServices.map((service) => (
                <ServiceCard key={service._id} service={service} onDeleted={handleDeleted} onEdit={setEditService} />
              ))}
            </div>
          </div>
        </section>
      )}

      <CustomerVideoReviews />

      <section className="bg-white py-12 sm:py-16">
        <div className="container-custom">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Browse by location</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">Local service pages</h2>
          <p className="mt-2 max-w-2xl text-slate-600">Explore current listings for these service categories in Warangal and Hanamkonda.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SERVICE_AREAS.map((area) => (
              <Link
                key={area.slug}
                to={area.path}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-bold text-slate-800 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                {area.name} in {area.city}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#F2F7FF] py-12 sm:py-16">
        <div className="container-custom">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#123C78]">Where we serve</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#172033]">Our service areas</h2>
          <p className="mt-2 max-w-2xl text-slate-600">Explore the locations currently available in the One Call Service directory.</p>
          {locationsError ? (
            <p role="alert" className="mt-6 rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-800">{locationsError}</p>
          ) : locationsLoading ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-2xl bg-white" />)}
            </div>
          ) : locations.length ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {locations.map((location) => {
                const area = location.area || location.locality || location.name;
                return (
                  <Link
                    key={location.id || location._id}
                    to={`/services?location=${encodeURIComponent(area || location.city || '')}`}
                    className="group rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#123C78]/40 hover:shadow-lg"
                  >
                    <span className="flex items-center gap-2 text-sm font-bold text-[#123C78]">
                      <MapPin className="h-4 w-4 text-[#FFC928]" aria-hidden="true" />
                      {area}
                    </span>
                    <span className="mt-2 block text-sm text-slate-500">{[location.city, location.state].filter(Boolean).join(', ')}</span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 text-sm text-slate-600">No service areas are currently listed.</p>
          )}
        </div>
      </section>

      <section className="container-custom py-14 sm:py-20">
        <div className="rounded-3xl bg-gradient-to-br from-blue-950 via-blue-800 to-blue-700 px-6 py-10 text-white sm:px-10 sm:py-12">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-200">One Call. Every Service.</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">A simpler way to find the help you need.</h2>
            <p className="mt-4 max-w-2xl leading-7 text-blue-100">Explore current listings, review the service details, and book directly through One Call Service.</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Link to="/services" className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-blue-800 transition hover:bg-blue-50">
                Find a service <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/register-provider" className="inline-flex items-center justify-center rounded-xl border border-white/40 px-5 py-3 font-bold text-white transition hover:bg-white/10">
                Register as a provider
              </Link>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap gap-4 border-t border-white/15 pt-6 text-sm text-blue-100">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Real service listings</span>
            <span className="inline-flex items-center gap-2"><Search className="h-4 w-4" /> Search by service or location</span>
          </div>
        </div>
      </section>

      {editService && <EditServiceModal service={editService} onClose={() => setEditService(null)} onSaved={handleSaved} />}
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
    </div>
  );
}
