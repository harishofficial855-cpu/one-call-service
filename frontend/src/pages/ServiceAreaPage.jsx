import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import api from '../services/api';
import { trackProviderClick } from '../services/tracking';
import ProviderContactButtons from '../components/ProviderContactButtons';
import { getServiceArea } from '../seo/servicePages';

export default function ServiceAreaPage() {
  const { slug } = useParams();
  const area = getServiceArea(slug);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!area) {
      setLoading(false);
      return () => { active = false; };
    }
    setLoading(true);
    setError('');
    api.get(`/services?category=${encodeURIComponent(area.category)}&location=${encodeURIComponent(area.city)}`)
      .then(({ data }) => {
        if (active) setServices(data.services || []);
      })
      .catch(() => {
        if (active) setError('We could not load current listings. Please try again or browse all services.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [area]);

  if (!area) {
    return (
      <section className="container-custom py-16">
        <h1 className="text-3xl font-bold text-slate-900">Service page not found</h1>
        <Link to="/services" className="mt-4 inline-flex items-center gap-2 font-semibold text-blue-700">
          Browse services <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </section>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 py-12 text-white sm:py-16">
        <div className="container-custom">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-200">One Call Service</p>
          <h1 className="mt-2 text-4xl font-extrabold tracking-tight sm:text-5xl">{area.name} in {area.city}</h1>
          <p className="mt-4 max-w-3xl leading-7 text-blue-100">{area.metaDescription}</p>
          <a href="#service-listings" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 font-bold text-blue-900 hover:bg-blue-50">
            Book a Service <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="container-custom py-10 sm:py-14">
        <section className="max-w-3xl">
          <h2 className="text-2xl font-extrabold text-slate-900">What this service may include</h2>
          <p className="mt-3 leading-7 text-slate-600">{area.includes}</p>
          <h2 className="mt-8 text-2xl font-extrabold text-slate-900">How to request a service</h2>
          <ol className="mt-3 list-inside list-decimal space-y-2 leading-7 text-slate-600">
            <li>Review the current listings below and open a listing to check its details.</li>
            <li>Use Book a Service to choose a date, time, and provide your request details. Sign-in is required to submit a booking.</li>
            <li>Use Call Provider or WhatsApp Provider on a listing when contact details are available; confirm the work scope directly.</li>
          </ol>
          <p className="mt-5 flex items-start gap-2 text-sm leading-6 text-slate-500">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            This page filters listings for {area.city}, Telangana. Listings and provider contact options reflect information currently present in the service catalog.
          </p>
        </section>

        <section id="service-listings" className="mt-10 scroll-mt-24">
          <div className="mb-5">
            <h2 className="text-2xl font-extrabold text-slate-900">Current {area.name} listings in {area.city}</h2>
            <p className="mt-1 text-sm text-slate-600">Confirm the provider's listing details and availability before requesting service.</p>
          </div>
          {error ? (
            <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{error}</p>
          ) : loading ? (
            <p className="rounded-2xl bg-white p-5 text-sm text-slate-600">Loading current listings...</p>
          ) : services.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {services.map((service) => {
                return (
                  <article key={service._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-lg font-bold text-slate-900">
                      <Link to={`/services/${service._id}`} className="hover:text-blue-700">{service.name}</Link>
                    </h3>
                    {service.providerName && <p className="mt-1 text-sm text-slate-600">Provider: {service.providerName}</p>}
                    {service.description && <p className="mt-3 text-sm leading-6 text-slate-600">{service.description}</p>}
                    {service.serviceLocation && <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" aria-hidden="true" />{service.serviceLocation}</p>}
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                      <Link to="/booking" state={{ serviceId: service._id }} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white hover:bg-blue-800">
                        Book a Service
                      </Link>
                      <ProviderContactButtons
                        phoneNumber={service.phone}
                        whatsappNumber={service.phone}
                        serviceName={service.name}
                        size="compact"
                        onCallClick={() => trackProviderClick(service._id, 'call')}
                        onWhatsAppClick={() => trackProviderClick(service._id, 'whatsapp')}
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6">
              <p className="font-semibold text-slate-800">No matching listings are currently shown in the catalog.</p>
              <p className="mt-2 text-sm leading-6 text-slate-600">You can browse all services or check again later. This does not confirm whether providers outside the catalog offer this service.</p>
              <Link to="/services" className="mt-4 inline-flex items-center gap-2 font-bold text-blue-700 hover:text-blue-900">
                Browse all services <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </section>
      </section>
    </div>
  );
}
