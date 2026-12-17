import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const PAGE_SIZE = 10;

const displayValue = (value) => {
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not recorded';
  if (typeof value === 'string') return value.trim() || 'Not recorded';
  if (value === null || value === undefined) return 'Not recorded';
  return String(value);
};

const displayStatus = (value, trueLabel, falseLabel) => {
  if (value === true) return trueLabel;
  if (value === false) return falseLabel;
  return 'Not recorded';
};

const formatDate = (value) => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleDateString();
};

export default function AdminProviders() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [verification, setVerification] = useState('');
  const [approval, setApproval] = useState('');
  const [page, setPage] = useState(1);
  const [selectedProviderId, setSelectedProviderId] = useState('');

  useEffect(() => {
    let active = true;

    const loadProviders = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get('/admin/providers');
        if (!Array.isArray(data.providers)) {
          throw new Error('The provider response was not in the expected format.');
        }
        if (active) setProviders(data.providers);
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || requestError.message || 'Unable to load service providers.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProviders();
    return () => { active = false; };
  }, []);

  const categories = useMemo(() => [...new Set(
    providers.map((provider) => provider.serviceCategory).filter((value) => typeof value === 'string' && value.trim())
  )].sort((left, right) => left.localeCompare(right)), [providers]);
  const locations = useMemo(() => [...new Set(
    providers.map((provider) => provider.location).filter((value) => typeof value === 'string' && value.trim())
  )].sort((left, right) => left.localeCompare(right)), [providers]);

  const filteredProviders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return providers.filter((provider) => {
      const name = provider.userId?.name || '';
      const matchesName = !query || name.toLowerCase().includes(query);
      const matchesCategory = !category || provider.serviceCategory === category;
      const matchesLocation = !location || provider.location === location;
      const matchesVerification = !verification
        || (verification === 'verified' && provider.isVerified === true)
        || (verification === 'pending' && provider.isVerified === false)
        || (verification === 'not-recorded' && typeof provider.isVerified !== 'boolean');
      const matchesApproval = !approval
        || (approval === 'not-recorded' && !provider.approvalStatus)
        || provider.approvalStatus === approval;
      return matchesName && matchesCategory && matchesLocation && matchesVerification && matchesApproval;
    });
  }, [providers, search, category, location, verification, approval]);

  useEffect(() => { setPage(1); }, [search, category, location, verification, approval]);

  const pageCount = Math.max(1, Math.ceil(filteredProviders.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleProviders = filteredProviders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedProvider = providers.find((provider) => provider._id === selectedProviderId);

  return (
    <section aria-label="Service providers" className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white">Service Providers</h2>
          <p className="mt-1 text-sm text-slate-400">Read-only provider records from the connected database.</p>
        </div>
        <p className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-slate-300">
          Total providers: <strong className="text-white">{providers.length}</strong>
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <input
          aria-label="Search provider name"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search provider name..."
          className="input-field"
        />
        <select aria-label="Filter by service category" value={category} onChange={(event) => setCategory(event.target.value)} className="input-field">
          <option value="">All service categories</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select aria-label="Filter by location" value={location} onChange={(event) => setLocation(event.target.value)} className="input-field">
          <option value="">All locations</option>
          {locations.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select aria-label="Filter by verification status" value={verification} onChange={(event) => setVerification(event.target.value)} className="input-field">
          <option value="">All verification statuses</option>
          <option value="verified">Verified</option>
          <option value="pending">Pending verification</option>
          <option value="not-recorded">Not recorded</option>
        </select>
        <select aria-label="Filter by approval status" value={approval} onChange={(event) => setApproval(event.target.value)} className="input-field">
          <option value="">All approval statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="not-recorded">Not recorded</option>
        </select>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
      {loading ? (
        <p role="status" className="py-8 text-slate-300">Loading service providers...</p>
      ) : !error && !providers.length ? (
        <p className="rounded-xl border border-slate-700 bg-slate-800 p-8 text-center text-slate-300">
          No provider records were returned by the connected database.
        </p>
      ) : !error && !filteredProviders.length ? (
        <p className="rounded-xl border border-slate-700 bg-slate-800 p-8 text-center text-slate-300">
          No providers match the selected filters.
        </p>
      ) : !error && (
        <>
          <p className="text-sm text-slate-400">Showing {filteredProviders.length} matching provider{filteredProviders.length === 1 ? '' : 's'}.</p>
          <div className="overflow-x-auto rounded-xl border border-slate-700">
            <table className="w-full min-w-[1150px] text-left text-sm">
              <thead className="bg-slate-800 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  {['Provider', 'Service category', 'Phone', 'Email', 'Location', 'Experience', 'Approval', 'Verification', 'Account', 'Registered', 'Details'].map((heading) => (
                    <th key={heading} className="px-4 py-3">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/70 bg-slate-900/60">
                {visibleProviders.map((provider) => (
                  <tr key={`${provider.registrationSource}-${provider._id}`} className="text-slate-200">
                    <td className="px-4 py-3 font-semibold text-white">{displayValue(provider.userId?.name)}</td>
                    <td className="px-4 py-3">{displayValue(provider.serviceCategory)}</td>
                    <td className="px-4 py-3">{displayValue(provider.userId?.phone)}</td>
                    <td className="px-4 py-3">{displayValue(provider.userId?.email)}</td>
                    <td className="px-4 py-3">{displayValue(provider.location)}</td>
                    <td className="px-4 py-3">{displayValue(provider.experience)}</td>
                    <td className="px-4 py-3">{displayValue(provider.approvalStatus)}</td>
                    <td className="px-4 py-3">{displayStatus(provider.isVerified, 'Verified', 'Pending')}</td>
                    <td className="px-4 py-3">{displayStatus(provider.isActive, 'Active', 'Inactive')}</td>
                    <td className="px-4 py-3">{formatDate(provider.createdAt)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setSelectedProviderId(provider._id)}
                        className="rounded-lg border border-blue-500/40 px-3 py-1.5 text-xs font-semibold text-blue-300 hover:bg-blue-500/10"
                      >
                        View details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pageCount > 1 && (
            <nav aria-label="Provider pagination" className="flex items-center justify-end gap-3">
              <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-white disabled:opacity-40">Previous</button>
              <span className="text-sm text-slate-300">Page {currentPage} of {pageCount}</span>
              <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-white disabled:opacity-40">Next</button>
            </nav>
          )}
        </>
      )}

      {selectedProvider && (
        <section aria-label="Provider details" className="rounded-xl border border-slate-700 bg-slate-800 p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white">{displayValue(selectedProvider.userId?.name)}</h3>
              <p className="text-sm text-slate-400">{displayValue(selectedProvider.registrationSource)}</p>
            </div>
            <button type="button" onClick={() => setSelectedProviderId('')} className="rounded-lg border border-slate-600 px-3 py-1.5 text-sm text-white hover:bg-slate-700">Close details</button>
          </div>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <Detail label="Service category" value={selectedProvider.serviceCategory} />
            <Detail label="Phone" value={selectedProvider.userId?.phone} />
            <Detail label="Email" value={selectedProvider.userId?.email} />
            <Detail label="Location" value={selectedProvider.location} />
            <Detail label="Service locations" value={selectedProvider.serviceLocations} />
            <Detail label="Experience" value={selectedProvider.experience} />
            <Detail label="Specializations" value={selectedProvider.specialization} />
            <Detail label="Approval status" value={selectedProvider.approvalStatus} />
            <Detail label="Rejection reason" value={selectedProvider.rejectionReason} />
            <Detail label="Verification" value={displayStatus(selectedProvider.isVerified, 'Verified', 'Pending')} />
            <Detail label="Account status" value={displayStatus(selectedProvider.isActive, 'Active', 'Inactive')} />
            <Detail label="Registration fee status" value={selectedProvider.registrationPaymentStatus} />
            <Detail label="Registration date" value={formatDate(selectedProvider.createdAt)} />
            <Detail label="Description" value={selectedProvider.description} />
          </dl>
        </section>
      )}
    </section>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-slate-200">{displayValue(value)}</dd>
    </div>
  );
}
