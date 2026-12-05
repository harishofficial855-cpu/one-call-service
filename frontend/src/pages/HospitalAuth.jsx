import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, Lock, Mail, MapPin, Phone, UserCircle } from 'lucide-react';
import hospitalApi from '../services/hospitalApi';
import { saveHospitalSession } from '../services/hospitalSession';

const INITIAL_FORM = {
  hospitalName: '',
  email: '',
  phone: '',
  address: '',
  contactPerson: '',
  password: '',
  requiredServices: [],
  description: '',
};
const REQUIRED_SERVICES = [
  'Medical Oxygen Supply',
  'Nurse Services',
  'Physiotherapy',
  'Plumber',
  'Electrical Services',
  'Medical Equipment Repair',
  'Water Tank Cleaning',
  'Other Hospital Requirements',
];

export default function HospitalAuth() {
  const location = useLocation();
  const navigate = useNavigate();
  const registering = location.pathname.endsWith('/register');
  const [form, setForm] = useState(INITIAL_FORM);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const toggleRequiredService = (service) => {
    setForm((current) => ({
      ...current,
      requiredServices: current.requiredServices.includes(service)
        ? current.requiredServices.filter((item) => item !== service)
        : [...current.requiredServices, service],
    }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (registering && form.requiredServices.length === 0) {
      setError('Select at least one hospital service requirement.');
      return;
    }
    setLoading(true);
    try {
      const { data } = await hospitalApi.post(
        registering ? '/register' : '/login',
        registering ? form : { email: form.email, password: form.password }
      );
      saveHospitalSession(data.hospital, data.token);
      const returnTo = location.state?.from;
      const destination = returnTo
        ? `${returnTo.pathname}${returnTo.search || ''}${returnTo.hash || ''}`
        : '/hospital';
      navigate(destination, {
        replace: true,
        state: returnTo?.state,
      });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to access the hospital account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link to="/hospital" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-800">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Hospital Services
        </Link>
        <div className="mt-8 grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 md:grid-cols-[0.9fr_1.1fr]">
          <aside className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-slate-900 p-10 text-white md:flex">
            <div className="absolute -right-20 top-24 h-64 w-64 rounded-full border border-amber-300/20" />
            <div className="absolute -right-10 top-34 h-44 w-44 rounded-full border border-amber-300/20" />
            <div className="relative">
              <img src="/logo.png" alt="One Call Service" className="h-16 w-16 rounded-2xl bg-white object-contain p-1" />
              <p className="mt-8 text-xs font-bold uppercase tracking-[0.24em] text-amber-300">One Call. Every Service.</p>
              <h1 className="mt-4 text-4xl font-black leading-tight">A trusted services partner for your hospital.</h1>
              <p className="mt-5 max-w-sm leading-7 text-blue-100">
                Coordinate patient care, facility, maintenance, and support requirements in one dedicated portal.
              </p>
            </div>
            <p className="relative text-sm text-blue-200">One Call Service · Hospital Services</p>
          </aside>

          <section className="p-6 sm:p-10">
            <div className="mb-8 flex items-center gap-3 md:hidden">
              <img src="/logo.png" alt="One Call Service" className="h-12 w-12 rounded-xl border border-slate-200 object-contain p-1" />
              <div>
                <p className="font-black text-blue-950">One Call Service</p>
                <p className="text-xs font-medium text-slate-500">One Call. Every Service.</p>
              </div>
            </div>
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-800">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <h2 className="mt-5 text-3xl font-black tracking-tight text-slate-900">
              {registering ? 'Hospital account registration' : 'Hospital sign in'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {registering ? 'Create an account to manage your hospital profile.' : 'Access your hospital profile.'}
            </p>

            {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

            <form onSubmit={submit} className="mt-7 space-y-4">
              {registering && (
                <>
                  <label className="block text-sm font-semibold text-slate-700">
                    Hospital name
                    <span className="relative mt-1.5 block">
                      <Building2 className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                      <input name="hospitalName" value={form.hospitalName} onChange={update} required maxLength={160} autoComplete="organization" className="input-field pl-10" placeholder="Hospital or organization name" />
                    </span>
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">
                    Hospital address
                    <span className="relative mt-1.5 block">
                      <MapPin className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                      <input name="address" value={form.address} onChange={update} required maxLength={500} autoComplete="street-address" className="input-field pl-10" placeholder="Full hospital address" />
                    </span>
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">
                    Contact person
                    <span className="relative mt-1.5 block">
                      <UserCircle className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                      <input name="contactPerson" value={form.contactPerson} onChange={update} required maxLength={120} autoComplete="name" className="input-field pl-10" placeholder="Name of primary contact" />
                    </span>
                  </label>
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold text-slate-700">Required Services</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {REQUIRED_SERVICES.map((service) => (
                        <label key={service} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm text-slate-700">
                          <input type="checkbox" checked={form.requiredServices.includes(service)} onChange={() => toggleRequiredService(service)} />
                          {service}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="block text-sm font-semibold text-slate-700">
                    Description
                    <textarea name="description" value={form.description} onChange={update} rows={3} maxLength={2000} className="input-field mt-1.5" placeholder="Describe your hospital service requirements" />
                  </label>
                </>
              )}
              <label className="block text-sm font-semibold text-slate-700">
                Hospital email
                <span className="relative mt-1.5 block">
                  <Mail className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                  <input type="email" name="email" value={form.email} onChange={update} required maxLength={254} autoComplete="email" className="input-field pl-10" placeholder="name@hospital.com" />
                </span>
              </label>
              {registering && (
                <label className="block text-sm font-semibold text-slate-700">
                  Phone number
                  <span className="relative mt-1.5 block">
                    <Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                    <input type="tel" name="phone" value={form.phone} onChange={update} required maxLength={30} autoComplete="tel" className="input-field pl-10" placeholder="Hospital contact number" />
                  </span>
                </label>
              )}
              <label className="block text-sm font-semibold text-slate-700">
                Password
                <span className="relative mt-1.5 block">
                  <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                  <input type="password" name="password" value={form.password} onChange={update} required minLength={registering ? 8 : undefined} maxLength={128} autoComplete={registering ? 'new-password' : 'current-password'} className="input-field pl-10" placeholder={registering ? 'At least 8 characters' : 'Your password'} />
                </span>
              </label>
              <button type="submit" disabled={loading} className="btn-primary flex w-full items-center justify-center gap-2 !bg-blue-900 !shadow-blue-900/20 hover:!bg-blue-800">
                {loading ? 'Please wait...' : registering ? 'Create hospital account' : 'Sign in to hospital portal'}
                {!loading && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-600">
              {registering ? 'Already registered?' : 'Need a hospital account?'}{' '}
              <Link to={registering ? '/hospital/login' : '/hospital/register'} className="font-bold text-blue-800 hover:text-blue-950">
                {registering ? 'Sign in' : 'Create an account'}
              </Link>
            </p>
            <Link to="/" className="mt-6 block text-center text-xs font-semibold text-slate-400 hover:text-blue-700">Return to Home Services</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
