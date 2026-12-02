import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const today = () => new Date().toISOString().slice(0, 10);
const offsetDate = (days) => new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

export default function AdminLeadAnalytics() {
  const [from, setFrom] = useState(offsetDate(29));
  const [to, setTo] = useState(today());
  const [action, setAction] = useState('');
  const [location, setLocation] = useState('');
  const [report, setReport] = useState(null);
  const [summary, setSummary] = useState('');
  const [selectedLead, setSelectedLead] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get('/admin/leads', { params: { from, to, action: action || undefined, location: location || undefined } })
      .then(({ data }) => { if (active) setReport(data); })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Unable to load lead analytics.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, action, location]);

  const maxServiceCount = useMemo(
    () => Math.max(1, ...(report?.byService || []).map((item) => item.count)),
    [report]
  );

  const loadSummary = async () => {
    setSummaryLoading(true);
    setSummaryError('');
    setSummary('');
    try {
      const { data } = await api.get('/admin/leads/summary', { params: { from, to } });
      setSummary(data.summary);
    } catch (requestError) {
      setSummaryError(requestError.response?.data?.message || 'Unable to create the AI lead summary.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const showDetails = async (id) => {
    try {
      const { data } = await api.get(`/admin/leads/${id}`);
      setSelectedLead(data.lead);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to load lead details.');
    }
  };

  const setPeriod = (days) => {
    setFrom(offsetDate(days - 1));
    setTo(today());
  };

  return (
    <section aria-label="AI smart lead analytics" className="space-y-6">
      <header>
        <h2 className="text-xl font-black text-white">AI SMART LEAD ANALYTICS</h2>
        <p className="mt-1 text-sm text-slate-400">
          Records represent button clicks only; they do not confirm a completed call or WhatsApp conversation.
        </p>
      </header>

      <div className="card-shadow flex flex-wrap items-end gap-3 p-5">
        <div>
          <label htmlFor="lead-from" className="mb-1 block text-xs text-slate-300">From</label>
          <input id="lead-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="input-field" />
        </div>
        <div>
          <label htmlFor="lead-to" className="mb-1 block text-xs text-slate-300">To</label>
          <input id="lead-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="input-field" />
        </div>
        <div>
          <label htmlFor="lead-action" className="mb-1 block text-xs text-slate-300">Action</label>
          <select id="lead-action" value={action} onChange={(event) => setAction(event.target.value)} className="input-field">
            <option value="">All actions</option>
            <option value="CALL_CLICK">Call clicks</option>
            <option value="WHATSAPP_CLICK">WhatsApp clicks</option>
          </select>
        </div>
        <div>
          <label htmlFor="lead-location" className="mb-1 block text-xs text-slate-300">Location</label>
          <input id="lead-location" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Any location" className="input-field" />
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPeriod(1)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-white">Daily</button>
          <button type="button" onClick={() => setPeriod(7)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-white">Weekly</button>
          <button type="button" onClick={() => setPeriod(30)} className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-white">Monthly</button>
        </div>
      </div>

      {error && <p role="alert" className="text-red-300">{error}</p>}
      {loading ? <p role="status" className="py-6 text-slate-300">Loading lead analytics...</p> : report && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              ['Call button clicks', report.totals.calls],
              ['WhatsApp button clicks', report.totals.whatsapp],
              ['Customer interest events', report.totals.interestEvents],
            ].map(([label, count]) => (
              <article key={label} className="card-shadow p-5">
                <p className="text-sm text-slate-400">{label}</p>
                <p className="mt-2 text-3xl font-black text-white">{count}</p>
              </article>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <article className="card-shadow p-5">
              <h3 className="mb-4 font-bold text-white">Popular services</h3>
              <div className="space-y-3">
                {report.byService.length ? report.byService.map((item) => (
                  <div key={item.serviceCategory}>
                    <div className="mb-1 flex justify-between text-sm text-slate-200">
                      <span>{item.serviceCategory}</span><strong>{item.count}</strong>
                    </div>
                    <div className="h-2 overflow-hidden rounded bg-slate-700">
                      <div className="h-full rounded bg-blue-500" style={{ width: `${(item.count / maxServiceCount) * 100}%` }} />
                    </div>
                  </div>
                )) : <p className="text-sm text-slate-400">No service interests in this period.</p>}
              </div>
            </article>

            <article className="card-shadow p-5">
              <h3 className="mb-4 font-bold text-white">Interest by location</h3>
              <div className="grid grid-cols-2 gap-3">
                {['Warangal', 'Hanamkonda'].map((city) => {
                  const count = report.byLocation
                    .filter((item) => item.location.toLowerCase().includes(city.toLowerCase()))
                    .reduce((sum, item) => sum + item.count, 0);
                  return (
                    <div key={city} className="rounded-xl bg-slate-800 p-4">
                      <p className="text-sm text-slate-400">{city}</p>
                      <p className="text-2xl font-bold text-white">{count}</p>
                    </div>
                  );
                })}
              </div>
              <ul className="mt-4 space-y-2 text-sm text-slate-300">
                {report.byLocation.slice(0, 10).map((item) => (
                  <li key={item.location} className="flex justify-between"><span>{item.location}</span><strong>{item.count}</strong></li>
                ))}
              </ul>
            </article>
          </div>

          <article className="card-shadow overflow-x-auto p-5">
            <h3 className="mb-4 font-bold text-white">Provider interest</h3>
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-slate-400"><tr>
                <th className="py-2">Provider</th><th>Service</th><th>Interest clicks</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-700">
                {report.byProvider.map((item) => (
                  <tr key={`${item.serviceId}-${item.providerName}`} className="text-slate-200">
                    <td className="py-3">{item.providerName}</td><td>{item.serviceCategory}</td><td>{item.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>

          <div className="grid gap-6 lg:grid-cols-2">
            <article className="card-shadow overflow-x-auto p-5">
              <h3 className="mb-4 font-bold text-white">Daily interaction report (UTC)</h3>
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-slate-400"><tr><th className="py-2">Date</th><th>Total</th><th>Call</th><th>WhatsApp</th></tr></thead>
                <tbody className="divide-y divide-slate-700">
                  {report.daily.map((day) => (
                    <tr key={day.date} className="text-slate-200">
                      <td className="py-3">{day.date}</td><td>{day.total}</td><td>{day.calls}</td><td>{day.whatsapp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!report.daily.length && <p className="pt-3 text-sm text-slate-400">No daily events in this period.</p>}
            </article>
            <article className="card-shadow p-5">
              <h3 className="mb-4 font-bold text-white">Repeated click patterns</h3>
              <ul className="space-y-3">
                {report.repeatPatterns.map((pattern) => (
                  <li key={`${pattern.serviceCategory}-${pattern.providerName}-${pattern.action}`} className="flex items-start justify-between gap-4 border-b border-slate-700 pb-3 text-sm">
                    <span className="text-slate-200">{pattern.providerName} · {pattern.serviceCategory} · {pattern.action === 'CALL_CLICK' ? 'Call' : 'WhatsApp'}</span>
                    <strong className="shrink-0 text-amber-300">{pattern.repeatedSessions} sessions / {pattern.clicks} clicks</strong>
                  </li>
                ))}
              </ul>
              {!report.repeatPatterns.length && <p className="text-sm text-slate-400">No repeat sessions detected.</p>}
            </article>
          </div>

          <article className="card-shadow p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-white">AI lead summary</h3>
              <button type="button" onClick={loadSummary} disabled={summaryLoading} className="btn-primary px-4 py-2 text-sm">
                {summaryLoading ? 'Generating...' : 'Generate summary'}
              </button>
            </div>
            {summaryError && <p role="alert" className="mb-3 text-sm text-red-300">{summaryError}</p>}
            {summary && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-200">{summary}</p>}
          </article>

          <article className="card-shadow overflow-x-auto p-5">
            <h3 className="mb-4 font-bold text-white">Recent customer interactions</h3>
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-slate-400"><tr>
                <th className="py-2">Date / time</th><th>Service</th><th>Provider</th><th>Location</th><th>Action</th><th />
              </tr></thead>
              <tbody className="divide-y divide-slate-700">
                {report.recent.map((lead) => (
                  <tr key={lead._id} className="text-slate-200">
                    <td className="py-3">{new Date(lead.occurredAt).toLocaleString()}</td>
                    <td>{lead.serviceCategory}</td><td>{lead.providerName}</td><td>{lead.location || '—'}</td>
                    <td>{lead.action === 'CALL_CLICK' ? 'Call click' : 'WhatsApp click'}</td>
                    <td><button type="button" onClick={() => showDetails(lead._id)} className="text-blue-300 underline">Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!report.recent.length && <p className="pt-3 text-sm text-slate-400">No lead events for this period.</p>}
          </article>
        </>
      )}

      {selectedLead && (
        <div role="dialog" aria-modal="true" aria-label="Lead event details" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <article className="w-full max-w-lg rounded-2xl bg-slate-800 p-6 text-slate-100">
            <div className="mb-4 flex justify-between">
              <h3 className="font-bold">Lead event details</h3>
              <button type="button" onClick={() => setSelectedLead(null)} aria-label="Close details">✕</button>
            </div>
            <dl className="space-y-2 text-sm">
              <Detail label="Action" value={selectedLead.action} />
              <Detail label="Service" value={selectedLead.serviceCategory} />
              <Detail label="Provider" value={selectedLead.providerName} />
              <Detail label="Location" value={selectedLead.location || 'Not provided'} />
              <Detail label="Source page" value={selectedLead.sourcePage} />
              <Detail label="Date" value={new Date(selectedLead.occurredAt).toLocaleString()} />
              <Detail label="Notification" value={selectedLead.notificationStatus} />
              <Detail label="Provider email notification" value={selectedLead.providerNotificationStatus} />
              <Detail label="Session ID" value={selectedLead.sessionId} />
            </dl>
            <p className="mt-4 text-xs text-slate-400">A click event does not establish a customer identity or prove a completed conversation.</p>
          </article>
        </div>
      )}
    </section>
  );
}

function Detail({ label, value }) {
  return <div className="grid grid-cols-[120px_1fr] gap-3"><dt className="text-slate-400">{label}</dt><dd className="break-all">{value}</dd></div>;
}
