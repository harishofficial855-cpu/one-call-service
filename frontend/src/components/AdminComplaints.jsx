import React, { useEffect, useState } from 'react';
import api from '../services/api';

const STATUS_OPTIONS = ['Open', 'In Progress', 'Resolved', 'Closed'];

export default function AdminComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadComplaints = async () => {
    const { data } = await api.get('/complaints');
    setComplaints(data.complaints || []);
  };

  useEffect(() => {
    let active = true;
    api.get('/complaints')
      .then(({ data }) => { if (active) setComplaints(data.complaints || []); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Complaints could not be loaded.'); });
    return () => { active = false; };
  }, []);

  const updateComplaint = async (complaint) => {
    const draft = drafts[complaint._id] || {};
    setBusyId(complaint._id);
    setError('');
    try {
      await api.put(`/complaints/${complaint._id}/status`, {
        status: draft.status || complaint.status,
        resolution: draft.resolution ?? complaint.resolution ?? '',
      });
      await loadComplaints();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Complaint status could not be updated.');
    } finally {
      setBusyId('');
    }
  };

  const addReply = async (event, complaint) => {
    event.preventDefault();
    const draft = drafts[complaint._id] || {};
    if (!draft.reply?.trim()) return;
    setBusyId(complaint._id);
    setError('');
    try {
      await api.post(`/complaints/${complaint._id}/reply`, { message: draft.reply });
      setDrafts((current) => ({ ...current, [complaint._id]: { ...current[complaint._id], reply: '' } }));
      await loadComplaints();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Your complaint reply could not be saved.');
    } finally {
      setBusyId('');
    }
  };

  const changeDraft = (id, field, value) => setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));

  return (
    <section className="space-y-4">
      {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {!complaints.length && !error && <p className="rounded-xl bg-white p-5 text-slate-600">No complaints have been submitted.</p>}
      {complaints.map((complaint) => {
        const draft = drafts[complaint._id] || {};
        return (
          <article key={complaint._id} className="rounded-2xl bg-white p-5 text-slate-800">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase text-blue-700">{complaint.complaintId || complaint.category}</p>
                <h2 className="mt-1 text-lg font-extrabold">{complaint.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{complaint.customerId?.name || 'Customer'} · {complaint.bookingId?.bookingId || 'General complaint'}</p>
              </div>
              <span className="h-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-bold">{complaint.status}</span>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{complaint.description}</p>
            {complaint.replies?.length > 0 && (
              <div className="mt-4 space-y-2 border-l-2 border-slate-200 pl-3">
                {complaint.replies.map((reply, index) => <p key={`${reply.createdAt || index}-${index}`} className="text-sm text-slate-600"><strong>{reply.role}:</strong> {reply.message}</p>)}
              </div>
            )}
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold">Status
                <select value={draft.status || complaint.status} onChange={(event) => changeDraft(complaint._id, 'status', event.target.value)} className="input-field mt-1">
                  {STATUS_OPTIONS.map((status) => <option key={status} value={status}>{status}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold">Resolution notes
                <input maxLength={2000} value={draft.resolution ?? complaint.resolution ?? ''} onChange={(event) => changeDraft(complaint._id, 'resolution', event.target.value)} className="input-field mt-1" />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busyId === complaint._id} onClick={() => updateComplaint(complaint)} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Save status</button>
              <form onSubmit={(event) => addReply(event, complaint)} className="flex min-w-[240px] flex-1 gap-2">
                <input value={draft.reply || ''} onChange={(event) => changeDraft(complaint._id, 'reply', event.target.value)} maxLength={5000} className="input-field min-w-0 flex-1" placeholder="Write an admin response" />
                <button type="submit" disabled={busyId === complaint._id || !draft.reply?.trim()} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold disabled:opacity-50">Reply</button>
              </form>
            </div>
          </article>
        );
      })}
    </section>
  );
}
