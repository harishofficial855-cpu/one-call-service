import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, ChevronRight, MapPin, Menu, Phone, Search, X,
} from 'lucide-react';
import hospitalApi from '../services/hospitalApi';
import { clearHospitalSession, getHospitalToken, getHospitalUser, saveHospitalSession } from '../services/hospitalSession';
import ProviderContactButtons from '../components/ProviderContactButtons';
import { HOSPITAL_SERVICE_CATEGORIES } from '../data/hospitalServiceCategories';
import HospitalRequirementsPanel from '../components/HospitalRequirementsPanel';

const SERVICE_LOCATIONS = ['Warangal', 'Hanamkonda'];
const SUPPORT_PHONE = '+919989730775';

function HospitalHeader({ hospital, search, setSearch, onSearch, onSignOut }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const signOut = () => {
    clearHospitalSession();
    onSignOut();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm shadow-slate-900/[0.03] backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[76px] items-center justify-between gap-3">
          <Link to="/hospital" className="flex shrink-0 items-center gap-3" aria-label="One Call Service Hospital Services">
            <img src="/logo.png" alt="" className="h-11 w-11 rounded-xl border border-slate-200 object-contain p-0.5" />
            <span className="leading-tight">
              <span className="block text-base font-black tracking-tight text-blue-950">One Call Service</span>
              <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-amber-600">One Call. Every Service.</span>
            </span>
          </Link>

          <Link to="/hospital" className="hidden text-center md:block">
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Direct provider directory</span>
            <span className="text-sm font-extrabold text-blue-950">Hospital Services</span>
          </Link>

          {setSearch && (
            <form onSubmit={onSearch} className="hidden max-w-sm flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-blue-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100 lg:flex">
              <Search className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <label className="sr-only" htmlFor="hospital-service-search">Search hospital services</label>
              <input id="hospital-service-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hospital services" className="min-w-0 flex-1 bg-transparent px-2.5 py-2.5 text-sm outline-none placeholder:text-slate-400" />
              <button type="submit" className="text-xs font-bold text-blue-800">Search</button>
            </form>
          )}

          <nav aria-label="Hospital navigation" className={`${menuOpen ? 'absolute inset-x-0 top-full grid border-t border-slate-100 bg-white p-3 shadow-lg' : 'hidden'} md:static md:flex md:items-center md:gap-1 md:border-0 md:bg-transparent md:p-0 md:shadow-none`}>
            <Link to="/" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900">Home</Link>
            {hospital ? (
              <>
                <Link to="/hospital/profile" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900">My Profile</Link>
                <button type="button" onClick={signOut} className="mt-1 rounded-xl border border-slate-200 px-3 py-2 text-left text-sm font-bold text-slate-700 hover:border-red-200 hover:text-red-700 md:ml-2 md:mt-0">Sign out</button>
              </>
            ) : (
              <>
                <Link to="/hospital/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900">Hospital Sign In</Link>
                <Link to="/hospital/provider-register" onClick={() => setMenuOpen(false)} className="rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800">Provider Registration</Link>
              </>
            )}
          </nav>
          <button type="button" onClick={() => setMenuOpen((open) => !open)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" aria-label={menuOpen ? 'Close hospital navigation' : 'Open hospital navigation'}>
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {setSearch && (
          <form onSubmit={onSearch} className="flex items-center gap-2 pb-3 lg:hidden">
            <label className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3">
              <Search className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span className="sr-only">Search hospital services</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hospital services" className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-slate-400" />
            </label>
            <button type="submit" aria-label="Search services" className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-900 text-white"><Search className="h-4 w-4" /></button>
          </form>
        )}
      </div>
    </header>
  );
}

function CategorySection({ category, onOpenService }) {
  const CategoryIcon = category.icon;
  const headingId = `category-${category.name.replace(/\W+/g, '-').toLowerCase()}`;

  return (
    <section className="scroll-mt-32" aria-labelledby={headingId}>
      <div className="mb-5 flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-white text-emerald-800 shadow-sm">
          <CategoryIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id={headingId} className="text-xl font-black tracking-tight text-blue-950 sm:text-2xl">{category.name}</h2>
            <span className="text-xs font-bold text-slate-400">{category.services.length} services</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">{category.description}</p>
          <div className="mt-3 h-px w-full bg-slate-200"><div className="h-px w-1/3 bg-gradient-to-r from-emerald-700 to-amber-400" /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {category.services.map((service) => {
          const Icon = service.icon;
          return (
            <button key={service.name} type="button" onClick={() => onOpenService(service)} className="group flex min-h-[112px] items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_12px_30px_rgba(15,23,42,0.09)]">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 transition group-hover:bg-emerald-100"><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold leading-5 text-slate-800">{service.name}</span>
                <span className="mt-1 block text-xs font-semibold text-slate-500">View registered providers</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ProviderCard({ provider }) {
  const availability = typeof provider.serviceAvailability === 'string'
    ? provider.serviceAvailability.trim()
    : '';
  const location = [provider.businessAddress, provider.city].filter(Boolean).join(', ');

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-extrabold text-blue-950">{provider.hospitalName}</h3>
          <p className="mt-1 text-sm font-semibold text-emerald-800">{provider.serviceCategory}</p>
        </div>
        {availability && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">Availability: {availability}</span>}
      </div>
      {location && <p className="mt-3 flex items-start gap-2 text-sm text-slate-600"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />{location}</p>}
      {provider.serviceCoverageArea && <p className="mt-1 text-xs text-slate-500">Coverage: {provider.serviceCoverageArea}</p>}
      {provider.serviceDescription && <p className="mt-3 text-sm leading-6 text-slate-600">{provider.serviceDescription}</p>}
      <p className="mt-3 text-sm text-slate-700">
        <span className="font-bold">Registered phone:</span>{' '}
        <span className="break-all">{provider.mobileNumber}</span>
      </p>
      <div className="mt-4">
        <ProviderContactButtons
          phoneNumber={provider.mobileNumber}
          whatsappNumber={provider.whatsappNumber}
          serviceName={provider.serviceCategory}
          callLabel="Call Now"
          whatsappLabel="WhatsApp"
          size="compact"
        />
      </div>
    </article>
  );
}

export default function HospitalPortal() {
  const location = useLocation();
  const routeView = location.pathname.endsWith('/profile') ? 'profile' : 'home';
  const [hospital, setHospital] = useState(() => getHospitalUser());
  const [search, setSearch] = useState('');
  const [serviceLocation, setServiceLocation] = useState('');
  const [activeService, setActiveService] = useState(null);
  const [providers, setProviders] = useState([]);
  const [providersLoading, setProvidersLoading] = useState(false);
  const [providersError, setProvidersError] = useState('');
  const [profileForm, setProfileForm] = useState({ hospitalName: '', phone: '', address: '', contactPerson: '' });
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    if (!getHospitalToken()) return undefined;
    let active = true;
    hospitalApi.get('/me').then(({ data }) => {
      if (!active) return;
      setHospital(data.hospital);
      saveHospitalSession(data.hospital, getHospitalToken());
    }).catch((error) => {
      if (active) console.error('Could not load hospital profile.', error);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (hospital) {
      setProfileForm({
        hospitalName: hospital.hospitalName,
        phone: hospital.phone,
        address: hospital.address,
        contactPerson: hospital.contactPerson,
      });
    }
  }, [hospital]);

  useEffect(() => {
    if (!activeService || !serviceLocation) {
      setProviders([]);
      setProvidersError('');
      setProvidersLoading(false);
      return undefined;
    }

    let active = true;
    setProviders([]);
    setProvidersError('');
    setProvidersLoading(true);
    hospitalApi.get('/providers', {
      params: { serviceCategory: activeService.name, city: serviceLocation },
    }).then(({ data }) => {
      if (active) setProviders(data.providers);
    }).catch((error) => {
      if (active) setProvidersError(error.response?.data?.message || 'Unable to load registered providers. Please try again.');
    }).finally(() => {
      if (active) setProvidersLoading(false);
    });
    return () => { active = false; };
  }, [activeService, serviceLocation]);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return HOSPITAL_SERVICE_CATEGORIES;
    return HOSPITAL_SERVICE_CATEGORIES.map((category) => ({
      ...category,
      services: category.services.filter((service) =>
        `${service.name} ${service.description} ${category.name}`.toLowerCase().includes(query)
      ),
    })).filter((category) => category.services.length);
  }, [search]);

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileSaving(true);
    setProfileError('');
    setProfileMessage('');
    try {
      const { data } = await hospitalApi.put('/profile', profileForm);
      setHospital(data.hospital);
      saveHospitalSession(data.hospital, getHospitalToken());
      setProfileMessage('Hospital profile updated successfully.');
    } catch (error) {
      setProfileError(error.response?.data?.message || 'Could not save your profile.');
    } finally {
      setProfileSaving(false);
    }
  };

  const updateProfile = (event) => setProfileForm((form) => ({ ...form, [event.target.name]: event.target.value }));
  const submitSearch = (event) => {
    event.preventDefault();
    document.getElementById('services')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#f7f8f6] text-slate-800">
      <HospitalHeader
        hospital={hospital}
        search={routeView === 'home' ? search : null}
        setSearch={routeView === 'home' ? setSearch : null}
        onSearch={submitSearch}
        onSignOut={() => setHospital(null)}
      />
      {routeView === 'home' ? (
        <>
          <main>
            <section className="relative isolate overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-[#123b49] text-white">
              <div className="absolute -right-24 -top-32 h-96 w-96 rounded-full border border-amber-300/15" />
              <div className="absolute -right-8 -top-16 h-64 w-64 rounded-full border border-amber-300/15" />
              <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:px-8 lg:py-24">
                <div>
                  <p className="inline-flex items-center gap-2 rounded-full border border-amber-200/30 bg-white/5 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.15em] text-amber-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> Direct Hospital Provider Directory
                  </p>
                  <h1 className="mt-6 max-w-3xl text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                    Hospital services, <span className="text-amber-300">one call away.</span>
                  </h1>
                  <p className="mt-5 max-w-2xl text-base leading-7 text-blue-100 sm:text-lg">
                    Find approved providers in your area and contact them directly by phone or WhatsApp. No request form or sign-in required.
                  </p>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <a href="#services" className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-extrabold text-blue-950 shadow-lg shadow-amber-900/20 transition hover:bg-amber-300">
                      Explore services <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <Link to="/hospital/provider-register" className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">
                      Provider Registration <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                  <p className="mt-5 text-xs font-semibold tracking-wide text-blue-200">One Call. Every Service.</p>
                </div>
                <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-5 shadow-2xl shadow-slate-950/20 backdrop-blur sm:p-7">
                  <div className="flex items-center gap-3 border-b border-white/10 pb-5">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-200"><Building2 className="h-6 w-6" aria-hidden="true" /></span>
                    <div><p className="font-extrabold">Hospital Service Directory</p><p className="mt-0.5 text-xs text-blue-200">Contact registered providers directly</p></div>
                    <span className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-amber-300/15 text-amber-200"><BadgeCheck className="h-4 w-4" aria-hidden="true" /></span>
                  </div>
                  <div className="space-y-3 py-5">
                    {[
                      ['01', 'Choose your hospital location'],
                      ['02', 'Select a service to find providers'],
                      ['03', 'Call or WhatsApp directly'],
                    ].map(([number, text]) => (
                      <div key={number} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                        <span className="text-xs font-black text-amber-300">{number}</span>
                        <span className="text-sm font-semibold text-blue-50">{text}</span>
                      </div>
                    ))}
                  </div>
                  <p className="border-t border-white/10 pt-4 text-xs leading-5 text-blue-200">Provider listings show actual contact details supplied during registration.</p>
                </div>
              </div>
            </section>

            <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              {hospital && (
                <div className={`mb-6 flex items-center gap-3 rounded-2xl border px-4 py-3 text-sm ${hospital.approvalStatus === 'Approved' ? 'border-emerald-100 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
                  <BadgeCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    Signed in as <strong>{hospital.hospitalName}</strong> · {hospital.approvalStatus || 'Approved'}
                    {hospital.approvalStatus === 'Pending' && ' — waiting for admin review'}
                  </span>
                  <Link to="/hospital/profile" className="ml-auto font-bold underline underline-offset-2">My Profile</Link>
                </div>
              )}

              <section className="mb-10 flex flex-col gap-4 rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7" aria-labelledby="hospital-location-title">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-amber-700">Provider search area</p>
                  <h2 id="hospital-location-title" className="mt-1 text-xl font-black text-blue-950">Choose your hospital location</h2>
                  <p className="mt-1 text-sm text-slate-500">We’ll show approved providers whose registered coverage includes this area.</p>
                </div>
                <label className="w-full sm:max-w-xs">
                  <span className="sr-only">Hospital location</span>
                  <select value={serviceLocation} onChange={(event) => setServiceLocation(event.target.value)} className="input-field">
                    <option value="">Select a location</option>
                    {SERVICE_LOCATIONS.map((city) => <option key={city} value={city}>{city}</option>)}
                  </select>
                </label>
              </section>

              <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-800">Choose a service to connect</p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight text-blue-950">Registered hospital service providers</h2>
                </div>
                <p className="max-w-md text-sm leading-6 text-slate-500">Select any service to see providers matching your chosen location. Contact them directly without submitting a request.</p>
              </div>

              <div id="services" className="mt-9 space-y-12 scroll-mt-32">
                {filteredCategories.length ? filteredCategories.map((category) => (
                  <CategorySection key={category.name} category={category} onOpenService={setActiveService} />
                )) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                    <Search className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                    <p className="mt-3 font-bold text-slate-700">No matching hospital services</p>
                    <p className="mt-1 text-sm text-slate-500">Try another search term.</p>
                  </div>
                )}
              </div>

              <section className="mt-12 rounded-3xl bg-blue-950 px-6 py-8 text-white sm:flex sm:items-center sm:justify-between sm:px-9">
                <div><p className="text-sm font-bold text-amber-300">One Call Service Support</p><h2 className="mt-1 text-2xl font-black">Need help finding a provider?</h2><p className="mt-2 text-sm text-blue-200">Call our support team for assistance.</p></div>
                <a href={`tel:${SUPPORT_PHONE}`} className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-bold text-white hover:bg-white/10 sm:mt-0"><Phone className="h-4 w-4" /> +91 9989730775</a>
              </section>
            </section>
          </main>
          <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">© {new Date().getFullYear()} One Call Service · One Call. Every Service.</footer>
        </>
      ) : (
        <main className="mx-auto min-h-[75vh] max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <Link to="/hospital" className="text-sm font-bold text-blue-800 hover:text-blue-950">← Hospital Services</Link>
          <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
            <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><Building2 className="h-6 w-6" /></span><div><h1 className="text-2xl font-black text-blue-950">My Profile</h1><p className="text-sm text-slate-500">Manage your hospital contact details.</p></div></div>
            {profileMessage && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{profileMessage}</p>}
            {profileError && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{profileError}</p>}
            <form onSubmit={saveProfile} className="mt-7 grid gap-5 sm:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">Hospital Name<input name="hospitalName" value={profileForm.hospitalName} onChange={updateProfile} required maxLength={160} className="input-field mt-1.5" /></label>
              <label className="text-sm font-semibold text-slate-700">Hospital Email<input value={hospital?.email || ''} disabled className="input-field mt-1.5 bg-slate-50 text-slate-500" /></label>
              <label className="text-sm font-semibold text-slate-700">Phone Number<input name="phone" type="tel" value={profileForm.phone} onChange={updateProfile} required maxLength={30} className="input-field mt-1.5" /></label>
              <label className="text-sm font-semibold text-slate-700">Contact Person<input name="contactPerson" value={profileForm.contactPerson} onChange={updateProfile} required maxLength={120} className="input-field mt-1.5" /></label>
              <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Hospital Address<textarea name="address" value={profileForm.address} onChange={updateProfile} required maxLength={500} rows={3} className="input-field mt-1.5" /></label>
              <button type="submit" disabled={profileSaving} className="btn-primary sm:col-span-2">{profileSaving ? 'Saving profile...' : 'Save Profile'}</button>
            </form>
          </div>
          {hospital && <HospitalRequirementsPanel hospital={hospital} />}
        </main>
      )}

      {activeService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveService(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="hospital-service-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-800">Direct provider contact</p>
                <h2 id="hospital-service-title" className="mt-1 text-2xl font-black text-blue-950">{activeService.name}</h2>
                <p className="mt-2 leading-6 text-slate-600">{activeService.description}</p>
              </div>
              <button type="button" onClick={() => setActiveService(null)} className="shrink-0 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close provider list"><X className="h-5 w-5" /></button>
            </div>

            {!serviceLocation ? (
              <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <label htmlFor="modal-hospital-location" className="block text-sm font-bold text-slate-800">Select your hospital location to find matching providers</label>
                <select id="modal-hospital-location" value={serviceLocation} onChange={(event) => setServiceLocation(event.target.value)} className="input-field mt-2">
                  <option value="">Select a location</option>
                  {SERVICE_LOCATIONS.map((city) => <option key={city} value={city}>{city}</option>)}
                </select>
              </div>
            ) : (
              <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-slate-600"><MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Matching service coverage in {serviceLocation}</p>
            )}

            {providersLoading ? (
              <p role="status" className="mt-6 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Loading approved providers...</p>
            ) : providersError ? (
              <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{providersError}</p>
            ) : serviceLocation && providers.length ? (
              <div className="mt-5 grid gap-4">
                {providers.map((provider) => <ProviderCard key={provider._id} provider={provider} />)}
              </div>
            ) : serviceLocation ? (
              <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center sm:p-7">
                <p className="font-bold text-slate-800">No registered service providers available in your area yet.</p>
                <p className="mt-2 text-sm text-slate-600">Contact One Call Service support for assistance finding this service.</p>
                <a href={`tel:${SUPPORT_PHONE}`} className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800"><Phone className="h-4 w-4" /> Call support: +91 9989730775</a>
              </div>
            ) : null}
          </section>
        </div>
      )}
    </div>
  );
}
