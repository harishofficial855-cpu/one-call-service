import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import api from '../services/api';
import { API_URL } from '../services/apiConfig';

const absoluteMediaUrl = (url) => {
  if (!url?.startsWith('/')) return url;
  const origin = API_URL.replace(/\/api\/?$/, '');
  return `${origin}${url}`;
};

export default function PromoVideoBanner() {
  const [videos, setVideos] = useState([]);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef(null);
  const touchStart = useRef(null);

  useEffect(() => {
    let active = true;
    api.get('/media/public/promo')
      .then(({ data }) => active && setVideos(data.media || []))
      .catch(() => active && setVideos([]));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    setFailed(false);
    if (videoRef.current) {
      videoRef.current.load();
      videoRef.current.play().catch(() => {});
    }
  }, [index, videos]);

  if (!videos.length) return null;
  const previous = () => setIndex((current) => (current - 1 + videos.length) % videos.length);
  const next = () => setIndex((current) => (current + 1) % videos.length);
  const current = videos[index];

  return (
    <section className="container-custom pt-6 sm:pt-8" aria-label="Promotional videos">
      <div
        className="relative h-[280px] overflow-hidden rounded-3xl bg-[#09264D] shadow-2xl shadow-blue-950/15 sm:h-[420px]"
        onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
        onTouchEnd={(event) => {
          if (touchStart.current === null) return;
          const distance = event.changedTouches[0].clientX - touchStart.current;
          if (Math.abs(distance) > 45) distance < 0 ? next() : previous();
          touchStart.current = null;
        }}
      >
        {!failed ? (
          <video
            ref={videoRef}
            key={current._id}
            src={absoluteMediaUrl(current.url)}
            className="h-full w-full object-cover"
            muted
            autoPlay
            loop
            playsInline
            controls
            preload="metadata"
            onError={() => setFailed(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-blue-100">Promotional video unavailable.</div>
        )}
        {current.title && (
          <div className="pointer-events-none absolute inset-x-0 bottom-14 bg-gradient-to-t from-slate-950/70 to-transparent p-5">
            <p className="text-sm font-bold text-white sm:text-base">{current.title}</p>
          </div>
        )}
        {videos.length > 1 && (
          <>
            <button type="button" onClick={previous} aria-label="Previous promotional video" className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-blue-950 shadow">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={next} aria-label="Next promotional video" className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-blue-950 shadow">
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
