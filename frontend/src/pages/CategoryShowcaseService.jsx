import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, HelpCircle } from 'lucide-react';
import api from '../services/api';
import ProviderContactButtons from '../components/ProviderContactButtons';
import { categoryImageUrl, fetchShowcaseService } from '../services/categoryLandingApi';

export default function CategoryShowcaseService() {
  const { serviceId = '' } = useParams();
  const [record, setRecord] = useState(null);
  const [providers, setProviders] = useState([]);
  const [providerLoadError, setProviderLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setProviderLoadError('');
    setProviders([]);
    fetchShowcaseService(serviceId)
      .then(async (result) => {
        if (!active) return;
        setRecord(result);
        try {
          const { data } = await api.get('/services', { params: { search: result.service.name } });
          if (active) {
            setProviders((data.services || []).filter((item) => item.providerName?.trim() && item.phone?.trim()));
          }
        } catch (requestError) {
          if (active) setProviderLoadError(requestError.response?.data?.message || 'Unable to load current provider listings.');
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'We could not load this service right now.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [serviceId]);

  if (loading) return <div role="status" className="container-custom min-h-[50vh] py-16 text-center text-slate-600">Loading service details…</div>;
  if (error || !record) {
    return (
      <section className="container-custom min-h-[55vh] py-16 text-center">
        <HelpCircle className="mx-auto h-12 w-12 text-blue-700" />
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Service details unavailable</h1>
        <p role="alert" className="mt-2 text-slate-600">{error || 'This service may have been unpublished.'}</p>
        <Link to="/" className="mt-5 inline-flex items-center gap-2 font-bold text-blue-800"><ArrowLeft className="h-4 w-4" /> Back to home</Link>
      </section>
    );
  }

  const { category, service, relatedServices = [] } = record;
  const categoryPath = `/category/${category.slug}`;

  return (
    <main className="min-h-screen bg-slate-50 py-8 sm:py-12">
      <div className="container-custom">
        <Link to={categoryPath} className="inline-flex items-center gap-2 text-sm font-bold text-blue-800 hover:text-blue-950"><ArrowLeft className="h-4 w-4" /> Back to {category.name}</Link>
        <article className="mt-5 grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-[1fr_1fr]">
          <div className="min-h-64 bg-gradient-to-br from-blue-50 to-indigo-100 lg:min-h-[470px]">
            {service.image
              ? <img src={categoryImageUrl(service.image)} alt={service.name} className="h-full min-h-64 w-full object-cover lg:min-h-[470px]" />
              : <div className="flex h-full min-h-64 items-center justify-center text-blue-700 lg:min-h-[470px]"><HelpCircle className="h-16 w-16" /></div>}
          </div>
          <div className="p-6 sm:p-10">
            <p className="text-sm font-extrabold uppercase tracking-[0.14em] text-blue-700">{category.name} · {service.serviceCategory || 'Service'}</p>
            <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{service.name}</h1>
            <p className="mt-4 text-3xl font-black text-blue-900">₹{Number(service.price).toLocaleString('en-IN')}</p>
            <p className="mt-6 whitespace-pre-line text-base leading-7 text-slate-600">{service.description || `Learn more about ${service.name} in ${category.name}. Contact a listed provider for availability and booking details.`}</p>
            <div className="mt-6 rounded-2xl bg-blue-50 p-4">
              <p className="text-sm font-bold text-blue-950">Service information</p>
              <p className="mt-1 text-sm capitalize text-slate-700">Section: {service.gender === 'all' ? 'All services' : `${service.gender} services`}</p>
              <p className="mt-1 text-sm text-slate-700">Current showcase price: ₹{Number(service.price).toLocaleString('en-IN')}</p>
            </div>
            <h2 className="mt-8 text-lg font-extrabold text-slate-900">Registered provider options</h2>
            {providerLoadError ? (
              <p role="alert" className="mt-2 text-sm text-red-700">{providerLoadError}</p>
            ) : providers.length ? (
              <div className="mt-3 divide-y divide-slate-100">
                {providers.map((provider) => (
                  <div key={provider._id} className="py-4">
                    <p className="font-bold text-slate-900">{provider.providerName}</p>
                    <p className="mt-1 text-sm text-slate-600">{provider.serviceLocation || provider.address || 'Service location available on contact'}</p>
                    <ProviderContactButtons phoneNumber={provider.phone} whatsappNumber={provider.phone} serviceName={service.name} size="compact" className="mt-3 flex flex-wrap gap-2" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-sm leading-6 text-slate-600">No matching registered provider contact is available for this showcase service yet. We have not added unverified provider details.</p>
            )}
            <Link to={`/services?search=${encodeURIComponent(service.name)}`} className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-blue-800 hover:text-blue-950">
              Browse available listings <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </article>

        {relatedServices.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-black text-slate-950">Related {category.name} services</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {relatedServices.map((related) => (
                <Link key={related._id} to={`/category/${category.slug}/service/${related._id}`} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-blue-300 hover:shadow-md">
                  <p className="font-bold text-slate-900">{related.name}</p>
                  <p className="mt-2 text-sm text-slate-600">₹{Number(related.price).toLocaleString('en-IN')}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
