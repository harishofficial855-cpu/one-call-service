import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, CalendarDays, Check, ChevronRight, ClipboardList, Clock3,
  History, MapPin, Menu, Phone, Search, UserCircle, Wrench, X,
} from 'lucide-react';
import hospitalApi from '../services/hospitalApi';
import { clearHospitalSession, getHospitalToken, getHospitalUser, saveHospitalSession } from '../services/hospitalSession';
import { HOSPITAL_SERVICE_CATEGORIES as SERVICE_CATEGORIES } from '../data/hospitalServiceCategories';

const SELECTION_KEY = 'hospitalSelectedServices';

const ALL_SERVICES = SERVICE_CATEGORIES.flatMap((category) => category.services);
const SERVICE_NAMES = new Set(ALL_SERVICES.map((service) => service.name));
const readSelection = () => {
  try {
    const selection = JSON.parse(window.sessionStorage.getItem(SELECTION_KEY) || '[]');
    return Array.isArray(selection)
      ? selection.filter((item) => item && SERVICE_NAMES.has(item.serviceName))
      : [];
  } catch {
    window.sessionStorage.removeItem(SELECTION_KEY);
    return [];
  }
};

const localDate = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

function HospitalHeader({ hospital, search, setSearch, onSearch, onSignOut }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const signOut = () => {
    clearHospitalSession();
    onSignOut();
    navigate('/hospital');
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
            <span className="block text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Dedicated portal</span>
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
            {hospital && (
              <>
                <Link to="/hospital/requests" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900">My Requests</Link>
                <Link to="/hospital/profile" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900">My Profile</Link>
              </>
            )}
            {hospital ? (
              <button type="button" onClick={signOut} className="mt-1 rounded-xl border border-slate-200 px-3 py-2 text-left text-sm font-bold text-slate-700 hover:border-red-200 hover:text-red-700 md:ml-2 md:mt-0">Sign out</button>
            ) : (
              <>
                <Link to="/hospital/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-900">Hospital Sign In</Link>
                <Link to="/hospital/provider-register" onClick={() => setMenuOpen(false)} className="rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800">Hospital Service Register</Link>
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

function QuickAccess({ selectedCount, requestCount }) {
  const cards = [
    { title: 'Available Services', value: `${ALL_SERVICES.length} services`, icon: Building2, to: '/hospital#services', color: 'bg-blue-50 text-blue-800' },
    { title: 'Selected Services', value: `${selectedCount} selected`, icon: Check, to: '/hospital#selection', color: 'bg-amber-50 text-amber-700' },
    { title: 'My Requests', value: `${requestCount} submitted`, icon: ClipboardList, to: '/hospital/requests', color: 'bg-emerald-50 text-emerald-700' },
    { title: 'Request History', value: 'Track progress', icon: History, to: '/hospital/requests?history=1', color: 'bg-indigo-50 text-indigo-700' },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map(({ title, value, icon: Icon, to, color }) => (
        <Link key={title} to={to} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-lg sm:p-5">
          <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${color}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
          <span className="mt-3 flex items-center justify-between gap-2">
            <span><span className="block text-xs font-semibold text-slate-500">{value}</span><span className="mt-0.5 block text-sm font-extrabold text-blue-950">{title}</span></span>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-amber-600" aria-hidden="true" />
          </span>
        </Link>
      ))}
    </div>
  );
}

function CategorySection({ category, selectedServices, onOpenService }) {
  const CategoryIcon = category.icon;
  return (
    <section className="scroll-mt-32" aria-labelledby={`category-${category.name.replace(/\W+/g, '-').toLowerCase()}`}>
      <div className="mb-5 flex items-center gap-4">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-white text-emerald-800 shadow-sm">
          <CategoryIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2 id={`category-${category.name.replace(/\W+/g, '-').toLowerCase()}`} className="text-xl font-black tracking-tight text-blue-950 sm:text-2xl">{category.name}</h2>
            <span className="text-xs font-bold text-slate-400">{category.services.length} services</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">{category.description}</p>
          <div className="mt-3 h-px w-full bg-slate-200"><div className="h-px w-1/3 bg-gradient-to-r from-emerald-700 to-amber-400" /></div>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
        {category.services.map((service) => {
          const Icon = service.icon;
          const selected = selectedServices.some((item) => item.serviceName === service.name);
          return (
            <button key={service.name} type="button" onClick={() => onOpenService(service)} className={`group flex min-h-[112px] items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-[0_12px_30px_rgba(15,23,42,0.09)] ${selected ? 'border-emerald-400 ring-1 ring-emerald-100' : 'border-slate-200'}`}>
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition ${selected ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-800 group-hover:bg-emerald-100'}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-extrabold leading-5 text-slate-800">{service.name}</span>
                <span className="mt-1 block text-xs font-semibold text-slate-500">{selected ? 'Selected · edit details' : 'View service details'}</span>
              </span>
              {selected ? <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-label="Selected" /> : <ChevronRight className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function RequestStatus({ status }) {
  const styles = {
    Pending: 'bg-amber-50 text-amber-800 ring-amber-200',
    'Under Review': 'bg-blue-50 text-blue-800 ring-blue-200',
    'Provider Assigned': 'bg-indigo-50 text-indigo-800 ring-indigo-200',
    'In Progress': 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    Completed: 'bg-green-50 text-green-800 ring-green-200',
    Cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  };
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset ${styles[status] || styles.Pending}`}>{status}</span>;
}

function RequestCard({ request, providerMatches = {}, providerLoading = false, providerError = '' }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-extrabold text-blue-950">{request.services.map((service) => service.serviceName).join(', ')}</h3>
            <RequestStatus status={request.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">Request {request._id.slice(-8).toUpperCase()} · Submitted {new Date(request.createdAt).toLocaleDateString()}</p>
        </div>
        <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${request.priority === 'Emergency' ? 'bg-red-50 text-red-700' : request.priority === 'Urgent' ? 'bg-orange-50 text-orange-700' : 'bg-slate-100 text-slate-600'}`}>{request.priority} priority</span>
      </div>
      <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
        <p className="flex items-center gap-2 text-sm text-slate-600"><CalendarDays className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Required {new Date(request.requiredDate).toLocaleDateString()}</p>
        <p className="flex items-center gap-2 text-sm text-slate-600"><MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" /> {request.hospitalLocation}</p>
        <p className="flex items-center gap-2 text-sm text-slate-600"><UserCircle className="h-4 w-4 text-emerald-700" aria-hidden="true" /> {request.contactPerson} · {request.hospitalPhone}</p>
        {request.assignedProvider?.name && <p className="flex items-center gap-2 text-sm font-semibold text-blue-900"><BadgeCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Provider: {request.assignedProvider.name}{request.assignedProvider.phone ? ` · ${request.assignedProvider.phone}` : ''}</p>}
      </div>
      <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
        {request.services.map((service) => (
          <li key={service.serviceName} className="flex flex-wrap justify-between gap-2 text-sm text-slate-700">
            <span>{service.serviceName}{service.description ? ` — ${service.description}` : ''}</span>
            <span className="font-bold text-blue-950">Qty {service.quantity}</span>
          </li>
        ))}
      </ul>
      {request.requirementDescription && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">{request.requirementDescription}</p>}
      <section className="mt-5 border-t border-slate-100 pt-5" aria-label="Matching registered service providers">
        <h4 className="text-sm font-extrabold text-blue-950">Matching registered service providers</h4>
        {providerLoading ? (
          <p role="status" className="mt-3 text-sm text-slate-500">Finding approved providers in your area...</p>
        ) : providerError ? (
          <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{providerError}</p>
        ) : request.services.map((service) => {
          const providers = providerMatches[service.serviceName] || [];
          return (
            <div key={service.serviceName} className="mt-4">
              <h5 className="text-xs font-bold uppercase tracking-wide text-slate-500">{service.serviceName}</h5>
              {providers.length ? (
                <div className="mt-3 grid gap-4">
                  {providers.map((provider) => (
                    <article key={provider._id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <div className="flex flex-wrap items-start gap-4">
                        {provider.businessLogo?.data && (
                          <img src={provider.businessLogo.data} alt={`${provider.hospitalName} business logo`} className="h-16 w-16 rounded-lg border border-slate-200 bg-white object-contain p-1" />
                        )}
                        <div className="min-w-0 flex-1">
                          <h6 className="text-base font-extrabold text-blue-950">{provider.hospitalName}</h6>
                          <p className="mt-1 text-sm font-semibold text-emerald-800">{provider.serviceCategory}</p>
                          <p className="mt-2 text-sm leading-6 text-slate-600">{provider.serviceDescription}</p>
                        </div>
                      </div>
                      <dl className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                        <div><dt className="inline font-bold text-slate-700">Experience: </dt><dd className="inline">{provider.yearsOfExperience} years</dd></div>
                        <div><dt className="inline font-bold text-slate-700">Employees: </dt><dd className="inline">{provider.numberOfEmployees}</dd></div>
                        <div><dt className="inline font-bold text-slate-700">Availability: </dt><dd className="inline">{provider.serviceAvailability}</dd></div>
                        <div><dt className="inline font-bold text-slate-700">Coverage: </dt><dd className="inline">{provider.serviceCoverageArea}</dd></div>
                        <div className="sm:col-span-2"><dt className="inline font-bold text-slate-700">Address: </dt><dd className="inline">{provider.businessAddress}, {provider.city}</dd></div>
                        <div className="sm:col-span-2"><dt className="inline font-bold text-slate-700">Contact: </dt><dd className="inline">{provider.contactPersonName}</dd></div>
                        <div><dt className="inline font-bold text-slate-700">Mobile: </dt><dd className="inline"><a href={`tel:${provider.mobileNumber}`} className="text-blue-800 underline">{provider.mobileNumber}</a></dd></div>
                        <div><dt className="inline font-bold text-slate-700">WhatsApp: </dt><dd className="inline">{provider.whatsappNumber}</dd></div>
                        <div className="sm:col-span-2"><dt className="inline font-bold text-slate-700">Email: </dt><dd className="inline"><a href={`mailto:${provider.email}`} className="break-all text-blue-800 underline">{provider.email}</a></dd></div>
                      </dl>
                      {provider.specificServicesOffered && <p className="mt-3 text-sm text-slate-600"><strong className="text-slate-700">Services offered:</strong> {provider.specificServicesOffered}</p>}
                      {provider.servicePhotos?.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {provider.servicePhotos.map((photo) => (
                            <img key={photo.filename} src={photo.data} alt={`${provider.hospitalName} service`} className="h-20 w-20 rounded-lg border border-slate-200 bg-white object-cover" />
                          ))}
                        </div>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <a href={`tel:${provider.mobileNumber}`} className="rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800">Request Service / Contact Provider</a>
                        <a href={`https://wa.me/${provider.whatsappNumber.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50">WhatsApp</a>
                        <a href={`mailto:${provider.email}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100">Email Provider</a>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No registered service providers available in your area yet.</p>
              )}
            </div>
          );
        })}
      </section>
    </article>
  );
}

export default function HospitalPortal() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const routeView = location.pathname.endsWith('/profile')
    ? 'profile'
    : location.pathname.endsWith('/requests')
      ? 'requests'
      : 'home';
  const [hospital, setHospital] = useState(() => getHospitalUser());
  const [search, setSearch] = useState('');
  const [selectedServices, setSelectedServices] = useState(readSelection);
  const [activeService, setActiveService] = useState(null);
  const [serviceDetails, setServiceDetails] = useState({ quantity: '1', description: '' });
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestForm, setRequestForm] = useState({ hospitalName: '', hospitalLocation: '', contactPerson: '', phone: '', requirementDescription: '', requiredDate: localDate(), priority: 'Normal' });
  const [requests, setRequests] = useState([]);
  const [providerResults, setProviderResults] = useState({});
  const [providerLoading, setProviderLoading] = useState({});
  const [providerErrors, setProviderErrors] = useState({});
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [profileForm, setProfileForm] = useState({ hospitalName: '', phone: '', address: '', contactPerson: '' });
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);

  useEffect(() => {
    if (!getHospitalToken()) return;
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
    if (!hospital) return;
    setRequestForm((form) => ({
      ...form,
      hospitalName: form.hospitalName || hospital.hospitalName,
      hospitalLocation: form.hospitalLocation || hospital.address,
      contactPerson: form.contactPerson || hospital.contactPerson,
      phone: form.phone || hospital.phone,
    }));
    setProfileForm({
      hospitalName: hospital.hospitalName,
      phone: hospital.phone,
      address: hospital.address,
      contactPerson: hospital.contactPerson,
    });
  }, [hospital]);

  useEffect(() => {
    if (!getHospitalToken() || routeView === 'profile') return;
    let active = true;
    setRequestLoading(routeView === 'requests');
    setRequestError('');
    hospitalApi.get('/requests').then(({ data }) => {
      if (active) setRequests(data.requests);
      if (active && routeView === 'requests' && data.requests.length) {
        setProviderLoading(Object.fromEntries(data.requests.map(({ _id }) => [_id, true])));
        Promise.all(data.requests.map(async (request) => {
          try {
            const { data: providerData } = await hospitalApi.get(`/requests/${request._id}/providers`);
            return { id: request._id, providers: providerData.providersByService, error: '' };
          } catch (error) {
            return {
              id: request._id,
              providers: {},
              error: error.response?.data?.message || 'Unable to load matching service providers.',
            };
          }
        })).then((results) => {
          if (!active) return;
          setProviderResults(Object.fromEntries(results.map(({ id, providers }) => [id, providers])));
          setProviderErrors(Object.fromEntries(results.map(({ id, error }) => [id, error])));
          setProviderLoading(Object.fromEntries(results.map(({ id }) => [id, false])));
        });
      } else if (active) {
        setProviderResults({});
        setProviderErrors({});
        setProviderLoading({});
      }
    }).catch((error) => {
      if (active) setRequestError(error.response?.data?.message || 'Unable to load hospital requests.');
    }).finally(() => {
      if (active) setRequestLoading(false);
    });
    return () => { active = false; };
  }, [routeView, hospital?.id]);

  useEffect(() => {
    if (location.state?.openRequest) {
      setRequestOpen(true);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate]);

  const filteredCategories = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return SERVICE_CATEGORIES;
    return SERVICE_CATEGORIES.map((category) => ({
      ...category,
      services: category.services.filter((service) =>
        `${service.name} ${service.description} ${category.name}`.toLowerCase().includes(query)
      ),
    })).filter((category) => category.services.length);
  }, [search]);

  const activeRequests = requests.filter((request) => !['Completed', 'Cancelled'].includes(request.status));
  const isHistory = searchParams.get('history') === '1';
  const visibleRequests = isHistory
    ? requests.filter((request) => ['Completed', 'Cancelled'].includes(request.status))
    : activeRequests;

  const persistSelection = (nextSelection) => {
    setSelectedServices(nextSelection);
    window.sessionStorage.setItem(SELECTION_KEY, JSON.stringify(nextSelection));
  };

  const openService = (service) => {
    const selected = selectedServices.find((item) => item.serviceName === service.name);
    setServiceDetails({
      quantity: selected ? String(selected.quantity) : '1',
      description: selected?.description || '',
    });
    setActiveService(service);
  };

  const addService = (event) => {
    event.preventDefault();
    const item = {
      serviceName: activeService.name,
      quantity: Number(serviceDetails.quantity),
      description: serviceDetails.description.trim(),
    };
    const next = selectedServices.some((service) => service.serviceName === item.serviceName)
      ? selectedServices.map((service) => service.serviceName === item.serviceName ? item : service)
      : [...selectedServices, item];
    persistSelection(next);
    setActiveService(null);
  };

  const openRequestForm = () => {
    if (!selectedServices.length) return;
    if (!getHospitalToken()) {
      navigate('/hospital/login', {
        state: { from: { pathname: '/hospital', state: { openRequest: true } } },
      });
      return;
    }
    setRequestOpen(true);
  };

  const submitRequest = async (event) => {
    event.preventDefault();
    if (!getHospitalToken()) {
      navigate('/hospital/login', {
        state: { from: { pathname: '/hospital', state: { openRequest: true } } },
      });
      return;
    }
    setRequestSubmitting(true);
    setRequestError('');
    try {
      const { data } = await hospitalApi.post('/requests', { ...requestForm, services: selectedServices });
      persistSelection([]);
      setRequestOpen(false);
      setRequests((current) => [data.request, ...current]);
      navigate('/hospital/requests');
    } catch (error) {
      setRequestError(error.response?.data?.message || 'Could not submit the service request. Please try again.');
    } finally {
      setRequestSubmitting(false);
    }
  };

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

  const updateForm = (event) => setRequestForm((form) => ({ ...form, [event.target.name]: event.target.value }));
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
        onSignOut={() => {
          setHospital(null);
          setRequests([]);
          setProviderResults({});
          setProviderErrors({});
          setProviderLoading({});
          setProfileForm({ hospitalName: '', phone: '', address: '', contactPerson: '' });
          setRequestForm({ hospitalName: '', hospitalLocation: '', contactPerson: '', phone: '', requirementDescription: '', requiredDate: localDate(), priority: 'Normal' });
          persistSelection([]);
        }}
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
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" /> Dedicated Hospital Services
                  </p>
                  <h1 className="mt-6 max-w-3xl text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                    Every hospital service, <span className="text-amber-300">one call away.</span>
                  </h1>
                  <p className="mt-5 max-w-2xl text-base leading-7 text-blue-100 sm:text-lg">
                    A dedicated place to request facility, maintenance, and support services for your hospital.
                  </p>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <a href="#services" className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-extrabold text-blue-950 shadow-lg shadow-amber-900/20 transition hover:bg-amber-300">
                      Explore services <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </a>
                    <Link to={hospital ? '/hospital/requests' : '/hospital/provider-register'} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/5 px-5 py-3.5 text-sm font-bold text-white transition hover:bg-white/10">
                      {hospital ? 'Track my requests' : 'Hospital Service Register'} <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                  <p className="mt-5 text-xs font-semibold tracking-wide text-blue-200">One Call. Every Service.</p>
                </div>
                <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-5 shadow-2xl shadow-slate-950/20 backdrop-blur sm:p-7">
                  <div className="flex items-center gap-3 border-b border-white/10 pb-5">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-200"><Building2 className="h-6 w-6" aria-hidden="true" /></span>
                    <div><p className="font-extrabold">Hospital Service Desk</p><p className="mt-0.5 text-xs text-blue-200">Your requirements, organized</p></div>
                    <span className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-amber-300/15 text-amber-200"><BadgeCheck className="h-4 w-4" aria-hidden="true" /></span>
                  </div>
                  <div className="space-y-3 py-5">
                    {[
                      ['01', 'Choose required services', Building2],
                      ['02', 'Share your requirements', ClipboardList],
                      ['03', 'Track request progress', Clock3],
                    ].map(([number, text, Icon]) => (
                      <div key={number} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3">
                        <span className="text-xs font-black text-amber-300">{number}</span>
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 text-emerald-200"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                        <span className="text-sm font-semibold text-blue-50">{text}</span>
                        <Check className="ml-auto h-4 w-4 text-emerald-300" aria-hidden="true" />
                      </div>
                    ))}
                  </div>
                  <p className="border-t border-white/10 pt-4 text-xs leading-5 text-blue-200">A separate portal for hospital management and service coordination.</p>
                </div>
              </div>
            </section>

            <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              <QuickAccess selectedCount={selectedServices.length} requestCount={requests.length} />
              <div className="mt-12 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-emerald-800">Designed around your facility</p>
                  <h2 className="mt-2 text-3xl font-black tracking-tight text-blue-950">A complete hospital services desk</h2>
                </div>
                <p className="max-w-md text-sm leading-6 text-slate-500">Browse services by category, open any service for details, and build one or more requests for your hospital.</p>
              </div>

              {hospital && (
                <div className="mt-6 flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                  <BadgeCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Signed in as <strong>{hospital.hospitalName}</strong></span>
                  <Link to="/hospital/profile" className="ml-auto font-bold underline underline-offset-2">My Profile</Link>
                </div>
              )}

              <div id="services" className="mt-9 space-y-12 scroll-mt-32">
                {filteredCategories.length ? filteredCategories.map((category) => (
                  <CategorySection key={category.name} category={category} selectedServices={selectedServices} onOpenService={openService} />
                )) : (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                    <Search className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
                    <p className="mt-3 font-bold text-slate-700">No matching hospital services</p>
                    <p className="mt-1 text-sm text-slate-500">Try another search term.</p>
                  </div>
                )}
              </div>

              <section id="selection" className="mt-14 scroll-mt-32 rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-amber-700">Your request selection</p>
                    <h2 className="mt-1 text-2xl font-black text-blue-950">Selected Services <span className="text-amber-600">({selectedServices.length})</span></h2>
                  </div>
                  {selectedServices.length > 0 && (
                    <button type="button" onClick={openRequestForm} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-blue-800">
                      Continue to request <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {selectedServices.length ? (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {selectedServices.map((service) => (
                      <div key={service.serviceName} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800"><Check className="h-4 w-4" aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-slate-800">{service.serviceName}</span><span className="text-xs text-slate-500">Quantity: {service.quantity}</span></span>
                        <button type="button" onClick={() => openService(ALL_SERVICES.find((item) => item.name === service.serviceName))} className="rounded-lg p-2 text-blue-800 hover:bg-blue-50" aria-label={`Edit ${service.serviceName}`}><Wrench className="h-4 w-4" /></button>
                        <button type="button" onClick={() => persistSelection(selectedServices.filter((item) => item.serviceName !== service.serviceName))} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-700" aria-label={`Remove ${service.serviceName}`}><X className="h-4 w-4" /></button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Select any service above to start building your hospital request.</p>
                )}
              </section>

              <section className="mt-12 rounded-3xl bg-blue-950 px-6 py-8 text-white sm:flex sm:items-center sm:justify-between sm:px-9">
                <div><p className="text-sm font-bold text-amber-300">One Call Service</p><h2 className="mt-1 text-2xl font-black">A dedicated partner for your hospital.</h2><p className="mt-2 text-sm text-blue-200">One Call. Every Service.</p></div>
                <a href="tel:+919989730775" className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-bold text-white hover:bg-white/10 sm:mt-0"><Phone className="h-4 w-4" /> Contact One Call</a>
              </section>
            </section>
          </main>
          <footer className="border-t border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">© {new Date().getFullYear()} One Call Service · One Call. Every Service.</footer>
        </>
      ) : routeView === 'profile' ? (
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
        </main>
      ) : (
        <main className="mx-auto min-h-[75vh] max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
          <Link to="/hospital" className="text-sm font-bold text-blue-800 hover:text-blue-950">← Hospital Services</Link>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div><p className="text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-800">Hospital account</p><h1 className="mt-1 text-3xl font-black text-blue-950">{isHistory ? 'Request History' : 'My Requests'}</h1><p className="mt-2 text-sm text-slate-500">Review service requirements and track their status.</p></div>
            <Link to="/hospital#services" className="inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800"><Building2 className="h-4 w-4" /> Browse services</Link>
          </div>
          <div className="mt-6 flex gap-2 border-b border-slate-200">
            <Link to="/hospital/requests" className={`border-b-2 px-3 py-3 text-sm font-bold ${!isHistory ? 'border-amber-500 text-blue-950' : 'border-transparent text-slate-500'}`}>Active requests</Link>
            <Link to="/hospital/requests?history=1" className={`border-b-2 px-3 py-3 text-sm font-bold ${isHistory ? 'border-amber-500 text-blue-950' : 'border-transparent text-slate-500'}`}>Request history</Link>
          </div>
          {requestLoading ? <p role="status" className="py-12 text-center text-sm text-slate-500">Loading your requests...</p>
            : requestError ? <p role="alert" className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{requestError}</p>
              : visibleRequests.length ? <div className="mt-6 space-y-4">{visibleRequests.map((request) => (
                <RequestCard
                  key={request._id}
                  request={request}
                  providerMatches={providerResults[request._id]}
                  providerLoading={providerLoading[request._id]}
                  providerError={providerErrors[request._id]}
                />
              ))}</div>
                : <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center"><ClipboardList className="mx-auto h-10 w-10 text-slate-300" /><h2 className="mt-3 font-bold text-slate-800">No {isHistory ? 'completed requests' : 'active requests'} yet</h2><p className="mt-1 text-sm text-slate-500">Your hospital service requests will appear here.</p><Link to="/hospital#services" className="mt-4 inline-flex items-center gap-2 font-bold text-blue-800">Browse services <ArrowRight className="h-4 w-4" /></Link></div>}
        </main>
      )}

      {activeService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveService(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="hospital-service-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800"><Building2 className="h-7 w-7" /></span>
              <button type="button" onClick={() => setActiveService(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close service details"><X className="h-5 w-5" /></button>
            </div>
            <p className="mt-5 text-xs font-extrabold uppercase tracking-[0.16em] text-emerald-800">Hospital Service</p>
            <h2 id="hospital-service-title" className="mt-1 text-2xl font-black text-blue-950">{activeService.name}</h2>
            <p className="mt-3 leading-7 text-slate-600">{activeService.description}</p>
            <form onSubmit={addService} className="mt-6 space-y-4">
              <label className="block text-sm font-bold text-slate-700">Required quantity
                <input type="number" min="1" max="100000" step="1" required value={serviceDetails.quantity} onChange={(event) => setServiceDetails((current) => ({ ...current, quantity: event.target.value }))} className="input-field mt-1.5" />
              </label>
              <label className="block text-sm font-bold text-slate-700">Service-specific requirements <span className="font-normal text-slate-400">(optional)</span>
                <textarea rows={3} maxLength={1000} value={serviceDetails.description} onChange={(event) => setServiceDetails((current) => ({ ...current, description: event.target.value }))} className="input-field mt-1.5" placeholder="Share scope, units, or other details" />
              </label>
              <button type="submit" className="btn-primary w-full !bg-blue-900 !shadow-blue-900/20 hover:!bg-blue-800">{selectedServices.some((item) => item.serviceName === activeService.name) ? 'Update selected service' : 'Add service to selection'}</button>
            </form>
          </section>
        </div>
      )}

      {requestOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setRequestOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="hospital-request-title" className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-xs font-extrabold uppercase tracking-[0.16em] text-amber-700">Submit request</p><h2 id="hospital-request-title" className="mt-1 text-2xl font-black text-blue-950">Hospital service requirements</h2></div>
              <button type="button" onClick={() => setRequestOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Close request form"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Selected services</p>
              <ul className="mt-2 flex flex-wrap gap-2">{selectedServices.map((service) => <li key={service.serviceName} className="rounded-lg border border-emerald-100 bg-white px-3 py-1.5 text-xs font-bold text-emerald-900">{service.serviceName} · Qty {service.quantity}</li>)}</ul>
            </div>
            {requestError && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{requestError}</p>}
            <form onSubmit={submitRequest} className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-700">Hospital name<input name="hospitalName" value={requestForm.hospitalName} onChange={updateForm} required maxLength={160} className="input-field mt-1.5" /></label>
              <label className="text-sm font-bold text-slate-700">Contact person<input name="contactPerson" value={requestForm.contactPerson} onChange={updateForm} required maxLength={120} className="input-field mt-1.5" /></label>
              <label className="text-sm font-bold text-slate-700">Phone number<input name="phone" type="tel" value={requestForm.phone} onChange={updateForm} required maxLength={30} className="input-field mt-1.5" /></label>
              <label className="text-sm font-bold text-slate-700">Required date<input name="requiredDate" type="date" min={localDate()} value={requestForm.requiredDate} onChange={updateForm} required className="input-field mt-1.5" /></label>
              <label className="text-sm font-bold text-slate-700 sm:col-span-2">Hospital location / address<textarea name="hospitalLocation" value={requestForm.hospitalLocation} onChange={updateForm} required maxLength={500} rows={2} className="input-field mt-1.5" /></label>
              <label className="text-sm font-bold text-slate-700">Priority<select name="priority" value={requestForm.priority} onChange={updateForm} className="input-field mt-1.5"><option>Normal</option><option>Urgent</option><option>Emergency</option></select></label>
              <label className="text-sm font-bold text-slate-700 sm:col-span-2">Overall service requirements <span className="font-normal text-slate-400">(optional)</span><textarea name="requirementDescription" value={requestForm.requirementDescription} onChange={updateForm} maxLength={3000} rows={3} className="input-field mt-1.5" placeholder="Describe the scope, timing, access, or other requirements" /></label>
              <button type="submit" disabled={requestSubmitting || !selectedServices.length} className="btn-primary flex items-center justify-center gap-2 sm:col-span-2 !bg-blue-900 !shadow-blue-900/20 hover:!bg-blue-800">
                {requestSubmitting ? 'Submitting request...' : 'Submit Service Request'} {!requestSubmitting && <ArrowRight className="h-4 w-4" />}
              </button>
              <p className="text-center text-xs text-slate-500 sm:col-span-2">Your request will be visible only to this hospital account and One Call Service administrators.</p>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
