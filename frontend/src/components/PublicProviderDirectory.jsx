import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Image as ImageIcon, MapPin, Search, Star } from 'lucide-react';
import api from '../services/api';
import { API_URL } from '../services/apiConfig';
import ProviderContactButtons from './ProviderContactButtons';
import {
  filterPublicProviders,
  getPublicProviderCategories,
  getPublicProviderCategory,
  getPublicProviderLocations,
  getPublicProviderWorks,
  hasPublicWorks,
} from '../services/providerDirectory';

const absoluteMediaUrl = (url) => !url?.startsWith('/')
  ? url
  : `${API_URL.replace(/\/api\/?$/, '')}${url}`;

function WorkImage({ work }) {
  const [failed, setFailed] = useState(false);
  const imageUrl = absoluteMediaUrl(work.image);

  return (
    <div className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-blue-50 text-blue-600">
      {imageUrl && !failed
        ? <img src={imageUrl} alt={work.name} loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
        : <ImageIcon className="h-6 w-6" aria-label="No service image" />}
    </div>
  );
}

export default function PublicProviderDirectory() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');

  useEffect(() => {
    let active = true;

    api.get('/providers')
      .then(({ data }) => {
        if (!Array.isArray(data.providers)) {
          throw new Error('The provider response was not in the expected format.');
        }
        if (active) setProviders(data.providers);
      })
      .catch((requestError) => {
        if (active) {
          setError(requestError.response?.data?.message || requestError.message || 'We could not load verified providers.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, []);

  const categories = useMemo(() => getPublicProviderCategories(providers), [providers]);
  const locations = useMemo(() => getPublicProviderLocations(providers), [providers]);
  const eligibleProviders = useMemo(
    () => providers.filter(hasPublicWorks),
    [providers]
  );
  const filteredProviders = useMemo(
    () => filterPublicProviders(eligibleProviders, { search, category, location }),
    [eligibleProviders, search, category, location]
  );

  return (
    <section aria-labelledby="public-providers-heading" className="container-custom py-8 sm:py-12">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-blue-700">Approved &amp; active</p>
          <h2 id="public-providers-heading" className="mt-1 text-2xl font-extrabold text-slate-900">Service providers</h2>
          {!loading && !error && (
            <p className="mt-1 text-sm text-slate-500">
              {filteredProviders.length} available provider{filteredProviders.length === 1 ? '' : 's'}
            </p>
          )}
        </div>
        <p className="text-sm text-slate-500">Browse provider-specific fixed prices and book the exact work you need.</p>
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
          <Search className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
          <span className="sr-only">Search provider name</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search provider name"
            className="min-w-0 flex-1 py-3 text-sm text-slate-900 outline-none"
          />
        </label>
        <label>
          <span className="sr-only">Filter by service category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)} className="input-field w-full">
            <option value="">All service categories</option>
            {categories.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label>
          <span className="sr-only">Filter by location</span>
          <select value={location} onChange={(event) => setLocation(event.target.value)} className="input-field w-full">
            <option value="">All locations</option>
            {locations.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </div>

      {error ? (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{error}</p>
      ) : loading ? (
        <p role="status" className="py-8 text-center text-slate-600">Loading verified providers...</p>
      ) : filteredProviders.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProviders.map((provider) => {
            const works = getPublicProviderWorks(provider);
            const providerCategory = getPublicProviderCategory(provider);
            return (
              <article key={provider._id} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex-1">
                  <p className="text-xs font-bold uppercase tracking-wide text-blue-700">{providerCategory}</p>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{provider.userId?.name || 'Service provider'}</h3>
                  <div className="mt-3 space-y-2 text-sm text-slate-600">
                    {provider.location && <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />{provider.location}</p>}
                    {provider.experience && <p>Experience: {provider.experience}</p>}
                    {provider.reviewCount > 0 && provider.rating > 0 ? (
                      <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                        <Star className="h-4 w-4 fill-amber-400 text-amber-400" aria-hidden="true" />
                        {provider.rating.toFixed(1)} ({provider.reviewCount} {provider.reviewCount === 1 ? 'review' : 'reviews'})
                      </p>
                    ) : <p className="text-slate-500">No reviews yet</p>}
                  </div>
                  {provider.description && <p className="mt-3 line-clamp-3 text-sm leading-6 text-slate-600">{provider.description}</p>}
                  <div className="mt-5 border-t border-slate-100 pt-4">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h4 className="font-bold text-slate-900">Available works</h4>
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
                        {works.length} listed
                      </span>
                    </div>
                    <ul className="space-y-2">
                      {works.map((work) => (
                        <li key={work._id} className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                            <WorkImage work={work} />
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-slate-900">{work.name}</p>
                              <p className="mt-0.5 text-sm font-extrabold text-blue-800">₹{Number(work.basePrice).toLocaleString('en-IN')} <span className="font-medium text-slate-500">fixed price</span></p>
                            </div>
                          </div>
                          <Link
                            to="/booking"
                            state={{ serviceId: work._id }}
                            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-800"
                          >
                            Book Now
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <ProviderContactButtons
                  phoneNumber={provider.userId?.phone}
                  whatsappNumber={provider.userId?.phone}
                  serviceName={providerCategory}
                  callLabel="Call"
                  whatsappLabel="WhatsApp"
                  size="compact"
                  className="mt-5 flex flex-wrap gap-2"
                />
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-blue-200 bg-white px-6 py-12 text-center">
          <h3 className="text-lg font-bold text-slate-900">
            {providers.length && !eligibleProviders.length
              ? 'No providers with an active, priced service are available right now.'
              : providers.length ? 'No providers match these filters.' : 'No approved and active providers with priced services are available right now.'}
          </h3>
          <p className="mt-2 text-sm text-slate-600">
            {providers.length && !eligibleProviders.length
              ? 'Providers appear here after at least one real service is approved, active, and has a valid INR price.'
              : providers.length ? 'Try another category or location.' : 'Please check back later.'}
          </p>
        </div>
      )}
    </section>
  );
}
