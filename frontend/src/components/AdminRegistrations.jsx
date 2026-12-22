import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

const ROLES = ['all', 'customer', 'provider', 'hospital', 'doctor'];
const STATUSES = ['all', 'Pending', 'Approved', 'Rejected', 'Suspended'];

export default function AdminRegistrations() {
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadRegistrations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/admin/registrations', {
        params: {
          role: role === 'all' ? undefined : role,
          status: status === 'all' ? undefined : status,
          q: search.trim() || undefined,
        },
      });
      setRegistrations(data.registrations || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load registrations.');
    } finally {
      setLoading(false);
    }
  }, [role, status, search]);

  useEffect(() => { loadRegistrations(); }, [loadRegistrations]);

  const updateStatus = async (record, nextStatus) => {
    let payload;
    if (record.accountType === 'customer') {
      payload = { isActive: nextStatus !== 'Suspended' };
    } else if (nextStatus === 'Suspended') {
      payload = { approvalStatus: 'Approved', isActive: false };
    } else {
      payload = { approvalStatus: nextStatus, isActive: true };
      if (nextStatus === 'Rejected') {
        payload.rejectionReason = window.prompt('Optional rejection reason', '') || '';
      }
    }
    setBusyId(record._id);
    setError('');
    try {
      await api.patch(`/admin/registrations/${record.accountType}/${record._id}`, payload);
      await loadRegistrations();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update registration.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <section aria-label="Account registrations" className="space-y-5">
      <header>
        <h2 className="text-xl font-black text-white">Registration Review</h2>
        <p className="mt-1 text-sm text-slate-400">Review customer, provider, hospital, and doctor accounts.</p>
      </header>
      <div className="flex flex-wrap gap-3">
        <input aria-label="Search registrations" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, phone..." className="input-field min-w-[220px] flex-1" />
        <select aria-label="Registration category" value={role} onChange={(event) => setRole(event.target.value)} className="input-field">
          {ROLES.map((item) => <option key={item} value={item}>{item === 'all' ? 'All categories' : item}</option>)}
        </select>
        <select aria-label="Registration status" value={status} onChange={(event) => setStatus(event.target.value)} className="input-field">
          {STATUSES.map((item) => <option key={item} value={item}>{item === 'all' ? 'All statuses' : item}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-950/40 p-3 text-sm text-red-300">{error}</p>}
      {loading ? <p role="status" className="py-6 text-slate-300">Loading registrations...</p> : (
        <div className="space-y-4">
          {registrations.map((record) => (
            <article key={`${record.accountType}-${record._id}`} className="rounded-2xl border border-slate-700 bg-slate-800 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-300">{record.accountType}</p>
                  <h3 className="mt-1 text-lg font-bold text-white">{record.hospitalName || [record.firstName, record.lastName].filter(Boolean).join(' ') || record.name}</h3>
                  <p className="text-sm text-slate-300">{record.email} · {record.phone}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${record.status === 'Approved' ? 'bg-emerald-900 text-emerald-200' : record.status === 'Rejected' ? 'bg-red-900 text-red-200' : record.status === 'Suspended' ? 'bg-slate-600 text-slate-100' : 'bg-amber-900 text-amber-200'}`}>
                  {record.status || 'Pending'}
                </span>
              </div>
              <div className="mt-4 grid gap-x-6 gap-y-2 text-sm text-slate-300 sm:grid-cols-2">
                {record.accountType === 'provider' && (
                  <>
                    <Detail label="Service category" value={record.providerProfile?.serviceCategory} />
                    <Detail label="Experience" value={record.providerProfile?.experience} />
                    <Detail label="Location" value={record.providerProfile?.location} />
                    <Detail label="Description" value={record.providerProfile?.description} />
                    <Detail label="Listings" value={record.services?.map((service) => `${service.name} (${service.isActive ? 'public' : 'hidden'})`).join(', ')} />
                  </>
                )}
                {record.accountType === 'hospital' && (
                  <>
                    <Detail label="Contact person" value={record.contactPerson} />
                    <Detail label="Address" value={record.address} />
                    <Detail label="Required services" value={record.requiredServices?.join(', ')} />
                    <Detail label="Description" value={record.description} />
                  </>
                )}
                {record.accountType === 'doctor' && (
                  <>
                    <Detail label="Hospital" value={`${record.hospitalName}${record.hospitalAddress ? ` — ${record.hospitalAddress}` : ''}`} />
                    <Detail label="Specialization" value={record.specialization} />
                    <Detail label="Qualification" value={record.qualification} />
                    <Detail label="Experience" value={`${record.yearsOfExperience} years`} />
                    <Detail label="Medical registration number" value={record.medicalRegistrationNumber} />
                    <Detail label="Location" value={record.location} />
                    <Detail label="Verification" value={record.verificationStatus} />
                    <Detail label="Description" value={record.description} />
                  </>
                )}
                <Detail label="Registered" value={record.createdAt ? new Date(record.createdAt).toLocaleString() : ''} />
                {record.rejectionReason && <Detail label="Review note" value={record.rejectionReason} />}
              </div>
              {record.accountType === 'provider' && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <ProviderUploadLink label="Identity document" value={record.providerProfile?.documents?.identity} />
                  <ProviderUploadLink label="PAN document" value={record.providerProfile?.documents?.pan} />
                  <ProviderUploadLink label="Service license" value={record.providerProfile?.documents?.license} />
                </div>
              )}
              <div className="mt-5 flex flex-wrap gap-2">
                {record.accountType === 'customer' ? (
                  <button type="button" disabled={busyId === record._id} onClick={() => updateStatus(record, record.isActive ? 'Suspended' : 'Approved')} className="rounded-lg bg-slate-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                    {record.isActive ? 'Suspend customer' : 'Reactivate customer'}
                  </button>
                ) : (
                  <>
                    <button type="button" disabled={busyId === record._id} onClick={() => updateStatus(record, 'Approved')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Approve / verify</button>
                    <button type="button" disabled={busyId === record._id} onClick={() => updateStatus(record, 'Rejected')} className="rounded-lg bg-red-800 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Reject</button>
                    <button type="button" disabled={busyId === record._id} onClick={() => updateStatus(record, 'Suspended')} className="rounded-lg bg-slate-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Suspend</button>
                    {record.status === 'Suspended' && <button type="button" disabled={busyId === record._id} onClick={() => updateStatus(record, 'Approved')} className="rounded-lg border border-slate-500 px-3 py-2 text-xs font-bold text-white">Reactivate</button>}
                  </>
                )}
              </div>
            </article>
          ))}
          {!registrations.length && <p className="py-8 text-center text-sm text-slate-400">No matching registrations.</p>}
        </div>
      )}
    </section>
  );
}

function Detail({ label, value }) {
  if (!value) return null;
  return <p><span className="text-slate-500">{label}: </span>{value}</p>;
}

function ProviderUploadLink({ label, value }) {
  const [fileUrl, setFileUrl] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const fileId = typeof value === 'string' ? value.split('/').pop() : '';

  useEffect(() => () => {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
  }, [fileUrl]);

  if (!/^[a-f\d]{24}$/i.test(fileId)) return null;
  if (fileUrl) {
    return <a href={fileUrl} target="_blank" rel="noreferrer" className="text-xs font-bold text-blue-300 underline">{label}</a>;
  }

  const loadFile = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/admin/provider-uploads/${fileId}`, { responseType: 'blob' });
      setFileUrl(URL.createObjectURL(data));
    } catch (requestError) {
      setError(requestError.response?.data?.message || `Unable to load ${label.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" disabled={loading} onClick={loadFile} className="text-xs font-bold text-blue-300 underline disabled:opacity-50">
        {loading ? 'Loading...' : label}
      </button>
      {error && <span role="alert" className="text-xs text-red-300">{error}</span>}
    </span>
  );
}
