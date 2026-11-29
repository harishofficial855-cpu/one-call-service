import React, { useEffect, useState } from 'react';
import { AlertCircle, Building2, CalendarDays, Check, ClipboardList, Loader2, MapPin, Phone, UserCircle } from 'lucide-react';
import api from '../services/api';

const STATUSES = ['Pending', 'Under Review', 'Provider Assigned', 'In Progress', 'Completed', 'Cancelled'];

export default function HospitalRequestsPanel() {
  const [requests, setRequests] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');
  const [savedId, setSavedId] = useState('');

  useEffect(() => {
    let active = true;
    api.get('/hospitals/admin/requests')
      .then(({ data }) => {
        if (!active) return;
        setRequests(data.requests);
        setDrafts(Object.fromEntries(data.requests.map((request) => [request._id, {
          status: request.status,
          name: request.assignedProvider?.name || '',
          phone: request.assignedProvider?.phone || '',
        }])));
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load hospital requests.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const updateDraft = (id, field, value) => {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));
    setSavedId('');
  };

  const saveRequest = async (id) => {
    const draft = drafts[id];
    setError('');
    if (draft.status === 'Provider Assigned' && (!draft.name.trim() || !draft.phone.trim())) {
      setError('Enter the provider name and phone before assigning a provider.');
      return;
    }

    setSavingId(id);
    try {
      const { data } = await api.put(`/hospitals/admin/requests/${id}`, {
        status: draft.status,
        assignedProvider: { name: draft.name, phone: draft.phone },
      });
      setRequests((current) => current.map((request) => request._id === id ? data.request : request));
      setSavedId(id);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update this hospital request.');
    } finally {
      setSavingId('');
    }
  };

  if (loading) {
    return <p role="status" className="flex items-center gap-2 py-12 text-slate-300"><Loader2 className="h-4 w-4 animate-spin" /> Loading hospital requests...</p>;
  }

  return (
    <section aria-label="Hospital requests">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div><h2 className="text-xl font-black text-white">Hospital Requests</h2><p className="mt-1 text-sm text-slate-400">Review requirements, contact hospitals, assign providers, and update request status.</p></div>
        <span className="rounded-full bg-amber-500/15 px-3 py-1 text-sm font-bold text-amber-300">{requests.length} total</span>
      </div>
      {error && <p role="alert" className="mb-5 flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"><AlertCircle className="h-4 w-4 shrink-0" />{error}</p>}
      {!requests.length ? (
        <div className="rounded-2xl border border-slate-700 bg-slate-800/60 px-5 py-14 text-center">
          <ClipboardList className="mx-auto h-9 w-9 text-slate-500" />
          <p className="mt-3 font-bold text-slate-200">No hospital requests have been submitted.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {requests.map((request) => {
            const draft = drafts[request._id] || { status: request.status, name: '', phone: '' };
            return (
              <article key={request._id} className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-800/80 shadow-lg">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-700 p-5 sm:p-6">
                  <div>
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-amber-300"><Building2 className="h-4 w-4" /> {request.hospitalName}</p>
                    <h3 className="mt-2 text-lg font-extrabold text-white">{request.services.map((service) => service.serviceName).join(', ')}</h3>
                    <p className="mt-1 text-xs text-slate-400">Request {request._id.slice(-8).toUpperCase()} · Submitted {new Date(request.createdAt).toLocaleString()}</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${request.priority === 'Emergency' ? 'bg-red-500/15 text-red-300' : request.priority === 'Urgent' ? 'bg-orange-500/15 text-orange-300' : 'bg-slate-700 text-slate-300'}`}>{request.priority}</span>
                </div>

                <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_0.8fr]">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Hospital contact & requirement</h4>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <p className="flex items-center gap-2 text-sm text-slate-200"><UserCircle className="h-4 w-4 text-amber-300" />{request.contactPerson}</p>
                      <a href={`tel:${request.hospitalPhone}`} className="flex items-center gap-2 text-sm font-semibold text-blue-300 hover:text-blue-200"><Phone className="h-4 w-4" />{request.hospitalPhone}</a>
                      <p className="flex items-center gap-2 text-sm text-slate-300 sm:col-span-2"><MapPin className="h-4 w-4 shrink-0 text-amber-300" />{request.hospitalLocation}</p>
                      <p className="flex items-center gap-2 text-sm text-slate-300 sm:col-span-2"><CalendarDays className="h-4 w-4 text-amber-300" />Required {new Date(request.requiredDate).toLocaleDateString()}</p>
                    </div>
                    <ul className="mt-4 space-y-3 border-t border-slate-700 pt-4">
                      {request.services.map((service) => (
                        <li key={service.serviceName} className="rounded-xl bg-slate-900/50 p-3">
                          <p className="flex items-center justify-between gap-3 text-sm font-bold text-white"><span>{service.serviceName}</span><span className="shrink-0 text-amber-300">Qty {service.quantity}</span></p>
                          {service.description && <p className="mt-1 text-xs leading-5 text-slate-400">{service.description}</p>}
                        </li>
                      ))}
                    </ul>
                    {request.requirementDescription && <p className="mt-3 rounded-xl bg-slate-900/50 p-3 text-sm leading-6 text-slate-300">{request.requirementDescription}</p>}
                    <p className="mt-4 break-all text-xs text-slate-400">{request.hospitalEmail}</p>
                  </div>

                  <div className="rounded-2xl border border-slate-700 bg-slate-900/40 p-4">
                    <h4 className="text-sm font-extrabold text-white">Manage request</h4>
                    <label className="mt-4 block text-xs font-bold text-slate-400">Request status
                      <select value={draft.status} onChange={(event) => updateDraft(request._id, 'status', event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm font-semibold text-white focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/20">
                        {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                      </select>
                    </label>
                    <div className="mt-4 border-t border-slate-700 pt-4">
                      <p className="text-xs font-bold text-slate-400">Assigned service provider</p>
                      <label className="mt-2 block text-xs text-slate-400">Provider name
                        <input value={draft.name} onChange={(event) => updateDraft(request._id, 'name', event.target.value)} maxLength={120} className="mt-1 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none" placeholder="Provider or team name" />
                      </label>
                      <label className="mt-3 block text-xs text-slate-400">Provider phone
                        <input type="tel" value={draft.phone} onChange={(event) => updateDraft(request._id, 'phone', event.target.value)} maxLength={30} className="mt-1 w-full rounded-xl border border-slate-600 bg-slate-800 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none" placeholder="Contact number" />
                      </label>
                    </div>
                    <button type="button" onClick={() => saveRequest(request._id)} disabled={savingId === request._id} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-extrabold text-slate-950 transition hover:bg-amber-400 disabled:cursor-wait disabled:opacity-60">
                      {savingId === request._id ? 'Saving...' : savedId === request._id ? <><Check className="h-4 w-4" /> Saved</> : 'Save status & provider'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
