import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import {
  approveProviderVerification,
  createProviderVerification,
  rejectProviderVerification,
  revokeProviderVerification,
} from '../services/providerVerificationApi';
import { categoryImageUrl } from '../services/categoryLandingApi';
import ProviderWorksManager from './ProviderWorksManager';
import { Image as ImageIcon } from 'lucide-react';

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

const formatCurrency = (value) => (
  value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
    ? 'Not recorded'
    : `₹${Number(value).toLocaleString('en-IN')}`
);

function ServicePreview({ service }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = categoryImageUrl(service.image);

  return (
    <div className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-800 text-slate-500">
      {imageUrl && !imageFailed
        ? <img src={imageUrl} alt={service.name || 'Service'} loading="lazy" onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
        : <ImageIcon size={20} aria-label="No service image" />}
    </div>
  );
}

export default function AdminProviders({ onProviderDeleted }) {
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
  const [mappingStatus, setMappingStatus] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [evidenceType, setEvidenceType] = useState('provider_confirmation');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');
  const [verificationLoading, setVerificationLoading] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState('');
  const [serviceCategories, setServiceCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [serviceCategoryDraft, setServiceCategoryDraft] = useState('');
  const [serviceCategorySaving, setServiceCategorySaving] = useState(false);
  const [serviceCategoryMessage, setServiceCategoryMessage] = useState('');
  const [serviceCategoryError, setServiceCategoryError] = useState('');
  const [providerDeleteConfirmation, setProviderDeleteConfirmation] = useState('');
  const [providerDeleting, setProviderDeleting] = useState(false);
  const [providerDeleteMessage, setProviderDeleteMessage] = useState('');
  const [providerDeleteError, setProviderDeleteError] = useState('');
  const [providerDeleteRefreshError, setProviderDeleteRefreshError] = useState('');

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

  useEffect(() => {
    let active = true;
    api.get('/services/categories')
      .then(({ data }) => {
        if (!Array.isArray(data.categories)) {
          throw new Error('The service-category response was not in the expected format.');
        }
        if (active) setServiceCategories(data.categories);
      })
      .catch((requestError) => {
        if (active) setCategoriesError(requestError.response?.data?.message || requestError.message || 'Unable to load supported service categories.');
      })
      .finally(() => {
        if (active) setCategoriesLoading(false);
      });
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
      const matchesMapping = !mappingStatus
        || provider.legacyMappingStatus === mappingStatus
        || (mappingStatus === 'manuallyApproved' && provider.manualVerificationStatus === 'approved');
      return matchesName && matchesCategory && matchesLocation && matchesVerification && matchesApproval && matchesMapping;
    });
  }, [providers, search, category, location, verification, approval, mappingStatus]);

  useEffect(() => { setPage(1); }, [search, category, location, verification, approval]);

  const pageCount = Math.max(1, Math.ceil(filteredProviders.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visibleProviders = filteredProviders.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const selectedProvider = providers.find((provider) => provider._id === selectedProviderId);
  const selectedProviderUserId = selectedProvider?.userId?._id
    ? String(selectedProvider.userId._id)
    : '';
  useEffect(() => {
    if (!selectedProvider) {
      setSelectedServiceIds([]);
      setEvidenceReference('');
      setEvidenceNotes('');
      setVerificationMessage('');
      return;
    }
    const category = selectedProvider.serviceCategory;
    setServiceCategoryDraft(serviceCategories.includes(category) ? category : '');
    setServiceCategoryMessage('');
    setServiceCategoryError('');
    setProviderDeleteConfirmation('');
    setProviderDeleteError('');
    setProviderDeleteMessage('');
    setProviderDeleteRefreshError('');
    const verification = selectedProvider.verification;
    const selected = verification?.selectedServiceIds || [];
    setSelectedServiceIds(selected.map((id) => String(id)));
    setEvidenceType(verification?.evidenceType || 'provider_confirmation');
    setEvidenceReference(verification?.evidenceReference || '');
    setEvidenceNotes(verification?.evidenceNotes || '');
    setVerificationMessage('');
  }, [selectedProvider, serviceCategories]);

  const reloadProviders = async () => {
    const { data } = await api.get('/admin/providers');
    setProviders(Array.isArray(data.providers) ? data.providers : []);
  };

  const saveProviderServiceCategory = async () => {
    if (!selectedProvider?.userId?._id) {
      setServiceCategoryError('This provider record is missing its original account ID.');
      return;
    }
    if (!serviceCategories.includes(serviceCategoryDraft)) {
      setServiceCategoryError('Select a supported service category.');
      return;
    }

    setServiceCategorySaving(true);
    setServiceCategoryMessage('');
    setServiceCategoryError('');
    try {
      await api.patch(`/admin/providers/${selectedProvider.userId._id}/service-category`, {
        serviceCategory: serviceCategoryDraft,
      });
      setServiceCategoryMessage('Service category saved. Provider approval and account status were not changed.');
      try {
        await reloadProviders();
      } catch (requestError) {
        setServiceCategoryError(requestError.response?.data?.message || 'Category was saved, but the provider list could not be refreshed.');
      }
    } catch (requestError) {
      setServiceCategoryError(requestError.response?.data?.message || 'Unable to save this provider service category.');
    } finally {
      setServiceCategorySaving(false);
    }
  };

  const deleteSelectedProvider = async () => {
    const providerUserId = selectedProvider?.userId?._id;
    if (!providerUserId) {
      setProviderDeleteError('This provider record is missing its original account ID.');
      return;
    }
    if (providerDeleteConfirmation !== selectedProvider.userId.name) {
      setProviderDeleteError('Type the provider name exactly to confirm deletion.');
      return;
    }

    setProviderDeleting(true);
    setProviderDeleteMessage('');
    setProviderDeleteError('');
    setProviderDeleteRefreshError('');
    try {
      const { data } = await api.delete(`/admin/providers/${providerUserId}`, {
        data: { confirmation: providerDeleteConfirmation },
      });
      if (
        data.success !== true ||
        data.verification?.selectedProviderExists !== false ||
        data.verification?.linkedServicesRemaining !== 0 ||
        data.verification?.auditRecorded !== true
      ) {
        throw new Error('The server did not confirm that the provider and linked services were removed.');
      }

      const providerRecordId = selectedProvider._id;
      setProviderDeleteMessage(
        `${data.message} Removed ${data.deleted?.services ?? 0} linked service(s). ${data.verification.remainingProviderCount} provider account(s) remain.`
      );
      setProviders((current) => current.filter((provider) => (
        provider._id !== providerRecordId &&
        provider.userId?._id !== providerUserId
      )));
      setSelectedProviderId('');

      const refreshFailures = [];
      try {
        await reloadProviders();
      } catch {
        refreshFailures.push('The provider list could not be refreshed. Reload the page to update it.');
      }
      if (typeof onProviderDeleted === 'function') {
        try {
          const servicesRefreshed = await onProviderDeleted();
          if (servicesRefreshed === false) {
            refreshFailures.push('The services list could not be refreshed. Retry loading services from Manage Services.');
          }
        } catch {
          refreshFailures.push('The services list could not be refreshed. Retry loading services from Manage Services.');
        }
      }
      if (refreshFailures.length) {
        setProviderDeleteRefreshError(`Deletion was verified, but ${refreshFailures.join(' ')}`);
      }
    } catch (requestError) {
      setProviderDeleteError(requestError.response?.data?.message || requestError.message || 'Provider could not be deleted.');
    } finally {
      setProviderDeleting(false);
    }
  };

  const toggleServiceSelection = (serviceId) => {
    setSelectedServiceIds((current) => (
      current.includes(serviceId)
        ? current.filter((id) => id !== serviceId)
        : [...current, serviceId]
    ));
  };

  const submitVerificationAction = async (action) => {
    if (!selectedProvider) return;
    if (!selectedProviderUserId) {
      setVerificationMessage('This provider profile is not linked to its original provider User account. Verification actions are disabled.');
      return;
    }
    if (action === 'approve' && selectedServiceIds.length === 0) {
      setVerificationMessage('Select at least one service to approve.');
      return;
    }
    if (!selectedProvider.verification && selectedServiceIds.length === 0) {
      setVerificationMessage('Select at least one service to start verification.');
      return;
    }
    if (action === 'revoke' && !selectedProvider.verification) {
      setVerificationMessage('There is no verification record to revoke.');
      return;
    }
    if (!evidenceReference.trim()) {
      setVerificationMessage('Evidence/reference is required.');
      return;
    }
    setVerificationLoading(true);
    setVerificationMessage('');
    try {
      let verification = selectedProvider.verification;
      if (!verification) {
        const { data } = await createProviderVerification(selectedProviderUserId, {
          providerProfileId: selectedProvider.providerProfileId || null,
          selectedServiceIds,
          primaryServiceId: selectedServiceIds.length === 1 ? selectedServiceIds[0] : null,
          evidenceType,
          evidenceReference,
          evidenceNotes,
        });
        verification = data.verification;
      }
      const payload = {
        revision: verification.revision,
        selectedServiceIds,
        evidenceType,
        evidenceReference,
        evidenceNotes,
      };
      if (action === 'approve') {
        await approveProviderVerification(
          selectedProviderUserId,
          verification._id,
          payload
        );
        setVerificationMessage('Provider services approved and published.');
      } else if (action === 'reject') {
        await rejectProviderVerification(
          selectedProviderUserId,
          verification._id,
          payload
        );
        setVerificationMessage('Provider services rejected and unpublished.');
      } else if (action === 'revoke') {
        await revokeProviderVerification(
          selectedProviderUserId,
          verification._id,
          payload
        );
        setVerificationMessage('Provider services revoked and unpublished.');
      }
      await reloadProviders();
    } catch (requestError) {
      setVerificationMessage(requestError.response?.data?.message || 'Verification action failed.');
    } finally {
      setVerificationLoading(false);
    }
  };

  return (
    <section aria-label="Service providers" className="space-y-5">
      {providerDeleteMessage && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-sm text-emerald-300">{providerDeleteMessage}</p>}
      {providerDeleteRefreshError && <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-950/40 p-3 text-sm text-amber-200">{providerDeleteRefreshError}</p>}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white">Service Providers</h2>
          <p className="mt-1 text-sm text-slate-400">Review providers and manage each provider’s independent work catalog and INR pricing.</p>
        </div>
        <p className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm text-slate-300">
          Total providers: <strong className="text-white">{providers.length}</strong>
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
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
        <select aria-label="Filter by legacy mapping status" value={mappingStatus} onChange={(event) => setMappingStatus(event.target.value)} className="input-field">
          <option value="">All mapping statuses</option>
          <option value="verified">Verified exact ID</option>
          <option value="ambiguous">Ambiguous exact ID</option>
          <option value="unmatched">Unmatched</option>
          <option value="manuallyApproved">Manually approved</option>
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
                  {['Provider', 'Service category', 'Phone', 'Email', 'Location', 'Experience', 'Mapping', 'Approval', 'Verification', 'Account', 'Registered', 'Details'].map((heading) => (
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
                    <td className="px-4 py-3">{displayValue(provider.manualVerificationStatus === 'approved' ? 'Manually approved' : provider.legacyMappingStatus)}</td>
                    <td className="px-4 py-3">{displayValue(provider.approvalStatus)}</td>
                    <td className="px-4 py-3">{displayStatus(provider.isVerified, 'Verified', 'Pending')}</td>
                    <td className="px-4 py-3">{displayStatus(provider.accountIsActive ?? provider.isActive, 'Active', 'Inactive')}</td>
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
            <Detail label="Account status" value={displayStatus(selectedProvider.accountIsActive ?? selectedProvider.isActive, 'Active', 'Inactive')} />
            <Detail label="Registration date" value={formatDate(selectedProvider.createdAt)} />
            <Detail label="Description" value={selectedProvider.description} />
            <Detail label="Registered service name" value={selectedProvider.userId?.serviceName} />
            <Detail label="Registered service description" value={selectedProvider.userId?.serviceDescription} />
          </dl>
          <section aria-label="Assign provider service category" className="mt-6 border-t border-slate-700 pt-5">
            <h4 className="text-sm font-bold text-white">Provider service category</h4>
            <p className="mt-1 text-xs text-slate-400">
              Choose an existing supported category. Saving updates the provider category only; approval, account status, and existing works are preserved.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="admin-provider-service-category">Supported service category</label>
              <select
                id="admin-provider-service-category"
                aria-label="Supported service category"
                value={serviceCategoryDraft}
                onChange={(event) => {
                  setServiceCategoryDraft(event.target.value);
                  setServiceCategoryMessage('');
                  setServiceCategoryError('');
                }}
                disabled={categoriesLoading || Boolean(categoriesError)}
                className="input-field min-w-0 flex-1"
              >
                <option value="">
                  {categoriesLoading ? 'Loading categories…' : 'Select a supported category'}
                </option>
                {serviceCategories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <button
                type="button"
                onClick={saveProviderServiceCategory}
                disabled={categoriesLoading || serviceCategorySaving || !serviceCategoryDraft}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {serviceCategorySaving ? 'Saving…' : 'Save category'}
              </button>
            </div>
            {categoriesError && <p role="alert" className="mt-2 text-sm text-red-300">{categoriesError}</p>}
            {serviceCategoryError && <p role="alert" className="mt-2 text-sm text-red-300">{serviceCategoryError}</p>}
            {serviceCategoryMessage && <p role="status" className="mt-2 text-sm text-emerald-300">{serviceCategoryMessage}</p>}
          </section>
          <section className="mt-6 border-t border-slate-700 pt-5">
            <h4 className="text-sm font-bold text-white">Manual service verification</h4>
            {!selectedProviderUserId && (
              <p role="alert" className="mt-2 text-sm text-red-300">
                This provider profile has no valid link to its original provider User account. Approval and publication are unavailable.
              </p>
            )}
            <p className="mt-1 text-xs text-slate-400">
              Mapping status: {displayValue(selectedProvider.legacyMappingStatus)}
              {selectedProvider.manualVerificationStatus ? ` · Manual status: ${selectedProvider.manualVerificationStatus}` : ''}
            </p>
            {selectedProvider.verification?.evidenceType && (
              <p className="mt-2 text-xs text-slate-300">
                Existing evidence: {selectedProvider.verification.evidenceType}
                {selectedProvider.verification.evidenceReferenceHash
                  ? ` · Reference hash: ${selectedProvider.verification.evidenceReferenceHash.slice(0, 12)}…`
                  : ''}
              </p>
            )}
            {selectedProvider.legacyMappingStatus === 'ambiguous' && (
              <p className="mt-2 text-xs text-amber-300">Multiple exact-ID matches exist. Select only services explicitly confirmed.</p>
            )}
            {selectedProvider.legacyMappingStatus === 'unmatched' && (
              <p className="mt-2 text-xs text-red-300">No exact-ID match. Service details remain unverified unless confirmed.</p>
            )}
            <div className="mt-4 space-y-2">
              {(selectedProvider.legacyMappingStatus === 'unmatched'
                ? (selectedProvider.manualCandidates || [])
                : (selectedProvider.exactMatches || [])
              ).map((service) => (
                <label key={service._id} className="flex items-start gap-3 rounded-lg border border-slate-700 bg-slate-900/50 p-3 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={selectedServiceIds.includes(String(service._id))}
                    onChange={() => toggleServiceSelection(String(service._id))}
                    className="mt-0.5"
                  />
                  <ServicePreview service={service} />
                  <span className="min-w-0">
                    <strong>{service.name || 'Unnamed service'}</strong>
                    <span className="block text-xs text-slate-400">{service.category || 'Category not recorded'} · {service._id}</span>
                    <span className="mt-1 block whitespace-pre-wrap text-xs text-slate-300">{service.description || 'No service description recorded.'}</span>
                    <span className="mt-1 block text-xs text-slate-400">
                      Customer price: {formatCurrency(service.basePrice)}
                      {Number(service.originalPrice) > Number(service.basePrice) && ` · Original price: ${formatCurrency(service.originalPrice)}`}
                      {service.discountPercent > 0 && ` · Discount: ${service.discountPercent}%`}
                      {` · Platform commission: ${service.commissionPercent ?? 10}%`}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {service.approvalStatus || 'Approval status not recorded'} · {service.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </span>
                </label>
              ))}
              {(!selectedProvider.exactMatches?.length && !selectedProvider.manualCandidates?.length) && (
                <p className="text-sm text-slate-400">No existing service candidates are available for this provider category.</p>
              )}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-slate-300">
                Evidence type
                <select value={evidenceType} onChange={(event) => setEvidenceType(event.target.value)} className="input-field mt-1">
                  <option value="provider_confirmation">Provider confirmation</option>
                  <option value="admin_document">Admin document</option>
                  <option value="registration_record">Registration record</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-300">
                Evidence/reference
                <input value={evidenceReference} onChange={(event) => setEvidenceReference(event.target.value)} className="input-field mt-1" maxLength={500} />
              </label>
            </div>
            <label className="mt-3 block text-xs font-bold text-slate-300">
              Evidence notes
              <textarea value={evidenceNotes} onChange={(event) => setEvidenceNotes(event.target.value)} className="input-field mt-1" rows={3} maxLength={2000} />
            </label>
            {verificationMessage && <p className="mt-3 rounded-lg bg-slate-900 p-3 text-sm text-slate-200" role="status">{verificationMessage}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={verificationLoading || !selectedProviderUserId} onClick={() => submitVerificationAction('approve')} className="rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                Approve and publish
              </button>
              <button type="button" disabled={verificationLoading || !selectedProviderUserId} onClick={() => submitVerificationAction('reject')} className="rounded-lg border border-red-400/40 px-4 py-2 text-sm font-bold text-red-300 disabled:opacity-50">
                Reject
              </button>
              <button type="button" disabled={verificationLoading || !selectedProviderUserId} onClick={() => submitVerificationAction('revoke')} className="rounded-lg border border-amber-400/40 px-4 py-2 text-sm font-bold text-amber-300 disabled:opacity-50">
                Revoke
              </button>
            </div>
          </section>
          {selectedProvider.userId?._id && (
            <div className="mt-6 border-t border-slate-700 pt-5">
              <ProviderWorksManager
                key={`${selectedProvider.userId._id}-${selectedProvider.serviceCategory || ''}`}
                mode="admin"
                providerUserId={String(selectedProvider.userId._id)}
                providerName={selectedProvider.userId.name}
              />
            </div>
          )}
          <section aria-label="Delete provider account" className="mt-6 border-t border-red-900/60 pt-5">
            <h4 className="text-sm font-bold text-red-300">Delete provider account</h4>
            <p className="mt-1 text-xs text-slate-400">
              This permanently removes this provider account, unpriced linked services, linked uploads and related provider-only records. Deletion is blocked when price/discount or booking history must be preserved.
            </p>
            <label className="mt-3 block text-xs font-semibold text-slate-300">
              Type <span className="font-bold text-white">{selectedProvider.userId?.name}</span> to confirm
              <input
                aria-label="Type provider name to confirm deletion"
                value={providerDeleteConfirmation}
                onChange={(event) => {
                  setProviderDeleteConfirmation(event.target.value);
                  setProviderDeleteError('');
                }}
                autoComplete="off"
                className="input-field mt-1"
              />
            </label>
            {providerDeleteError && <p role="alert" className="mt-2 text-sm text-red-300">{providerDeleteError}</p>}
            <button
              type="button"
              onClick={deleteSelectedProvider}
              disabled={providerDeleting || providerDeleteConfirmation !== selectedProvider.userId?.name}
              className="mt-3 rounded-lg border border-red-500/50 bg-red-950/50 px-4 py-2 text-sm font-bold text-red-200 hover:bg-red-900/60 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {providerDeleting ? 'Deleting and verifying…' : 'Delete provider and unpriced services'}
            </button>
          </section>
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
