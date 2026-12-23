import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowRight, Briefcase, CheckCircle2, ChevronRight, HelpCircle,
  Flower2, HeartPulse, Home, Scissors, Sparkles, Wrench,
} from 'lucide-react';
import {
  categoryImageUrl, fetchCategoryLanding,
} from '../services/categoryLandingApi';
import { filterShowcaseServices } from '../services/categoryLandingData';

const categoryIcons = { scissors: Scissors, sparkles: Sparkles, flower: Flower2, health: HeartPulse, home: Home, repair: Wrench };

function CategoryMark({ icon, className = 'h-5 w-5' }) {
  const Icon = categoryIcons[icon] || Sparkles;
  return <Icon className={className} aria-hidden="true" />;
}
function ServiceCard({ service, slug }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl">
      <Link to={`/category/${slug}/service/${service._id}`} className="relative block h-48 overflow-hidden bg-gradient-to-br from-blue-50 to-indigo-100">
        {service.image ? (
          <img src={categoryImageUrl(service.image)} alt={service.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full items-center justify-center text-blue-700"><Scissors className="h-12 w-12" strokeWidth={1.3} aria-hidden="true" /></div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-bold capitalize text-blue-900 shadow-sm">
          {service.gender === 'all' ? 'All services' : `${service.gender} services`}
        </span>
      </Link>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-700">{service.serviceCategory || 'Service'}</p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">{service.name}</h3>
          </div>
          <p className="shrink-0 text-lg font-extrabold text-blue-800">₹{Number(service.price).toLocaleString('en-IN')}</p>
        </div>
        {service.description && <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-600">{service.description}</p>}
        <Link to={`/category/${slug}/service/${service._id}`} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-800">
          View details <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

export default function CategoryLandingPage() {
  const { slug = '', gender: routeGender } = useParams();
  const [category, setCategory] = useState(null);
  const [services, setServices] = useState([]);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const selectedGender = ['boys', 'girls'].includes(routeGender) ? routeGender : '';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchCategoryLanding(slug, selectedGender)
      .then((result) => {
        if (!active) return;
        setCategory(result.category);
        setServices(result.services || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.status === 404
          ? 'This category page has not been published yet.'
          : requestError.response?.data?.message || 'We could not load this category right now.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug, selectedGender]);

  const visibleServices = useMemo(
    () => filterShowcaseServices(services, selectedGender, filter),
    [services, selectedGender, filter]
  );
  const serviceFilters = useMemo(() => [
    'All',
    ...new Set(services
      .filter((service) => !selectedGender || service.gender === 'all' || service.gender === selectedGender)
      .map((service) => service.serviceCategory || 'Other')),
  ], [services, selectedGender]);
  const title = category?.name || slug.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');

  useEffect(() => { setFilter('All'); }, [selectedGender]);

  if (loading) {
    return <div role="status" className="container-custom min-h-[50vh] py-16 text-center text-slate-600">Loading category services…</div>;
  }
  if (error || !category) {
    return (
      <section className="container-custom min-h-[55vh] py-16">
        <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-12">
          <HelpCircle className="mx-auto h-12 w-12 text-blue-700" aria-hidden="true" />
          <h1 className="mt-4 text-3xl font-extrabold text-slate-900">{title}</h1>
          <p role="status" className="mt-3 text-slate-600">{error || 'This category is not available yet.'}</p>
          <Link to={`/services?category=${encodeURIComponent(title)}`} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 font-bold text-white hover:bg-blue-800">
            Browse current listings <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    );
  }

  const heroImage = categoryImageUrl(category.bannerImage);
  const serviceCountText = visibleServices.length === 1 ? '1 service' : `${visibleServices.length} services`;

  return (
    <div id="top" className="bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="container-custom flex min-h-16 items-center justify-between gap-4 py-2">
          <Link to="/" className="flex min-w-0 items-center gap-3" aria-label="One Call Service home">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-900 text-amber-300"><Briefcase className="h-5 w-5" /></span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-black leading-5 text-blue-950">ONE CALL SERVICE</span>
              <span className="block truncate text-xs font-semibold text-slate-500">{category.name}</span>
            </span>
          </Link>
          <nav aria-label="Category navigation" className="hidden items-center gap-5 text-sm font-semibold text-slate-600 lg:flex">
            <a href="#top" className="hover:text-blue-800">Home</a>
            <Link to={`/category/${slug}/boys`} className="hover:text-blue-800">Men Services</Link>
            <Link to={`/category/${slug}/girls`} className="hover:text-blue-800">Girls Services</Link>
            <a href="#about" className="hover:text-blue-800">About</a>
            <a href="#contact" className="hover:text-blue-800">Contact</a>
          </nav>
          <Link to="/login" className="shrink-0 rounded-xl bg-blue-800 px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-950 sm:px-4 sm:text-sm">Login / Sign Up</Link>
        </div>
      </header>

      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#0B2C5D] via-[#17458B] to-[#3673C8]">
        {heroImage && <img src={heroImage} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35 mix-blend-screen" />}
        <div aria-hidden="true" className="absolute -right-20 -top-32 -z-10 h-96 w-96 rounded-full border-[48px] border-white/10" />
        <div className="container-custom grid min-h-[300px] items-center gap-8 py-12 sm:min-h-[360px] sm:grid-cols-[1.1fr_0.9fr] sm:py-16">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-amber-200">
              <CategoryMark icon={category.icon} className="h-4 w-4" /> {selectedGender ? `${selectedGender} services` : 'Local professionals'}
            </p>
            <h1 className="mt-5 text-4xl font-black leading-tight tracking-tight text-white sm:text-5xl">{category.heroTitle || `${category.name} Services`}</h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-blue-50 sm:text-lg">{category.heroDescription || category.description}</p>
            <a href="#services" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-amber-300 px-5 py-3 font-extrabold text-blue-950 shadow-lg transition hover:bg-amber-200">
              Explore services <ArrowRight className="h-4 w-4" />
            </a>
          </div>
          <div className="hidden items-center justify-center sm:flex">
            <div className="rounded-full border border-white/30 bg-white/10 p-8 text-amber-200 shadow-2xl backdrop-blur">
              <CategoryMark icon={category.icon} className="h-24 w-24" />
            </div>
          </div>
        </div>
      </section>

      <section id="services" className="container-custom scroll-mt-24 py-10 sm:py-14">
        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-extrabold uppercase tracking-[0.15em] text-blue-700">One Call Service · {category.name}</p>
            <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">{selectedGender ? `${selectedGender === 'boys' ? 'Men' : 'Girls'} Services` : 'Find the right service'}</h2>
            <p className="mt-2 max-w-2xl text-slate-600">{category.description || `Explore services and current prices for ${category.name.toLowerCase()}.`}</p>
          </div>
          <p className="text-sm font-semibold text-slate-500">{serviceCountText}</p>
        </div>

        <div className="mt-7 flex flex-wrap gap-2" aria-label="Service sections">
          {[
            { label: 'All Services', to: `/category/${slug}`, active: !selectedGender },
            { label: 'Boys Services', to: `/category/${slug}/boys`, active: selectedGender === 'boys' },
            { label: 'Girls Services', to: `/category/${slug}/girls`, active: selectedGender === 'girls' },
          ].map((tab) => (
            <Link key={tab.label} to={tab.to} aria-current={tab.active ? 'page' : undefined} className={`rounded-full px-5 py-2.5 text-sm font-bold transition ${tab.active ? 'bg-blue-800 text-white shadow-md' : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-800'}`}>
              {tab.label}
            </Link>
          ))}
        </div>

        {serviceFilters.length > 1 && (
          <div className="mt-5 flex gap-2 overflow-x-auto pb-2" aria-label="Filter by service type">
            {serviceFilters.map((item) => (
              <button key={item} type="button" onClick={() => setFilter(item)} aria-pressed={filter === item} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition ${filter === item ? 'border-blue-800 bg-blue-800 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}>
                {item}
              </button>
            ))}
          </div>
        )}

        {visibleServices.length ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {visibleServices.map((service) => <ServiceCard key={service._id} service={service} slug={slug} />)}
          </div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-blue-700" />
            <h3 className="mt-3 text-lg font-bold text-slate-900">Services coming soon</h3>
            <p className="mt-2 text-sm text-slate-600">There are no published services in this section yet. Please check back soon.</p>
          </div>
        )}
      </section>

      <section id="about" className="scroll-mt-24 border-y border-slate-200 bg-white py-10">
        <div className="container-custom grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-800"><Sparkles className="h-6 w-6" /></span>
          <div><h2 className="text-xl font-extrabold">About {category.name}</h2><p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">{category.description || `Discover ${category.name.toLowerCase()} options with One Call Service.`}</p></div>
        </div>
      </section>
      <footer id="contact" className="scroll-mt-24 bg-blue-950 py-8 text-white">
        <div className="container-custom flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div><p className="font-extrabold">ONE CALL SERVICE</p><p className="mt-1 text-sm text-blue-100">Local services, one call away.</p></div>
          <div className="flex flex-wrap gap-4 text-sm font-semibold"><Link to="/contact" className="hover:text-amber-300">Contact us</Link><Link to="/login" className="hover:text-amber-300">Login / Sign Up</Link><Link to="/" className="inline-flex items-center gap-1 hover:text-amber-300">Home <ChevronRight className="h-4 w-4" /></Link></div>
        </div>
      </footer>
    </div>
  );
}
