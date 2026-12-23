import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import api from '../services/api';
import ServiceImageControl from './ServiceImageControl';

const endpointFor = (mode, providerUserId) => (
  mode === 'admin' ? `/admin/providers/${providerUserId}/works` : '/providers/my/works'
);

const toWorkRow = (work) => ({ ...work, dirty: false, isNew: false, editing: false });

export default function ProviderWorksManager({ mode = 'provider', providerUserId = '', providerName = '' }) {
  const [works, setWorks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const baseUrl = useMemo(() => endpointFor(mode, providerUserId), [mode, providerUserId]);
  const dirtyWorks = works.filter((work) => work.dirty);
  const activeCount = works.filter((work) => work.isActive && !work.isDeleted).length;

  const loadWorks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(baseUrl);
      setWorks((data.works || []).map(toWorkRow));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load this provider’s works.');
    } finally {
      setLoading(false);
    }
  }, [baseUrl]);

  useEffect(() => { loadWorks(); }, [loadWorks]);

  const updateWork = (id, changes) => {
    setWorks((current) => current.map((work) => (
      work._id === id || work._draftId === id
        ? { ...work, ...changes, dirty: true }
        : work
    )));
    setError('');
    setMessage('');
  };

  const addWork = () => {
    const draftId = `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setWorks((current) => [{
      _draftId: draftId,
      name: '',
      basePrice: '',
      isActive: true,
      isDeleted: false,
      isNew: true,
      dirty: true,
      editing: true,
    }, ...current]);
    setError('');
    setMessage('');
  };

  const discardWork = (work) => {
    if (work.isNew) {
      setWorks((current) => current.filter((item) => item._draftId !== work._draftId));
      return;
    }
    updateWork(work._id, { isDeleted: true, isActive: false, editing: false });
  };

  const restoreWork = (work) => updateWork(work._id, { isDeleted: false, isActive: false });

  const updateSavedWork = (updatedWork) => {
    setWorks((current) => current.map((work) => (
      work._id === updatedWork._id
        ? { ...work, ...updatedWork, dirty: false, isNew: false, editing: false }
        : work
    )));
  };

  const saveChanges = async () => {
    if (!dirtyWorks.length) return;
    for (const work of dirtyWorks) {
      if (!work.isDeleted && (!work.name?.trim() || !Number.isFinite(Number(work.basePrice)) || Number(work.basePrice) <= 0)) {
        setError('Every active work needs a name and a fixed price greater than ₹0.');
        return;
      }
    }

    setSaving(true);
    setError('');
    setMessage('');
    let savedCount = 0;
    const failed = [];
    for (const work of dirtyWorks) {
      try {
        if (work.isNew) {
          await api.post(baseUrl, {
            name: work.name.trim(),
            basePrice: Number(work.basePrice),
            isActive: work.isActive,
          });
        } else if (work.isDeleted) {
          await api.delete(`${baseUrl}/${work._id}`);
        } else {
          await api.put(`${baseUrl}/${work._id}`, {
            name: work.name.trim(),
            basePrice: Number(work.basePrice),
            isActive: work.isActive,
            isDeleted: false,
          });
        }
        savedCount += 1;
      } catch (requestError) {
        failed.push({
          work,
          message: requestError.response?.data?.message || 'Save failed.',
        });
      }
    }

    try {
      const { data } = await api.get(baseUrl);
      const refreshed = (data.works || []).map(toWorkRow);
      setWorks([
        ...failed.filter(({ work }) => work.isNew).map(({ work }) => work),
        ...refreshed.map((work) => {
          const failedUpdate = failed.find(({ work: failedWork }) => failedWork._id === work._id);
          return failedUpdate ? { ...failedUpdate.work } : work;
        }),
      ]);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Changes were submitted, but the updated work list could not be refreshed.');
      setSaving(false);
      return;
    }

    if (failed.length) {
      setError(`${savedCount} change${savedCount === 1 ? '' : 's'} saved; ${failed.length} failed: ${failed.map(({ work, message: detail }) => `${work.name || 'New work'} — ${detail}`).join(' ')}`);
    } else {
      setMessage(`${savedCount} change${savedCount === 1 ? '' : 's'} saved. Customer prices are updated.`);
    }
    setSaving(false);
  };

  return (
    <section aria-label={`${providerName || 'Provider'} work and pricing`} className="rounded-2xl border border-slate-700 bg-slate-800 p-4 sm:p-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h4 className="text-base font-extrabold text-white">Works &amp; fixed pricing</h4>
          <p className="mt-1 text-sm text-slate-400">
            {providerName ? `${providerName} · ` : ''}{activeCount} active work{activeCount === 1 ? '' : 's'} · prices in INR
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={addWork} className="inline-flex items-center gap-2 rounded-lg border border-blue-400/40 px-3 py-2 text-sm font-bold text-blue-200 hover:bg-blue-500/10">
            <Plus className="h-4 w-4" /> Add Work
          </button>
          <button type="button" onClick={saveChanges} disabled={saving || loading || dirtyWorks.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">
            <Check className="h-4 w-4" /> {saving ? 'Saving…' : `Save Changes${dirtyWorks.length ? ` (${dirtyWorks.length})` : ''}`}
          </button>
        </div>
      </header>

      <p className="mt-3 rounded-lg border border-amber-400/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-100">
        Add real works with fixed INR prices. A provider becomes visible to customers when at least one approved, active work is published. No sample names or prices are generated.
      </p>
      {error && <p role="alert" className="mt-3 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-200">{error}</p>}
      {message && <p role="status" className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 text-sm text-emerald-200">{message}</p>}

      {loading ? (
        <p role="status" className="py-6 text-sm text-slate-300">Loading works…</p>
      ) : works.length ? (
        <div className="mt-4 space-y-3">
          {works.map((work) => {
            const id = work._id || work._draftId;
            const editing = work.editing || work.isNew;
            return (
              <article key={id} className={`grid gap-3 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_150px_auto] sm:items-center ${work.isDeleted ? 'border-slate-700 bg-slate-900/40 opacity-75' : 'border-slate-700 bg-slate-900/70'}`}>
                <div className="min-w-0">
                  {editing ? (
                    <label className="block text-xs font-semibold text-slate-400">
                      Work name
                      <input value={work.name} onChange={(event) => updateWork(id, { name: event.target.value })} maxLength={160} placeholder="Enter a real service work" className="input-field mt-1" />
                    </label>
                  ) : (
                    <p className="break-words font-bold text-white">{work.name}</p>
                  )}
                  <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${work.isDeleted ? 'bg-slate-700 text-slate-300' : work.isActive ? 'bg-emerald-900/70 text-emerald-200' : 'bg-amber-900/70 text-amber-200'}`}>
                    {work.isDeleted ? 'Removed' : work.isActive ? 'Active' : 'Inactive'}
                  </span>
                  {work.dirty && <span className="ml-2 text-[11px] font-semibold text-amber-300">Unsaved</span>}
                </div>
                <label className="block text-xs font-semibold text-slate-400">
                  Fixed price (₹)
                  {editing ? (
                    <input type="number" min="0.01" max="10000000" step="0.01" value={work.basePrice} onChange={(event) => updateWork(id, { basePrice: event.target.value })} className="input-field mt-1" />
                  ) : (
                    <span className="mt-1 block rounded-lg border border-slate-700 px-3 py-2 text-sm font-extrabold text-emerald-300">₹{Number(work.basePrice || 0).toLocaleString('en-IN')}</span>
                  )}
                </label>
                <div className="flex flex-wrap gap-2 sm:justify-end">
                  {work.isDeleted ? (
                    <button type="button" onClick={() => restoreWork(work)} className="inline-flex items-center gap-1 rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700">
                      <RotateCcw className="h-3.5 w-3.5" /> Restore
                    </button>
                  ) : (
                    <>
                      {!editing && <button type="button" onClick={() => updateWork(id, { editing: true })} className="inline-flex items-center gap-1 rounded-lg border border-blue-400/30 px-3 py-2 text-xs font-bold text-blue-200 hover:bg-blue-500/10"><Pencil className="h-3.5 w-3.5" /> Edit</button>}
                      <button type="button" onClick={() => updateWork(id, { isActive: !work.isActive })} className="rounded-lg border border-amber-400/30 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/10">
                        {work.isActive ? 'Set inactive' : 'Set active'}
                      </button>
                      <button type="button" onClick={() => discardWork(work)} className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 px-3 py-2 text-xs font-bold text-red-200 hover:bg-red-500/10">
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </>
                  )}
                </div>
                {!work.isDeleted && (
                  <div className="sm:col-span-3">
                    {work.isNew || work.dirty
                      ? <p className="text-xs text-slate-500">Save work details before uploading or changing its image.</p>
                      : <ServiceImageControl service={work} mode={mode} onUpdated={updateSavedWork} />}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-slate-600 px-4 py-8 text-center text-sm text-slate-400">
          No work or price is configured yet. Add genuine offerings; existing provider records are left unchanged.
        </p>
      )}
    </section>
  );
}
