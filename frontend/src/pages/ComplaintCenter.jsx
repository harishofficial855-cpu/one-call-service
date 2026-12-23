import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { useAuthStore } from '../store';

const CATEGORIES = ['Quality', 'Behavior', 'Delay', 'Payment', 'Other'];

export default function ComplaintCenter() {
  const user = useAuthStore((state) => state.user);
  const [complaints, setComplaints] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState({ bookingId: '', category: 'Other', title: '', description: '' });
  const [replies, setReplies] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const reload = async () => {
    const { data } = await api.get('/complaints/my-complaints');
    setComplaints(data.complaints || []);
  };

  useEffect(() => {
    let active = true;
    const requests = [api.get('/complaints/my-complaints')];
    if (user?.role === 'customer') requests.push(api.get('/bookings/my-bookings'));
    Promise.all(requests)
      .then(([complaintsResult, bookingsResult]) => {
        if (!active) return;
        setComplaints(complaintsResult.data.complaints || []);
        if (bookingsResult) setBookings(bookingsResult.data.bookings || []);
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Your complaints could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.role]);

  const submitComplaint = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await api.post('/complaints', {
        ...form,
        ...(form.bookingId ? { bookingId: form.bookingId } : {}),
      });
      setForm({ bookingId: '', category: 'Other', title: '', description: '' });
      setMessage('Your complaint was submitted.');
      await reload();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Your complaint could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  const submitReply = async (event, complaintId) => {
    event.preventDefault();
    const reply = replies[complaintId]?.trim();
    if (!reply) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/complaints/${complaintId}/reply`, { message: reply });
      setReplies((current) => ({ ...current, [complaintId]: '' }));
      await reload();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Your reply could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="min-h-[60vh] bg-slate-50 py-10 sm:py-14">
      <div className="container-custom">
        <h1 className="text-3xl font-extrabold text-slate-900">Support and complaints</h1>
        <p className="mt-2 text-slate-600">Submit an issue and keep its discussion attached to your account.</p>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
        {user?.role === 'customer' && (
          <form onSubmit={submitComplaint} className="mt-6 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2">
            <h2 className="text-xl font-bold text-slate-900 md:col-span-2">Submit a complaint</h2>
            <label className="text-sm font-semibold text-slate-700">Related booking (optional)
              <select value={form.bookingId} onChange={(event) => setForm((current) => ({ ...current, bookingId: event.target.value }))} className="input-field mt-1">
                <option value="">General complaint</option>
                {bookings.map((booking) => <option key={booking._id} value={booking._id}>{booking.bookingId} · {booking.serviceName}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">Category
              <select value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} className="input-field mt-1">
                {CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2">Title
              <input required maxLength={200} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className="input-field mt-1" />
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2">Description
              <textarea required minLength={1} maxLength={5000} rows={4} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className="input-field mt-1" />
            </label>
            <button type="submit" disabled={busy} className="w-fit rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting...' : 'Submit complaint'}</button>
          </form>
        )}

        <div className="mt-7 space-y-4">
          {loading && <p className="text-slate-600">Loading complaint history...</p>}
          {!loading && !complaints.length && <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-600">No complaints found.</p>}
          {complaints.map((complaint) => (
            <article key={complaint._id} className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase text-blue-700">{complaint.complaintId} · {complaint.category}</p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900">{complaint.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{complaint.bookingId?.bookingId || 'General complaint'} · {new Date(complaint.createdAt).toLocaleDateString()}</p>
                </div>
                <span className="h-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">{complaint.status}</span>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{complaint.description}</p>
              {complaint.resolution && <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><strong>Resolution:</strong> {complaint.resolution}</p>}
              {complaint.replies?.length > 0 && (
                <div className="mt-4 space-y-2 border-l-2 border-slate-200 pl-3">
                  {complaint.replies.map((reply, index) => <p key={`${reply.createdAt || index}-${index}`} className="text-sm text-slate-600"><strong>{reply.role}:</strong> {reply.message}</p>)}
                </div>
              )}
              {complaint.status !== 'Closed' && (
                <form onSubmit={(event) => submitReply(event, complaint._id)} className="mt-4 flex gap-2">
                  <input value={replies[complaint._id] || ''} onChange={(event) => setReplies((current) => ({ ...current, [complaint._id]: event.target.value }))} maxLength={5000} className="input-field min-w-0 flex-1" placeholder="Add a reply" />
                  <button type="submit" disabled={busy || !replies[complaint._id]?.trim()} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold disabled:opacity-50">Reply</button>
                </form>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
