import { useCallback, useEffect, useState } from 'react';
import { Loader2, Pencil, Plus, X } from 'lucide-react';
import api from '../services/api';
import { API_URL } from '../services/apiConfig';

const absoluteMediaUrl = (url) => !url?.startsWith('/')
  ? url
  : `${API_URL.replace(/\/api\/?$/, '')}${url}`;

const EMPTY_FORM = {
  name: '',
  category: '',
  description: '',
  basePrice: '',
  originalPrice: '',
  discountPercent: 0,
  priceType: 'Starting',
  inspectionCharge: 0,
  durationMinutes: 60,
  image: '',
  estimatedTime: '',
  serviceLocation: '',
};

const getErrorMessage = (error, fallback) => error.response?.data?.message || fallback;

export default function ProviderServicesPanel({ account }) {
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [busyServiceId, setBusyServiceId] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/services/provider');
      setServices(Array.isArray(data.services) ? data.services : []);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your services could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/services/categories')
      .then(({ data }) => { if (active && Array.isArray(data.categories)) setCategories(data.categories); })
      .catch((requestError) => {
        if (active) setError(getErrorMessage(requestError, 'Service categories could not be loaded.'));
      });
    loadServices();
    return () => { active = false; };
  }, [loadServices]);

  const startCreate = () => {
    setFormOpen(true);
    setEditingId('');
    setForm({ ...EMPTY_FORM, category: account?.serviceCategory || categories[0] || '' });
    setError('');
    setNotice('');
  };

  const startEdit = (service) => {
    setFormOpen(true);
    setEditingId(service._id);
    setForm({
      name: service.name || '',
      category: service.category || '',
      description: service.description || '',
      basePrice: service.basePrice ?? '',
      originalPrice: service.originalPrice ?? '',
      discountPercent: service.discountPercent ?? 0,
      priceType: service.priceType || 'Starting',
      inspectionCharge: service.inspectionCharge ?? 0,
      durationMinutes: service.durationMinutes || 60,
      image: service.image || '',
      estimatedTime: service.estimatedTime || '',
      serviceLocation: service.serviceLocation || '',
    });
    setError('');
    setNotice('');
  };

  const saveService = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      if (editingId) {
        await api.put(`/services/provider/${editingId}`, form);
        setNotice('Service updated and submitted for admin approval.');
      } else {
        await api.post('/services', form);
        setNotice('Service submitted for admin approval.');
      }
      setFormOpen(false);
      setEditingId('');
      setForm(EMPTY_FORM);
      await loadServices();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Your service could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const uploadServiceImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !editingId) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Service images must be 5 MB or smaller.');
      event.target.value = '';
      return;
    }
    setImageBusy(true);
    setError('');
    setNotice('');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await api.post(`/media/provider/services/${editingId}/image`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm((current) => ({ ...current, image: data.image }));
      setNotice('Image uploaded. This service is pending admin review.');
      await loadServices();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Service image could not be uploaded.'));
    } finally {
      setImageBusy(false);
      event.target.value = '';
    }
  };

  const deleteServiceImage = async () => {
    if (!editingId) return;
    setImageBusy(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.delete(`/media/provider/services/${editingId}/image`);
      setForm((current) => ({ ...current, image: '' }));
      setNotice(data.message);
      await loadServices();
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Service image could not be deleted.'));
    } finally {
      setImageBusy(false);
    }
  };

  const toggleService = async (service) => {
    setBusyServiceId(service._id);
    setError('');
    setNotice('');
    try {
      const { data } = await api.patch(`/services/provider/${service._id}/status`, {
        isActive: !service.isActive,
      });
      setServices((current) => current.map((item) => item._id === service._id ? data.service : item));
      setNotice(data.message);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Service status could not be updated.'));
    } finally {
      setBusyServiceId('');
    }
  };

  return (
    <section aria-label="My services" className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">My services</h2>
          <p className="mt-1 text-sm text-slate-500">Service changes are reviewed by One Call Service before publication.</p>
        </div>
        <button type="button" onClick={startCreate} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white hover:bg-blue-800">
          <Plus className="h-4 w-4" /> Add service
        </button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && !loading && <button type="button" onClick={loadServices} className="mb-4 text-sm font-bold text-blue-700 underline">Retry loading services</button>}

      {formOpen ? (
        <form onSubmit={saveService} className="mb-6 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Service name
            <input required maxLength={120} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} className="input-field mt-1" />
          </label>
          <label className="text-sm font-semibold text-slate-700">Category
            <select required value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} className="input-field mt-1">
              <option value="">Select category</option>
              {categories.map((category) => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Description
            <textarea maxLength={9000} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="input-field mt-1" rows={3} />
          </label>
          <label className="text-sm font-semibold text-slate-700">Starting price (₹)
            <input type="number" min="0" step="0.01" required value={form.basePrice} onChange={(event) => setForm((current) => ({ ...current, basePrice: event.target.value }))} className="input-field mt-1" />
          </label>
          <label className="text-sm font-semibold text-slate-700">Original price (₹)
            <input type="number" min="0" step="0.01" value={form.originalPrice} onChange={(event) => setForm((current) => ({ ...current, originalPrice: event.target.value }))} className="input-field mt-1" />
          </label>
          <label className="text-sm font-semibold text-slate-700">Price type
            <select value={form.priceType} onChange={(event) => setForm((current) => ({ ...current, priceType: event.target.value }))} className="input-field mt-1">
              <option value="Fixed">Fixed</option><option value="Starting">Starting</option><option value="Inspection">Inspection</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">Inspection charge (₹)
            <input type="number" min="0" step="0.01" value={form.inspectionCharge} onChange={(event) => setForm((current) => ({ ...current, inspectionCharge: event.target.value }))} className="input-field mt-1" />
          </label>
          <label className="text-sm font-semibold text-slate-700">Duration (minutes)
            <input type="number" min="15" max="480" step="1" value={form.durationMinutes} onChange={(event) => setForm((current) => ({ ...current, durationMinutes: event.target.value }))} className="input-field mt-1" />
          </label>
          <label className="text-sm font-semibold text-slate-700">Service area
            <input maxLength={160} value={form.serviceLocation} onChange={(event) => setForm((current) => ({ ...current, serviceLocation: event.target.value }))} className="input-field mt-1" />
          </label>
          <div className="text-sm font-semibold text-slate-700 sm:col-span-2">
            <label>
              Service image
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={uploadServiceImage} disabled={!editingId || imageBusy} className="input-field mt-1" />
            </label>
            {editingId
              ? <p className="mt-1 text-xs font-normal text-slate-500">Upload or replace this service’s image (5 MB maximum). Image changes require admin review.</p>
              : <p className="mt-1 text-xs font-normal text-slate-500">Save the service first, then edit it to upload an image.</p>}
            {form.image && (
              <div className="mt-3 flex items-center gap-3">
                <img src={absoluteMediaUrl(form.image)} alt={`${form.name || 'Service'} preview`} className="h-20 w-28 rounded-lg object-cover" />
                <button type="button" onClick={deleteServiceImage} disabled={!editingId || imageBusy} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">
                  {imageBusy ? 'Updating...' : 'Delete image'}
                </button>
              </div>
            )}
          </div>
          <label className="text-sm font-semibold text-slate-700">Estimated time
            <input maxLength={120} value={form.estimatedTime} onChange={(event) => setForm((current) => ({ ...current, estimatedTime: event.target.value }))} className="input-field mt-1" />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Submit for approval'}
            </button>
            <button type="button" onClick={() => { setFormOpen(false); setEditingId(''); setForm(EMPTY_FORM); }} disabled={saving} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">
              <X className="h-4 w-4" /> Cancel
            </button>
          </div>
        </form>
      ) : null}

      {loading ? (
        <p role="status" className="py-5 text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading your services...</p>
      ) : services.length ? (
        <div className="space-y-3">
          {services.map((service) => {
            const approved = (service.approvalStatus || 'Approved') === 'Approved';
            const busy = busyServiceId === service._id;
            return (
              <article key={service._id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">{service.name}</h3>
                  <p className="text-sm text-slate-600">{service.category} · ₹{service.basePrice} · {service.approvalStatus || 'Approved'} · {service.isActive ? 'Active' : 'Inactive'}</p>
                  {service.rejectionReason && <p className="mt-1 text-xs text-red-700">Review note: {service.rejectionReason}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => startEdit(service)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                  {approved && service.moderationStatus !== 'Suspended' && (
                    <button type="button" onClick={() => toggleService(service)} disabled={busy || (account?.approvalStatus !== 'Approved' && !service.isActive)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">
                      {busy ? 'Updating...' : service.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">You have not submitted any services yet.</p>
      )}
    </section>
  );
}
