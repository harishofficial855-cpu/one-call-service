import { useEffect, useState } from 'react';
import hospitalApi from '../services/hospitalApi';
import { HOSPITAL_SERVICE_NAMES } from '../data/hospitalServiceCategories';

const EMPTY_REQUEST = {
  selected: [],
  requiredDate: '',
  priority: 'Normal',
  requirementDescription: '',
};

export default function HospitalRequirementsPanel({ hospital }) {
  const [form, setForm] = useState(EMPTY_REQUEST);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadRequests = async () => {
    setLoading(true);
    try {
      const { data } = await hospitalApi.get('/requests');
      setRequests(data.requests || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load hospital requirements.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadRequests(); }, []);

  const toggleService = (serviceName) => {
    setForm((current) => ({
      ...current,
      selected: current.selected.includes(serviceName)
        ? current.selected.filter((item) => item !== serviceName)
        : [...current.selected, serviceName],
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!form.selected.length) {
      setError('Choose at least one requested service.');
      return;
    }
    setSaving(true);
    try {
      await hospitalApi.post('/requests', {
        hospitalName: hospital.hospitalName,
        hospitalLocation: hospital.address,
        contactPerson: hospital.contactPerson,
        phone: hospital.phone,
        services: form.selected.map((serviceName) => ({ serviceName, quantity: 1, description: '' })),
        requiredDate: form.requiredDate,
        priority: form.priority,
        requirementDescription: form.requirementDescription,
      });
      setForm(EMPTY_REQUEST);
      setMessage('Service requirement submitted.');
      await loadRequests();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to submit the requirement.');
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (id) => {
    setError('');
    setMessage('');
    try {
      await hospitalApi.patch(`/requests/${id}/cancel`);
      setMessage('Requirement cancelled.');
      await loadRequests();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to cancel this requirement.');
    }
  };

  return (
    <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-2xl font-black text-blue-950">Hospital Service Requirements</h2>
      <p className="mt-1 text-sm text-slate-500">Submit requirements and track or cancel requests that are still pending.</p>
      {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <form onSubmit={submit} className="mt-5 space-y-4">
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-slate-700">Select services</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {HOSPITAL_SERVICE_NAMES.map((service) => (
              <label key={service} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2 text-xs text-slate-700">
                <input type="checkbox" checked={form.selected.includes(service)} onChange={() => toggleService(service)} />
                {service}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-bold text-slate-700">Required date<input type="date" required min={new Date().toISOString().slice(0, 10)} value={form.requiredDate} onChange={(event) => setForm((current) => ({ ...current, requiredDate: event.target.value }))} className="input-field mt-1.5" /></label>
          <label className="block text-sm font-bold text-slate-700">Priority<select value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value }))} className="input-field mt-1.5"><option>Normal</option><option>Urgent</option><option>Emergency</option></select></label>
        </div>
        <label className="block text-sm font-bold text-slate-700">Requirement details<textarea rows={3} maxLength={3000} value={form.requirementDescription} onChange={(event) => setForm((current) => ({ ...current, requirementDescription: event.target.value }))} className="input-field mt-1.5" /></label>
        <button type="submit" disabled={saving} className="btn-primary px-5 py-3">{saving ? 'Submitting...' : 'Submit Requirement'}</button>
      </form>

      <div className="mt-9">
        <h3 className="mb-3 text-lg font-bold text-slate-900">Submitted requirements</h3>
        {loading ? <p role="status" className="text-sm text-slate-500">Loading requests...</p> : requests.length ? (
          <div className="space-y-3">
            {requests.map((request) => (
              <article key={request._id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900">{request.services.map((service) => service.serviceName).join(', ')}</p>
                    <p className="mt-1 text-xs text-slate-500">Needed by {new Date(request.requiredDate).toLocaleDateString()} · {request.priority}</p>
                    <p className="mt-1 text-xs text-slate-500">{request.requirementDescription}</p>
                  </div>
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">{request.status}</span>
                </div>
                {['Pending', 'Under Review'].includes(request.status) && (
                  <button type="button" onClick={() => cancel(request._id)} className="mt-3 text-xs font-bold text-red-700 underline">Cancel request</button>
                )}
              </article>
            ))}
          </div>
        ) : <p className="text-sm text-slate-500">No submitted requirements yet.</p>}
      </div>
    </section>
  );
}
