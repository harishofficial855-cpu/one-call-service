import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock3, ClipboardList, MapPin, Star } from 'lucide-react';
import api from '../services/api';
import { connectRealtime } from '../services/realtime';
import { openCashfreeCheckout } from '../services/cashfreeCheckout';

const STATUSES = ['Pending', 'Accepted', 'Confirmed', 'Provider Assigned', 'On The Way', 'Service Started', 'Completed', 'Cancelled', 'Rejected'];

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [realtimeError, setRealtimeError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [reviewError, setReviewError] = useState('');
  const [reviewBusyId, setReviewBusyId] = useState('');
  const [quoteBusyId, setQuoteBusyId] = useState('');
  const [paymentBusyId, setPaymentBusyId] = useState('');
  const [actionError, setActionError] = useState('');

  const respondToQuote = async (booking, quotation, decision) => {
    setQuoteBusyId(booking._id);
    setActionError('');
    try {
      await api.post(`/bookings/${booking._id}/quotations/${quotation._id}/respond`, { decision });
      setReloadKey((current) => current + 1);
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || 'Your quotation response could not be saved.');
    } finally {
      setQuoteBusyId('');
    }
  };

  const payOnline = async (booking) => {
    setPaymentBusyId(booking._id);
    setActionError('');
    try {
      const { data } = await api.post('/payments', { bookingId: booking._id, paymentMethod: 'Online Payment' });
      const result = await openCashfreeCheckout(data.paymentSessionId, data.cashfreeEnvironment);
      if (result?.error) throw new Error(result.error.message || 'Cashfree checkout could not be started.');
    } catch (requestError) {
      setActionError(requestError.response?.data?.message || requestError.message || 'Online payment could not be started.');
    } finally {
      setPaymentBusyId('');
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const query = filter ? `?status=${encodeURIComponent(filter)}` : '';
    api.get(`/bookings/my-bookings${query}`)
      .then(({ data }) => {
        if (active) setBookings(data.bookings || []);
      })
      .catch(() => {
        if (active) setError('Your bookings could not be loaded. Please try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [filter, reloadKey]);

  useEffect(() => {
    const socket = connectRealtime();
    if (!socket) return undefined;
    socket.on('notification:new', (notification) => {
      if (notification.bookingId) setReloadKey((current) => current + 1);
    });
    socket.on('connect_error', () => setRealtimeError('Live booking updates are unavailable. Refresh to check the latest status.'));
    return () => socket.disconnect();
  }, []);

  const updateReviewDraft = (bookingId, field, value) => {
    setReviewDrafts((current) => ({
      ...current,
      [bookingId]: { rating: '', comment: '', ...current[bookingId], [field]: value },
    }));
  };

  const submitReview = async (event, booking) => {
    event.preventDefault();
    const draft = reviewDrafts[booking._id] || { rating: '', comment: '' };
    setReviewBusyId(booking._id);
    setReviewError('');
    try {
      await api.post('/reviews', {
        bookingId: booking._id,
        rating: Number(draft.rating),
        comment: draft.comment,
      });
      setReloadKey((current) => current + 1);
    } catch (requestError) {
      setReviewError(requestError.response?.data?.message || 'Your review could not be submitted.');
    } finally {
      setReviewBusyId('');
    }
  };

  return (
    <section className="min-h-[60vh] bg-slate-50 py-8 sm:py-12">
      <div className="container-custom">
        <div className="mb-7">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Customer account</p>
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">My bookings</h1>
          <p className="mt-2 text-slate-600">Bookings created through your account appear here.</p>
        </div>

        <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
          {[['', 'All'], ...STATUSES.map((status) => [status, status])].map(([value, label]) => (
            <button
              key={value || 'all'}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition ${filter === value ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-800'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {realtimeError && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{realtimeError}</p>}
        {actionError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{actionError}</p>}

        {error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
            <p>{error}</p>
            <button type="button" onClick={() => setReloadKey((current) => current + 1)} className="mt-4 rounded-xl bg-blue-700 px-4 py-2 font-bold text-white hover:bg-blue-800">Try again</button>
          </div>
        ) : loading ? (
          <div className="space-y-4">{[1, 2, 3].map((item) => <div key={item} className="h-36 animate-pulse rounded-2xl bg-slate-200" />)}</div>
        ) : bookings.length ? (
          <div className="space-y-4">
            {bookings.map((booking) => (
              <article key={booking._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-blue-700">{booking.category}</p>
                    <h2 className="mt-1 text-xl font-extrabold text-slate-900">{booking.serviceName}</h2>
                    <p className="mt-1 text-xs text-slate-500">Booking ID: {booking.bookingId}</p>
                  </div>
                  <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-bold ${booking.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : booking.status === 'Cancelled' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
                    {booking.status}
                  </span>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500"><CalendarDays className="h-3.5 w-3.5 text-blue-600" />Date</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">{new Date(booking.date).toLocaleDateString()}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500"><Clock3 className="h-3.5 w-3.5 text-blue-600" />Time</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">{booking.timeSlot}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Amount</dt>
                    <dd className="mt-1 text-sm font-bold text-blue-800">{booking.finalAmount != null ? `₹${booking.finalAmount}` : '—'}</dd>
                  </div>
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5 text-blue-600" />Location</dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-800">{booking.location?.city || booking.location?.area || '—'}</dd>
                  </div>
                </dl>
                {booking.paymentStatus && <p className="mt-4 text-xs text-slate-500">Payment status: <span className="font-semibold text-slate-700">{booking.paymentStatus}</span></p>}
                {booking.quotationHistory?.length > 0 && (
                  <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <h3 className="font-bold text-slate-900">Inspection quotation history</h3>
                    <p className="text-sm text-slate-600">Original estimate: ₹{booking.serviceAmount ?? booking.finalAmount}</p>
                    {booking.quotationHistory.map((quotation) => (
                      <div key={quotation._id} className="flex flex-col justify-between gap-3 border-t border-amber-200 pt-3 sm:flex-row sm:items-center">
                        <div>
                          <p className="font-semibold text-slate-900">Final quotation: ₹{quotation.amount} · {quotation.status}</p>
                          {quotation.note && <p className="mt-1 text-sm text-slate-600">{quotation.note}</p>}
                        </div>
                        {quotation.status === 'Pending' && (
                          <div className="flex gap-2">
                            <button type="button" disabled={quoteBusyId === booking._id} onClick={() => respondToQuote(booking, quotation, 'Accepted')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Accept quote</button>
                            <button type="button" disabled={quoteBusyId === booking._id} onClick={() => respondToQuote(booking, quotation, 'Rejected')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Reject quote</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {booking.paymentStatus !== 'Paid' &&
                  ['Accepted', 'Confirmed', 'Provider Assigned'].includes(booking.status) &&
                  !booking.quotationHistory?.some((quotation) => quotation.status === 'Pending') && (
                    <button type="button" disabled={paymentBusyId === booking._id} onClick={() => payOnline(booking)} className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {paymentBusyId === booking._id ? 'Opening checkout...' : `Pay securely online · ₹${booking.approvedQuotationAmount ?? booking.finalAmount}`}
                    </button>
                  )}
                {booking.status === 'Completed' && (booking.rating ? (
                  <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" /> Your verified service review: {booking.rating}/5
                  </p>
                ) : (
                  <form onSubmit={(event) => submitReview(event, booking)} className="mt-5 space-y-3 rounded-xl bg-blue-50 p-4">
                    <p className="text-sm font-bold text-slate-800">Review your completed service</p>
                    <label className="block text-sm font-semibold text-slate-700">
                      Rating
                      <select required value={reviewDrafts[booking._id]?.rating || ''} onChange={(event) => updateReviewDraft(booking._id, 'rating', event.target.value)} className="input-field mt-1">
                        <option value="" disabled>Choose a rating</option>
                        {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} star{rating === 1 ? '' : 's'}</option>)}
                      </select>
                    </label>
                    <label className="block text-sm font-semibold text-slate-700">
                      Feedback (optional)
                      <textarea value={reviewDrafts[booking._id]?.comment || ''} onChange={(event) => updateReviewDraft(booking._id, 'comment', event.target.value)} maxLength={2000} rows={3} className="input-field mt-1" />
                    </label>
                    {reviewError && <p role="alert" className="text-sm text-red-700">{reviewError}</p>}
                    <button type="submit" disabled={reviewBusyId === booking._id || !reviewDrafts[booking._id]?.rating} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {reviewBusyId === booking._id ? 'Submitting...' : 'Submit review'}
                    </button>
                  </form>
                ))}
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-blue-200 bg-white px-6 py-14 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><ClipboardList className="h-7 w-7" aria-hidden="true" /></div>
            <h2 className="mt-4 text-xl font-bold text-slate-900">{filter ? 'No bookings for this status' : 'No bookings yet'}</h2>
            <p className="mt-2 text-sm text-slate-600">{filter ? 'Choose another status to check your bookings.' : 'Your real bookings will appear here after you place one.'}</p>
            {!filter && <Link to="/services" className="mt-5 inline-flex items-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800">Browse services</Link>}
          </div>
        )}
      </div>
    </section>
  );
}
