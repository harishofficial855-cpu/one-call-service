import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { Phone, MessageSquare, Sparkles, Filter, Calendar } from 'lucide-react';

export default function AdminLeadAnalytics() {
  const [data, setData] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');
  const [from, setFrom] = useState(() =>
    new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.get('/admin/leads', { params: { from, to } })
      .then(({ data: resData }) => {
        if (active) setData(resData);
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.message || 'Failed to load lead analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [from, to]);

  const fetchAiSummary = () => {
    setAiLoading(true);
    api.get('/admin/leads/summary', { params: { from, to } })
      .then(({ data: resData }) => setAiSummary(resData.summary))
      .catch((err) => alert(err.response?.data?.message || 'Unable to generate AI summary.'))
      .finally(() => setAiLoading(false));
  };

  if (loading) return <p className="text-slate-400 py-8">Loading Smart Lead Analytics...</p>;
  if (error) return <p className="text-red-400 py-8">{error}</p>;

  return (
    <div className="space-y-8">
      {/* Date Filter Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 card-shadow p-5">
        <div className="flex items-center gap-3">
          <Calendar className="w-5 h-5 text-amber-400" />
          <h2 className="text-lg font-bold text-white">AI SMART LEAD ANALYTICS</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="text-xs text-slate-400 block mb-1">From</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="input-field py-1 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">To</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="input-field py-1 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={fetchAiSummary}
            disabled={aiLoading}
            className="mt-5 btn-primary flex items-center gap-2 py-2 px-4 text-xs font-bold bg-purple-600 hover:bg-purple-700"
          >
            <Sparkles className="w-4 h-4" />
            <span>{aiLoading ? 'Analyzing...' : 'Generate AI Summary'}</span>
          </button>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-shadow p-6 border-l-4 border-amber-500">
          <p className="text-slate-400 text-sm font-semibold">Total Lead Interactions</p>
          <p className="text-3xl font-black text-white mt-1">{data?.totals?.interestEvents || 0}</p>
        </div>
        <div className="card-shadow p-6 border-l-4 border-blue-500">
          <div className="flex items-center justify-between">
            <p className="text-slate-400 text-sm font-semibold">Call Clicks</p>
            <Phone className="w-5 h-5 text-blue-400" />
          </div>
          <p className="text-3xl font-black text-blue-400 mt-1">{data?.totals?.calls || 0}</p>
        </div>
        <div className="card-shadow p-6 border-l-4 border-emerald-500">
          <div className="flex items-center justify-between">
            <p className="text-slate-400 text-sm font-semibold">WhatsApp Clicks</p>
            <MessageSquare className="w-5 h-5 text-emerald-400" />
          </div>
          <p className="text-3xl font-black text-emerald-400 mt-1">{data?.totals?.whatsapp || 0}</p>
        </div>
      </div>

      {/* AI Summary Box if generated */}
      {aiSummary && (
        <div className="card-shadow p-6 border border-purple-500/30 bg-purple-950/20">
          <div className="flex items-center gap-2 text-purple-400 mb-3">
            <Sparkles className="w-5 h-5" />
            <h3 className="font-bold text-lg text-white">AI Lead Summary & Key Insights</h3>
          </div>
          <p className="text-slate-200 text-sm leading-relaxed whitespace-pre-line">{aiSummary}</p>
        </div>
      )}

      {/* Leads by Service Category & Provider */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card-shadow p-6">
          <h3 className="text-white font-bold text-base mb-4">Leads by Service Category</h3>
          {data?.byService?.length > 0 ? (
            <div className="space-y-3">
              {data.byService.map((item) => (
                <div key={item.serviceCategory} className="flex items-center justify-between p-3 rounded-lg bg-slate-800">
                  <span className="text-slate-200 text-sm font-medium">{item.serviceCategory}</span>
                  <span className="bg-amber-500/20 text-amber-400 font-bold px-3 py-1 rounded-full text-xs">
                    {item.count} leads
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400 text-sm">No leads in selected period.</p>
          )}
        </div>

        <div className="card-shadow p-6">
          <h3 className="text-white font-bold text-base mb-4">Top Lead Destinations by Provider</h3>
          {data?.byProvider?.length > 0 ? (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {data.byProvider.map((item, index) => (
                <div key={index} className="flex items-center justify-between p-3 rounded-lg bg-slate-800">
                  <div>
                    <p className="text-white text-sm font-bold">{item.providerName}</p>
                    <p className="text-xs text-slate-400">{item.serviceCategory}</p>
                  </div>
                  <span className="bg-blue-500/20 text-blue-400 font-bold px-3 py-1 rounded-full text-xs">
                    {item.count} clicks
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-slate-400 text-sm">No provider lead data.</p>
          )}
        </div>
      </div>

      {/* Recent Lead Activity Table */}
      <div className="card-shadow p-6">
        <h3 className="text-white font-bold text-base mb-4">Recent Lead Events</h3>
        {data?.recent?.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-800 text-slate-400 text-xs uppercase border-b border-slate-700">
                <tr>
                  <th className="py-3 px-4">Provider / Category</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Occurred At</th>
                  <th className="py-3 px-4">Notification Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {data.recent.map((lead) => (
                  <tr key={lead._id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-bold text-white">{lead.providerName}</p>
                      <p className="text-xs text-slate-400">{lead.serviceCategory}</p>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${
                        lead.action === 'CALL_CLICK' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                      }`}>
                        {lead.action === 'CALL_CLICK' ? <Phone className="w-3 h-3" /> : <MessageSquare className="w-3 h-3" />}
                        {lead.action === 'CALL_CLICK' ? 'Call' : 'WhatsApp'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-300">{lead.location || 'N/A'}</td>
                    <td className="py-3 px-4 text-slate-400 text-xs">
                      {new Date(lead.occurredAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        lead.notificationStatus === 'sent' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-700 text-slate-300'
                      }`}>
                        {lead.notificationStatus || 'sent'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-slate-400 text-sm">No recent leads found.</p>
        )}
      </div>
    </div>
  );
}
