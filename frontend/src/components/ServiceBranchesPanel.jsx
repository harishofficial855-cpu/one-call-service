import React, { useEffect, useState } from 'react';
import { MapPin, Pencil, Plus, X } from 'lucide-react';
import api from '../services/api';

const EMPTY_FORM = {
  name: '',
  area: '',
  address: '',
  city: '',
  state: '',
  pincode: '',
  latitude: '',
  longitude: '',
};

const normalizeBranch = (branch) => ({
  ...branch,
  id: branch.id || branch._id,
  area: branch.area || branch.locality || branch.name,
});

export default function ServiceBranchesPanel() {
  const [branches, setBranches] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/locations')
      .then(({ data }) => {
        if (active) setBranches((data.locations || []).map(normalizeBranch));
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load service areas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const openNewBranch = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError('');
    setNotice('');
    setFormOpen(true);
  };

  const editBranch = (branch) => {
    setForm({
      name: branch.name || '',
      area: branch.area || '',
      address: branch.address || '',
      city: branch.city || '',
      state: branch.state || '',
      pincode: branch.pincode || '',
      latitude: branch.latitude ?? '',
      longitude: branch.longitude ?? '',
    });
    setEditingId(branch.id);
    setError('');
    setNotice('');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const saveBranch = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const hasLatitude = String(form.latitude).trim() !== '';
    const hasLongitude = String(form.longitude).trim() !== '';
    if (hasLatitude !== hasLongitude) {
      setError('Enter both coordinates, or leave both coordinate fields blank.');
      setSaving(false);
      return;
    }

    const payload = {
      name: form.name.trim(),
      area: form.area.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      ...(hasLatitude ? {
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      } : {}),
    };

    try {
      const { data } = editingId
        ? await api.put(`/locations/${editingId}`, payload)
        : await api.post('/locations', payload);
      const savedBranch = normalizeBranch(data.location);
      setBranches((current) => editingId
        ? current.map((branch) => branch.id === editingId ? savedBranch : branch)
        : [...current, savedBranch].sort((a, b) => a.name.localeCompare(b.name)));
      closeForm();
      setNotice(editingId ? 'Service area updated.' : 'Service area added.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to save this service area.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label="Manage service areas">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Service area branches</h2>
          <p className="mt-1 text-sm text-slate-400">Manage the locations shown to customers and used by the location selector.</p>
        </div>
        <button type="button" onClick={openNewBranch} className="btn-primary inline-flex items-center justify-center gap-2 py-2 text-sm">
          <Plus size={18} aria-hidden="true" /> Add branch
        </button>
      </div>

      {error && !formOpen && <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-950/40 p-4 text-sm text-red-200">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-xl border border-emerald-300 bg-emerald-950/30 p-4 text-sm text-emerald-200">{notice}</p>}

      {formOpen && (
        <form onSubmit={saveBranch} className="mb-6 rounded-2xl border border-slate-700 bg-slate-800 p-5 sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h3 className="text-lg font-bold text-white">{editingId ? 'Edit service area' : 'Add service area'}</h3>
            <button type="button" onClick={closeForm} aria-label="Close service area form" className="rounded-lg p-2 text-slate-300 hover:bg-slate-700">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ['name', 'Branch name', true],
              ['area', 'Area or locality', true],
              ['city', 'City', true],
              ['state', 'State', false],
              ['pincode', 'PIN code', false],
              ['address', 'Street address', false],
              ['latitude', 'Latitude (optional)', false],
              ['longitude', 'Longitude (optional)', false],
            ].map(([name, label, required]) => (
              <label key={name} className="block text-sm font-semibold text-slate-300">
                {label}
                <input
                  type={name === 'latitude' || name === 'longitude' ? 'number' : 'text'}
                  step={name === 'latitude' || name === 'longitude' ? 'any' : undefined}
                  value={form[name]}
                  onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))}
                  className="input-field mt-1.5"
                  required={required}
                />
              </label>
            ))}
          </div>
          {error && <p role="alert" className="mt-4 rounded-lg bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={closeForm} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={saving} className="btn-primary disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add branch'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p role="status" className="rounded-xl border border-slate-700 bg-slate-800 p-5 text-slate-300">Loading service areas…</p>
      ) : branches.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => (
            <article key={branch.id} className="rounded-2xl border border-slate-700 bg-slate-800 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-white">{branch.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                    <MapPin size={15} className="shrink-0 text-[#FFC928]" aria-hidden="true" />
                    {[branch.area, branch.city, branch.state].filter(Boolean).join(', ')}
                  </p>
                  {branch.pincode && <p className="mt-2 text-xs text-slate-400">PIN {branch.pincode}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => editBranch(branch)}
                  aria-label={`Edit ${branch.name}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-400/30 px-3 py-2 text-xs font-semibold text-blue-200 transition hover:bg-blue-500/10"
                >
                  <Pencil size={14} aria-hidden="true" /> Edit
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-slate-700 bg-slate-800 p-6 text-center text-slate-300">No active service areas are configured yet.</p>
      )}
    </section>
  );
}
