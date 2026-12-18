import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { API_URL } from '../services/apiConfig';

const absoluteMediaUrl = (url) => {
  if (!url?.startsWith('/')) return url;
  return `${API_URL.replace(/\/api\/?$/, '')}${url}`;
};

export default function CustomerVideoReviews() {
  const [videos, setVideos] = useState([]);

  useEffect(() => {
    let active = true;
    api.get('/media/public/customer-review')
      .then(({ data }) => active && setVideos(data.media || []))
      .catch(() => active && setVideos([]));
    return () => { active = false; };
  }, []);

  if (!videos.length) return null;
  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="container-custom">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Original stories</p>
        <h2 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">Customer video reviews</h2>
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((video) => (
            <article key={video._id} className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <video src={absoluteMediaUrl(video.url)} controls preload="metadata" className="aspect-[9/16] w-full object-cover" />
              {(video.customerName || video.title) && (
                <div className="p-4">
                  {video.customerName && <p className="font-bold text-slate-900">{video.customerName}</p>}
                  {video.title && <p className="mt-1 text-sm text-slate-600">{video.title}</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
