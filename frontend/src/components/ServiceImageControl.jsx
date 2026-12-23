import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2, Upload, X } from 'lucide-react';
import api from '../services/api';
import { categoryImageUrl } from '../services/categoryLandingApi';

const SERVICE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const imagePathFor = (mode, serviceId) => (
  mode === 'admin'
    ? `/media/admin/services/${serviceId}/image`
    : `/media/provider/services/${serviceId}/image`
);

export default function ServiceImageControl({
  service,
  mode = 'provider',
  onUpdated,
  compact = false,
}) {
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const previewRef = useRef('');
  const imageUrl = categoryImageUrl(service.image);
  const visibleUrl = previewUrl || imageUrl;

  useEffect(() => { setImageFailed(false); }, [visibleUrl]);

  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  const clearDraft = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = '';
    setFile(null);
    setPreviewUrl('');
  };

  const selectImage = (event) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    setError('');
    setNotice('');
    if (!selected) return;
    if (!SERVICE_IMAGE_TYPES.has(selected.type)) {
      setError('Choose a JPG, JPEG, PNG, or WebP image.');
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError('Service images must be 5 MB or smaller.');
      return;
    }
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = URL.createObjectURL(selected);
    setPreviewUrl(previewRef.current);
    setFile(selected);
  };

  const uploadImage = async () => {
    if (!service._id || !file) return;
    setBusy(true);
    setError('');
    setNotice('');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await api.post(imagePathFor(mode, service._id), formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onUpdated?.(data.service);
      clearDraft();
      setNotice(data.cleanupWarning || (mode === 'provider'
        ? 'Image saved. Service changes are pending admin review.'
        : 'Image saved.'));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Service image could not be uploaded.');
    } finally {
      setBusy(false);
    }
  };

  const removeImage = async () => {
    if (!service._id || !service.image) return;
    if (!window.confirm(`Remove the image for "${service.name}"?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.delete(imagePathFor(mode, service._id));
      onUpdated?.(data.service);
      clearDraft();
      setNotice(data.cleanupWarning || data.message || 'Image removed.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Service image could not be removed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex min-w-0 items-center gap-3 ${compact ? 'flex-wrap' : 'flex-col items-start sm:flex-row sm:items-center'}`}>
      <div className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-400 ${compact ? 'h-14 w-20' : 'h-24 w-32'}`}>
        {visibleUrl && !imageFailed
          ? <img src={visibleUrl} alt={`${service.name || 'Service'} preview`} onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
          : <ImageIcon size={compact ? 20 : 28} aria-label="No service image" />}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {service._id ? (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50">
            <Upload className="h-3.5 w-3.5" />
            {file ? 'Choose another' : service.image ? 'Change / Replace' : 'Upload image'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={selectImage}
              disabled={busy}
              className="sr-only"
            />
          </label>
        ) : (
          <span className="text-xs text-slate-500">Save the service before uploading an image.</span>
        )}
        {file && (
          <>
            <button type="button" onClick={uploadImage} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {busy ? 'Saving…' : 'Save image'}
            </button>
            <button type="button" onClick={clearDraft} disabled={busy} aria-label="Cancel image change" className="rounded-lg border border-slate-300 p-2 text-slate-600 disabled:opacity-50">
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        {!file && service.image && (
          <button type="button" onClick={removeImage} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-50">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Remove image
          </button>
        )}
        {error && <p role="alert" className="basis-full text-xs text-red-700">{error}</p>}
        {notice && <p role="status" className="basis-full text-xs text-emerald-700">{notice}</p>}
        {!compact && <p className="basis-full text-xs text-slate-500">JPG, JPEG, PNG, or WebP · up to 5 MB</p>}
      </div>
    </div>
  );
}
