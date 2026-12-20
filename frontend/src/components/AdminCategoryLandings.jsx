import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import api from '../services/api';
import { categoryImageUrl } from '../services/categoryLandingApi';

const EMPTY_PAGE = {
  name: '', slug: '', description: '', heroTitle: '', heroDescription: '',
  bannerImage: '', icon: '', displayOrder: 0, published: false,
};
const EMPTY_SERVICE = {
  name: '', description: '', serviceCategory: 'Other', gender: 'all',
  price: '', image: '', displayOrder: 0, isActive: true,
};
const fieldClass = 'input-field';

export default function AdminCategoryLandings() {
  const [categories, setCategories] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [pageForm, setPageForm] = useState(EMPTY_PAGE);
  const [serviceForm, setServiceForm] = useState(EMPTY_SERVICE);
  const [heroPreview, setHeroPreview] = useState('');
  const [servicePreview, setServicePreview] = useState('');
  const [adminImageUrls, setAdminImageUrls] = useState({});
  const [editingServiceId, setEditingServiceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingPage, setSavingPage] = useState(false);
  const [savingService, setSavingService] = useState(false);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCategories = useCallback(async (preferredId) => {
    const { data } = await api.get('/category-landings/admin/all');
    const rows = data.categories || [];
    setCategories(rows);
    setSelectedId((current) => {
      if (preferredId && rows.some((item) => item._id === preferredId)) return preferredId;
      if (current && rows.some((item) => item._id === current)) return current;
      return '';
    });
    return rows;
  }, []);

  useEffect(() => {
    let active = true;
    api.get('/category-landings/admin/all')
      .then(({ data }) => { if (active) setCategories(data.categories || []); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Unable to load category landing pages.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const selectedCategory = useMemo(
    () => categories.find((category) => category._id === selectedId) || null,
    [categories, selectedId]
  );

  useEffect(() => {
    setPageForm(selectedCategory ? {
      name: selectedCategory.name || '',
      slug: selectedCategory.slug || '',
      description: selectedCategory.description || '',
      heroTitle: selectedCategory.heroTitle || '',
      heroDescription: selectedCategory.heroDescription || '',
      bannerImage: selectedCategory.bannerImage || '',
      icon: selectedCategory.icon || '',
      displayOrder: selectedCategory.displayOrder || 0,
      published: selectedCategory.published === true,
    } : EMPTY_PAGE);
    setHeroPreview('');
    setServiceForm(EMPTY_SERVICE);
    setServicePreview('');
    setEditingServiceId('');
  }, [selectedCategory]);

  useEffect(() => {
    if (!selectedCategory) {
      setAdminImageUrls({});
      return undefined;
    }
    let active = true;
    const urls = [...new Set([
      selectedCategory.bannerImage,
      ...(selectedCategory.services || []).map((service) => service.image),
    ].filter((url) => url && /^\/api\/category-landings\/media\/[a-f\d]{24}$/i.test(url)))];
    Promise.all(urls.map(async (url) => {
      const mediaId = url.split('/').pop();
      const { data } = await api.get(`/category-landings/admin/media/${mediaId}`);
      return [url, data.url];
    })).then((entries) => {
      if (active) setAdminImageUrls(Object.fromEntries(entries));
    }).catch((requestError) => {
      if (active) setError(requestError.response?.data?.message || 'Unable to load private image previews.');
    });
    return () => { active = false; };
  }, [selectedCategory]);

  useEffect(() => () => {
    if (heroPreview.startsWith('blob:')) URL.revokeObjectURL(heroPreview);
  }, [heroPreview]);

  useEffect(() => () => {
    if (servicePreview.startsWith('blob:')) URL.revokeObjectURL(servicePreview);
  }, [servicePreview]);

  const savePage = async (event) => {
    event.preventDefault();
    setSavingPage(true);
    setError('');
    setNotice('');
    try {
      const { data } = selectedId
        ? await api.put(`/category-landings/admin/${selectedId}`, pageForm)
        : await api.post('/category-landings/admin', pageForm);
      setHeroPreview('');
      setSelectedId(data.category._id);
      await loadCategories(data.category._id);
      setNotice('Category landing page saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save the category landing page.');
    } finally {
      setSavingPage(false);
    }
  };

  const uploadImage = async (event, purpose) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(purpose);
    setError('');
    const body = new FormData();
    body.append('image', file);
    body.append('purpose', purpose);
    try {
      const { data } = await api.post('/category-landings/admin/media', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (purpose === 'hero') setPageForm((current) => ({ ...current, bannerImage: data.url }));
      else setServiceForm((current) => ({ ...current, image: data.url }));
      if (purpose === 'hero') setHeroPreview(URL.createObjectURL(file));
      else setServicePreview(URL.createObjectURL(file));
      setNotice('Image uploaded. Save the page or service to publish this image.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to upload the image.');
    } finally {
      setUploading('');
    }
  };

  const saveService = async (event) => {
    event.preventDefault();
    if (!selectedId) {
      setError('Save the category page before adding showcase services.');
      return;
    }
    setSavingService(true);
    setError('');
    setNotice('');
    try {
      const payload = { ...serviceForm, price: Number(serviceForm.price) };
      if (editingServiceId) {
        await api.put(`/category-landings/admin/services/${editingServiceId}`, payload);
      } else {
        await api.post(`/category-landings/admin/${selectedId}/services`, payload);
      }
      await loadCategories(selectedId);
      setServiceForm(EMPTY_SERVICE);
      setServicePreview('');
      setEditingServiceId('');
      setNotice('Showcase service saved.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save the showcase service.');
    } finally {
      setSavingService(false);
    }
  };

  const editService = (service) => {
    setEditingServiceId(service._id);
    setServiceForm({
      name: service.name || '',
      description: service.description || '',
      serviceCategory: service.serviceCategory || 'Other',
      gender: service.gender || 'all',
      price: String(service.price ?? ''),
      image: service.image || '',
      displayOrder: service.displayOrder || 0,
      isActive: service.isActive !== false,
    });
    setServicePreview('');
    setNotice('');
    setError('');
  };

  const deleteService = async (service) => {
    if (!window.confirm(`Delete the showcase service "${service.name}"? This will not affect provider records.`)) return;
    setError('');
    setNotice('');
    try {
      await api.delete(`/category-landings/admin/services/${service._id}`);
      await loadCategories(selectedId);
      setNotice('Showcase service deleted. Existing provider records were not changed.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to delete the showcase service.');
    }
  };

  const services = selectedCategory?.services || [];

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-white">Category landing pages</h2>
        <p className="mt-1 text-sm text-slate-400">Manage showcase content separately from provider listings and registered providers.</p>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

      <div className="grid gap-6 xl:grid-cols-[minmax(230px,0.65fr)_minmax(0,1.7fr)]">
        <aside className="rounded-2xl border border-slate-700 bg-slate-800 p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold text-white">Landing pages</h3>
            <button type="button" onClick={() => { setSelectedId(''); setError(''); setNotice(''); }} className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400">
              <Plus className="h-4 w-4" /> New
            </button>
          </div>
          {loading ? <p role="status" className="py-6 text-sm text-slate-400">Loading pages…</p> : (
            <ul className="mt-4 space-y-2">
              {categories.map((category) => (
                <li key={category._id}>
                  <button type="button" onClick={() => { setSelectedId(category._id); setError(''); setNotice(''); }} className={`w-full rounded-xl border px-3 py-3 text-left transition ${selectedId === category._id ? 'border-amber-400 bg-slate-700 text-white' : 'border-slate-700 text-slate-300 hover:bg-slate-700'}`}>
                    <span className="block font-bold">{category.name}</span>
                    <span className="mt-1 block text-xs text-slate-400">{category.published ? 'Published' : 'Draft'} · {(category.services || []).length} services</span>
                  </button>
                </li>
              ))}
              {!categories.length && <li className="py-3 text-sm text-slate-400">No landing pages yet.</li>}
            </ul>
          )}
        </aside>

        <div className="space-y-6">
          <form onSubmit={savePage} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h3 className="text-lg font-extrabold text-slate-900">{selectedId ? 'Edit category page' : 'Create category page'}</h3><p className="mt-1 text-xs text-slate-500">A draft stays hidden from public category pages until published.</p></div>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-700"><input type="checkbox" checked={pageForm.published} onChange={(event) => setPageForm({ ...pageForm, published: event.target.checked })} /> Published</label>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">Category name
                <input value={pageForm.name} onChange={(event) => setPageForm({ ...pageForm, name: event.target.value })} className={`${fieldClass} mt-1`} maxLength={100} required />
              </label>
              <label className="text-sm font-semibold text-slate-700">URL slug
                <input value={pageForm.slug} onChange={(event) => setPageForm({ ...pageForm, slug: event.target.value })} className={`${fieldClass} mt-1`} placeholder="beauty-parlour (auto from name when blank)" maxLength={120} />
              </label>
              <label className="text-sm font-semibold text-slate-700 md:col-span-2">Category description
                <textarea value={pageForm.description} onChange={(event) => setPageForm({ ...pageForm, description: event.target.value })} className={`${fieldClass} mt-1`} rows={3} maxLength={2000} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Hero title
                <input value={pageForm.heroTitle} onChange={(event) => setPageForm({ ...pageForm, heroTitle: event.target.value })} className={`${fieldClass} mt-1`} maxLength={140} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Category icon
                <select value={pageForm.icon} onChange={(event) => setPageForm({ ...pageForm, icon: event.target.value })} className={`${fieldClass} mt-1`}>
                  <option value="">Default sparkles</option>
                  <option value="scissors">Scissors</option><option value="sparkles">Sparkles</option><option value="flower">Flower</option><option value="health">Health</option><option value="home">Home</option><option value="repair">Repair</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700 md:col-span-2">Hero description
                <textarea value={pageForm.heroDescription} onChange={(event) => setPageForm({ ...pageForm, heroDescription: event.target.value })} className={`${fieldClass} mt-1`} rows={2} maxLength={500} />
              </label>
              <label className="text-sm font-semibold text-slate-700">Display order
                <input type="number" min="0" step="1" value={pageForm.displayOrder} onChange={(event) => setPageForm({ ...pageForm, displayOrder: Number(event.target.value) })} className={`${fieldClass} mt-1`} />
              </label>
              <div>
                <label className="text-sm font-semibold text-slate-700">Hero banner image</label>
                <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(event) => uploadImage(event, 'hero')} className={`${fieldClass} mt-1`} />
                <p className="mt-1 text-xs text-slate-500">JPEG, PNG, WebP, GIF or AVIF; maximum 5 MB.</p>
              </div>
            </div>
            {pageForm.bannerImage && <img src={heroPreview || adminImageUrls[pageForm.bannerImage] || categoryImageUrl(pageForm.bannerImage)} alt="Category hero preview" className="mt-4 h-36 w-full rounded-xl object-cover sm:w-80" />}
            <button type="submit" disabled={savingPage || Boolean(uploading)} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white hover:bg-blue-950 disabled:opacity-50">
              <Save className="h-4 w-4" /> {savingPage ? 'Saving…' : 'Save category page'}
            </button>
          </form>

          {selectedCategory && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="text-lg font-extrabold text-slate-900">Showcase services</h3><p className="mt-1 text-xs text-slate-500">These records are stored separately and do not create or alter service-provider listings.</p></div>
                {editingServiceId && <button type="button" onClick={() => { setEditingServiceId(''); setServiceForm(EMPTY_SERVICE); setServicePreview(''); }} className="inline-flex items-center gap-1 text-sm font-bold text-slate-600"><X className="h-4 w-4" /> Cancel edit</button>}
              </div>
              <form onSubmit={saveService} className="mt-5 rounded-xl bg-slate-50 p-4">
                <h4 className="font-bold text-slate-900">{editingServiceId ? 'Edit service' : 'Add service'}</h4>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">Service title
                    <input value={serviceForm.name} onChange={(event) => setServiceForm({ ...serviceForm, name: event.target.value })} className={`${fieldClass} mt-1`} maxLength={120} required />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Service filter/category
                    <input value={serviceForm.serviceCategory} onChange={(event) => setServiceForm({ ...serviceForm, serviceCategory: event.target.value })} className={`${fieldClass} mt-1`} maxLength={80} />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Section
                    <select value={serviceForm.gender} onChange={(event) => setServiceForm({ ...serviceForm, gender: event.target.value })} className={`${fieldClass} mt-1`}>
                      <option value="boys">Boys Services</option><option value="girls">Girls Services</option><option value="all">All / Unisex</option>
                    </select>
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Price (₹)
                    <input type="number" min="0" max="10000000" step="0.01" value={serviceForm.price} onChange={(event) => setServiceForm({ ...serviceForm, price: event.target.value })} className={`${fieldClass} mt-1`} required />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">Display order
                    <input type="number" min="0" step="1" value={serviceForm.displayOrder} onChange={(event) => setServiceForm({ ...serviceForm, displayOrder: Number(event.target.value) })} className={`${fieldClass} mt-1`} />
                  </label>
                  <label className="flex items-center gap-2 self-end pb-3 text-sm font-semibold text-slate-700"><input type="checkbox" checked={serviceForm.isActive} onChange={(event) => setServiceForm({ ...serviceForm, isActive: event.target.checked })} /> Active / visible</label>
                  <label className="text-sm font-semibold text-slate-700 md:col-span-2">Full description
                    <textarea value={serviceForm.description} onChange={(event) => setServiceForm({ ...serviceForm, description: event.target.value })} className={`${fieldClass} mt-1`} rows={3} maxLength={4000} />
                  </label>
                  <div className="md:col-span-2">
                    <label className="text-sm font-semibold text-slate-700">Service image</label>
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={(event) => uploadImage(event, 'service')} className={`${fieldClass} mt-1`} />
                  </div>
                </div>
                {serviceForm.image && <img src={servicePreview || adminImageUrls[serviceForm.image] || categoryImageUrl(serviceForm.image)} alt="Service preview" className="mt-4 h-32 w-48 rounded-xl object-cover" />}
                <button type="submit" disabled={savingService || Boolean(uploading)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white hover:bg-blue-950 disabled:opacity-50">
                  <Save className="h-4 w-4" /> {savingService ? 'Saving…' : editingServiceId ? 'Save service' : 'Add service'}
                </button>
              </form>

              <div className="mt-5 space-y-3">
                {services.length ? services.map((service) => (
                  <article key={service._id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
                    {service.image && <img src={adminImageUrls[service.image] || categoryImageUrl(service.image)} alt="" className="h-16 w-20 rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><h4 className="font-bold text-slate-900">{service.name}</h4><span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold capitalize text-blue-800">{service.gender}</span><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${service.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{service.isActive ? 'Active' : 'Inactive'}</span></div>
                      <p className="mt-1 text-sm text-slate-600">{service.serviceCategory} · ₹{Number(service.price).toLocaleString('en-IN')} · Order {service.displayOrder}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => editService(service)} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                      <button type="button" onClick={() => deleteService(service)} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                    </div>
                  </article>
                )) : <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">No showcase services yet. Add a service above.</p>}
              </div>
            </div>
          )}
        </div>
      </div>
      {uploading && <p role="status" className="text-sm font-semibold text-slate-300">Uploading {uploading} image…</p>}
    </section>
  );
}
