import React, { useEffect, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import api from '../services/api';
import { API_URL } from '../services/apiConfig';

const absoluteMediaUrl = (url) => {
  if (!url?.startsWith('/')) return url;
  return `${API_URL.replace(/\/api\/?$/, '')}${url}`;
};

export default function AdminMediaManager() {
  const [media, setMedia] = useState([]);
  const [services, setServices] = useState([]);
  const [kind, setKind] = useState('promo');
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [consent, setConsent] = useState(false);
  const [serviceId, setServiceId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');

  const load = async () => {
    const [{ data }, servicesResponse] = await Promise.all([
      api.get('/media/admin'),
      api.get('/admin/services'),
    ]);
    setMedia(data.media || []);
    setServices(servicesResponse.data.services || []);
  };

  useEffect(() => { load().catch(() => setError('Unable to load media.')); }, []);

  useEffect(() => {
    if (!file || kind !== 'service-image') {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, kind]);

  const upload = async (event) => {
    event.preventDefault();
    if (!file) return;
    if (kind === 'service-image' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, JPEG, PNG, or WebP service image.');
      return;
    }
    if (kind === 'service-image' && file.size > 5 * 1024 * 1024) {
      setError('Service images must be 5 MB or smaller.');
      return;
    }
    if (kind === 'customer-review' && (!consent || !customerName.trim())) {
      setError('Customer name and consent are required for review videos.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    const form = new FormData();
    form.append('file', file);
    form.append('title', title);
    form.append('customerName', customerName);
    form.append('consentConfirmed', consent ? 'true' : 'false');
    if (serviceId) form.append('serviceId', serviceId);
    try {
      const { data } = await api.post(`/media/admin/upload/${kind}`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setNotice(data.cleanupWarning || (kind === 'service-image' ? 'Image uploaded and saved to the selected service.' : 'Media uploaded.'));
      setFile(null);
      setTitle('');
      setCustomerName('');
      setConsent(false);
      setServiceId('');
      await load();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to upload media.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    if (!window.confirm('Delete this media item?')) return;
    setError('');
    setNotice('');
    try {
      let successMessage;
      if (item.kind === 'service-image' && item.serviceId) {
        const { data } = await api.delete(`/media/admin/services/${item.serviceId}/image`);
        successMessage = data.message;
      } else {
        const { data } = await api.delete(`/media/admin/${item._id}`);
        successMessage = data.message;
      }
      await load();
      setNotice(successMessage || (item.kind === 'service-image' ? 'Service image removed.' : 'Media item deleted.'));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to delete media.');
    }
  };

  const togglePublished = async (item) => {
    await api.patch(`/media/admin/${item._id}`, { published: !item.published });
    await load();
  };

  const kinds = {
    promo: 'Promotional videos',
    'customer-review': 'Customer review videos',
    'service-image': 'Service images',
  };

  return (
    <div className="space-y-6">
      <form onSubmit={upload} className="card-shadow p-6">
        <h2 className="text-xl font-bold text-slate-900">Upload media</h2>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">Media type</label>
            <select value={kind} onChange={(event) => setKind(event.target.value)} className="input-field">
              {Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">File (MP4 or image)</label>
            <input type="file" accept={kind === 'service-image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4'} onChange={(event) => setFile(event.target.files?.[0] || null)} className="input-field" required />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">Title</label>
            <input value={title} onChange={(event) => setTitle(event.target.value)} className="input-field" maxLength={160} />
          </div>
          {kind === 'customer-review' && (
            <>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">Customer name</label>
                <input value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="input-field" maxLength={120} />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                I confirm this customer consented to public publication.
              </label>
            </>
          )}
          {kind === 'service-image' && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">Linked service</label>
              <select value={serviceId} onChange={(event) => setServiceId(event.target.value)} className="input-field" required>
                <option value="">Select a service</option>
                {services.map((service) => <option key={service._id} value={service._id}>{service.name}</option>)}
              </select>
            </div>
          )}
        </div>
        {previewUrl && <img src={previewUrl} alt="Service image preview" className="mt-4 h-40 w-full rounded-xl object-cover sm:w-72" />}
        <button type="submit" disabled={saving} className="btn-primary mt-5 flex items-center gap-2">
          <Upload className="h-4 w-4" /> {saving ? 'Uploading...' : 'Upload'}
        </button>
      </form>

      <div className="grid gap-4 md:grid-cols-2">
        {media.map((item) => (
          <article key={item._id} className="card-shadow overflow-hidden">
            {item.mimeType?.startsWith('video/') ? (
              <video src={absoluteMediaUrl(item.url)} controls className="h-48 w-full object-cover" />
            ) : (
              <img src={absoluteMediaUrl(item.url)} alt={item.title || 'Service media'} className="h-48 w-full object-cover" />
            )}
            <div className="p-4">
              <p className="text-xs font-bold uppercase text-blue-700">{item.kind}</p>
              <p className="mt-1 font-bold text-slate-900">{item.title || item.customerName || 'Untitled media'}</p>
              <div className="mt-4 flex gap-2">
                {item.kind !== 'service-image' && (
                  <button type="button" onClick={() => togglePublished(item)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">
                    {item.published ? 'Unpublish' : 'Publish'}
                  </button>
                )}
                <button type="button" onClick={() => remove(item)} className="ml-auto flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
