import React, { useEffect, useState } from 'react';
import api from '../services/api';

export default function AdminReviewModeration() {
  const [reviews, setReviews] = useState([]);
  const [error, setError] = useState('');

  const load = async () => {
    const { data } = await api.get('/reviews');
    setReviews(data.reviews || []);
  };

  useEffect(() => { load().catch(() => setError('Unable to load reviews.')); }, []);

  const moderate = async (review, approve) => {
    if (approve) await api.put(`/reviews/${review._id}/approve`);
    else await api.delete(`/reviews/${review._id}`);
    await load();
  };

  return (
    <div className="card-shadow p-6">
      <h2 className="text-xl font-bold text-slate-900">Customer feedback moderation</h2>
      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      <div className="mt-5 space-y-3">
        {reviews.map((review) => (
          <article key={review._id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">{review.serviceId?.name || 'Service'}</p>
                <p className="mt-1 text-sm text-slate-600">{review.customerId?.name || 'Customer'} · {review.rating}/5</p>
                {review.comment && <p className="mt-2 text-sm leading-6 text-slate-700">{review.comment}</p>}
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-bold ${review.isApproved ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
                {review.isApproved ? 'Approved' : 'Hidden'}
              </span>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => moderate(review, true)} className="rounded-lg bg-green-600 px-3 py-2 text-xs font-bold text-white">Approve</button>
              <button type="button" onClick={() => moderate(review, false)} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700">Hide</button>
            </div>
          </article>
        ))}
        {!reviews.length && <p className="text-sm text-slate-500">No customer reviews found.</p>}
      </div>
    </div>
  );
}
