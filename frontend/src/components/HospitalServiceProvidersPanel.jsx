import React, { useEffect, useState } from 'react';
import { Building2, ExternalLink, FileText, RefreshCw } from 'lucide-react';
import api from '../services/api';

const STATUSES = ['Pending', 'Under Review', 'Approved', 'Rejected'];

function ApplicationAssets({ registration }) {
  const assets = [
    registration.businessLogo && { label: 'Business logo', file: registration.businessLogo },
    ...(registration.servicePhotos || []).map((file, index) => ({ label: `Service photo ${index + 1}`, file })),
    ...(registration.documents || []).map((file, index) => ({ label: `Supporting document ${index + 1}`, file })),
  ].filter(Boolean);

  if (!assets.length) return <p className="text-sm text-slate-400">No uploaded files.</p>;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {assets.map(({ label, file }) => (
        <div key={`${label}-${file.filename}`} className="rounded-xl border border-slate-700 bg-slate-800/70 p-3">
          <p className="mb-2 text-xs font-bold text-slate-300">{label}</p>
          {file.mimeType.startsWith('image/') ? (
            <a href={file.data} target="_blank" rel="noreferrer" className="block">
              <img src={file.data} alt={file.filename} className="h-36 w-full rounded-lg bg-slate-900 object-contain" />
            </a>
          ) : (
            <a href={file.data} download={file.filename} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm font-semibold text-amber-300 hover:text-amber-200">
              <FileText className="h-4 w-4" aria-hidden="true" /> {file.filename} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          <p className="mt-2 truncate text-xs text-slate-400">{file.filename}</p>
        </div>
      ))}
    </div>
  );
}

export default function HospitalServiceProvidersPanel() {
  const [registrations, setRegistrations] = useState([]);
  const [activeRegistration, setActiveRegistration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailError, setDetailError] = useState('');
  const [updating, setUpdating] = useState(false);

  const loadRegistrations = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/hospital-service-providers/admin');
      setRegistrations(data.registrations || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load hospital service provider registrations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRegistrations();
  }, []);

  const openDetails = async (id) => {
    setDetailError('');
    try {
      const { data } = await api.get(`/hospital-service-providers/admin/${id}`);
      setActiveRegistration(data.registration);
    } catch (requestError) {
      setDetailError(requestError.response?.data?.message || 'Unable to load registration details.');
    }
  };

  const updateStatus = async (status) => {
    if (!activeRegistration || status === activeRegistration.status) return;
    setUpdating(true);
    setDetailError('');
    try {
      const { data } = await api.put(`/hospital-service-providers/admin/${activeRegistration._id}/status`, { status });
      setActiveRegistration((current) => ({ ...current, status: data.registration.status }));
      setRegistrations((current) => current.map((item) => item._id === data.registration._id
        ? { ...item, status: data.registration.status }
        : item));
    } catch (requestError) {
      setDetailError(requestError.response?.data?.message || 'Unable to update registration status.');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white">Hospital Service Provider Registrations</h2>
          <p className="mt-1 text-sm text-slate-400">Review applications, contact providers, and update registration status.</p>
        </div>
        <button type="button" onClick={loadRegistrations} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-600 px-3 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}
      {detailError && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{detailError}</p>}
      {loading ? <p className="text-sm text-slate-400">Loading provider registrations...</p> : registrations.length === 0 ? (
        <div className="rounded-2xl border border-slate-700 bg-slate-800/50 p-8 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-500" aria-hidden="true" />
          <p className="mt-3 font-semibold text-slate-300">No hospital service provider registrations yet.</p>
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {registrations.map((item) => (
            <article key={item._id} className={`rounded-2xl border p-5 ${activeRegistration?._id === item._id ? 'border-amber-400 bg-slate-800' : 'border-slate-700 bg-slate-800/50'}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-white">{item.hospitalName}</h3>
                  <p className="mt-1 text-sm text-slate-300">{item.serviceCategory}</p>
                </div>
                <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">{item.status}</span>
              </div>
              <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-slate-500">Contact</dt><dd className="mt-0.5 text-slate-200">{item.contactPersonName} · {item.mobileNumber}</dd></div>
                <div><dt className="text-xs text-slate-500">City</dt><dd className="mt-0.5 text-slate-200">{item.city}</dd></div>
                <div><dt className="text-xs text-slate-500">Email</dt><dd className="mt-0.5 break-all text-slate-200">{item.email}</dd></div>
                <div><dt className="text-xs text-slate-500">Submitted</dt><dd className="mt-0.5 text-slate-200">{new Date(item.createdAt).toLocaleDateString()}</dd></div>
              </dl>
              <button type="button" onClick={() => openDetails(item._id)} className="mt-4 rounded-lg border border-amber-500/40 px-3 py-2 text-sm font-bold text-amber-300 transition hover:bg-amber-500/10">
                View application
              </button>
            </article>
          ))}
        </div>
      )}

      {activeRegistration && (
        <article className="mt-6 rounded-2xl border border-slate-700 bg-slate-800 p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-amber-300">Application details</p>
              <h3 className="mt-1 text-xl font-black text-white">{activeRegistration.hospitalName}</h3>
            </div>
            <label className="text-xs font-bold text-slate-400">Registration status
              <select value={activeRegistration.status} disabled={updating} onChange={(event) => updateStatus(event.target.value)} className="mt-1 block rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm font-bold text-white disabled:opacity-60">
                {STATUSES.map((status) => <option key={status}>{status}</option>)}
              </select>
            </label>
          </div>
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {[
              ['Owner / authorized person', activeRegistration.authorizedPersonName],
              ['Contact person', activeRegistration.contactPersonName],
              ['Mobile', activeRegistration.mobileNumber],
              ['WhatsApp', activeRegistration.whatsappNumber],
              ['Email', activeRegistration.email],
              ['City', activeRegistration.city],
              ['Business address', activeRegistration.businessAddress],
              ['Specific services offered', activeRegistration.specificServicesOffered],
              ['Description', activeRegistration.serviceDescription],
              ['Experience', `${activeRegistration.yearsOfExperience} years`],
              ['Employees', activeRegistration.numberOfEmployees],
              ['Availability', activeRegistration.serviceAvailability],
              ['Coverage area', activeRegistration.serviceCoverageArea],
              ['Business registration no.', activeRegistration.businessRegistrationNumber || 'Not provided'],
              ['Trade license / certification', activeRegistration.certificationDetails || 'Not provided'],
              ['Additional information', activeRegistration.additionalInformation || 'Not provided'],
            ].map(([label, value]) => (
              <div key={label} className="min-w-0"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 break-words leading-5 text-slate-200">{value}</dd></div>
            ))}
          </dl>
          <div className="mt-6 border-t border-slate-700 pt-5">
            <h4 className="mb-3 text-sm font-extrabold text-white">Uploaded files</h4>
            <ApplicationAssets registration={activeRegistration} />
          </div>
        </article>
      )}
    </section>
  );
}
