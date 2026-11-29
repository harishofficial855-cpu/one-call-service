import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, BadgeCheck, Building2, Clock3, FileText, MapPin, Phone,
  Upload, UserCircle,
} from 'lucide-react';
import hospitalServiceProviderApi from '../services/hospitalServiceProviderApi';
import { HOSPITAL_SERVICE_NAMES } from '../data/hospitalServiceCategories';

const INITIAL_FORM = {
  hospitalName: '',
  authorizedPersonName: '',
  contactPersonName: '',
  mobileNumber: '',
  whatsappNumber: '',
  email: '',
  businessAddress: '',
  city: '',
  serviceCategory: '',
  specificServicesOffered: '',
  serviceDescription: '',
  yearsOfExperience: '',
  numberOfEmployees: '',
  serviceAvailability: '',
  serviceCoverageArea: '',
  businessRegistrationNumber: '',
  certificationDetails: '',
  additionalInformation: '',
};

const imageTypes = '.jpg,.jpeg,.png,.webp';

function FileField({ id, label, hint, accept, files, multiple, required, onChange }) {
  const fileList = Array.from(files || []);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-bold text-slate-700">{label}{required && <span className="text-red-600"> *</span>}</label>
      <label htmlFor={id} className="mt-2 flex min-h-24 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 transition hover:border-amber-400 hover:bg-amber-50/40">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-800"><Upload className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className="block text-sm font-bold text-blue-950">{fileList.length ? `${fileList.length} file${fileList.length === 1 ? '' : 's'} selected` : 'Choose file'}</span>
          <span className="mt-1 block text-xs text-slate-500">{hint}</span>
        </span>
        <input id={id} type="file" accept={accept} multiple={multiple} required={required} onChange={onChange} className="sr-only" />
      </label>
      {fileList.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-slate-600">
          {fileList.map((file) => <li key={`${file.name}-${file.lastModified}`} className="truncate">{file.name}</li>)}
        </ul>
      )}
    </div>
  );
}

export default function HospitalServiceProviderRegistration() {
  const [form, setForm] = useState(INITIAL_FORM);
  const [businessLogo, setBusinessLogo] = useState(null);
  const [servicePhotos, setServicePhotos] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState('');
  const [registration, setRegistration] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const update = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  };

  const updateMultipleFiles = (event, setFiles, label) => {
    const files = Array.from(event.target.files || []);
    if (files.length > 5) {
      setError(`Select no more than five ${label.toLowerCase()}.`);
      event.target.value = '';
      return;
    }
    setError('');
    setFiles(files);
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = new FormData();
      Object.entries(form).forEach(([name, value]) => payload.append(name, value));
      if (businessLogo) payload.append('businessLogo', businessLogo);
      servicePhotos.forEach((file) => payload.append('servicePhotos', file));
      documents.forEach((file) => payload.append('documents', file));
      const { data } = await hospitalServiceProviderApi.post('/register', payload);
      setRegistration(data.registration);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to submit the registration. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f8f6] px-4 py-8 text-slate-800 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link to="/hospital" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-blue-800">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Hospital Services
        </Link>
        <header className="mt-7 overflow-hidden rounded-3xl bg-gradient-to-br from-blue-950 via-blue-900 to-[#123b49] p-6 text-white shadow-xl sm:p-9">
          <div className="flex items-start gap-4">
            <img src="/logo.png" alt="One Call Service" className="h-14 w-14 shrink-0 rounded-2xl bg-white object-contain p-1" />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">One Call. Every Service.</p>
              <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-4xl">Hospital Service Provider Registration</h1>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-blue-100">Apply to provide services to hospitals in Warangal and Hanamkonda. Our team will review your business details and documents.</p>
            </div>
          </div>
        </header>

        {registration ? (
          <section className="mt-6 rounded-3xl border border-emerald-200 bg-white p-7 shadow-lg sm:p-10" aria-live="polite">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><BadgeCheck className="h-7 w-7" aria-hidden="true" /></span>
            <h2 className="mt-5 text-2xl font-black text-blue-950">Registration submitted</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">Your application is now pending review. Keep this registration reference for your records.</p>
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm"><strong>Reference:</strong> {registration.id} <span className="ml-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">{registration.status}</span></p>
            <Link to="/hospital" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-900 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800">Return to Hospital Services <ArrowRight className="h-4 w-4" /></Link>
          </section>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-6">
            {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</p>}

            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-800"><Building2 className="h-5 w-5" aria-hidden="true" /></span>
                <div><h2 className="text-lg font-black text-blue-950">Business & contact details</h2><p className="text-xs text-slate-500">Share the organization and primary contact information.</p></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-bold text-slate-700">Hospital / Company Name *
                  <input name="hospitalName" value={form.hospitalName} onChange={update} required maxLength={160} autoComplete="organization" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700">Owner / Authorized Person Name *
                  <input name="authorizedPersonName" value={form.authorizedPersonName} onChange={update} required maxLength={120} autoComplete="name" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700">Contact Person Name *
                  <span className="relative mt-1.5 block"><UserCircle className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" /><input name="contactPersonName" value={form.contactPersonName} onChange={update} required maxLength={120} className="input-field pl-10" /></span>
                </label>
                <label className="text-sm font-bold text-slate-700">Mobile Number *
                  <span className="relative mt-1.5 block"><Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" /><input type="tel" name="mobileNumber" value={form.mobileNumber} onChange={update} required maxLength={16} autoComplete="tel" placeholder="+91 9876543210" className="input-field pl-10" /></span>
                </label>
                <label className="text-sm font-bold text-slate-700">WhatsApp Number *
                  <span className="relative mt-1.5 block"><Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" /><input type="tel" name="whatsappNumber" value={form.whatsappNumber} onChange={update} required maxLength={16} placeholder="+91 9876543210" className="input-field pl-10" /></span>
                </label>
                <label className="text-sm font-bold text-slate-700">Email Address *
                  <input type="email" name="email" value={form.email} onChange={update} required maxLength={254} autoComplete="email" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700 sm:col-span-2">Full Business Address *
                  <span className="relative mt-1.5 block"><MapPin className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" /><textarea name="businessAddress" value={form.businessAddress} onChange={update} required maxLength={1000} rows={3} className="input-field pl-10" /></span>
                </label>
                <label className="text-sm font-bold text-slate-700">City *
                  <select name="city" value={form.city} onChange={update} required className="input-field mt-1.5"><option value="">Select city</option><option>Warangal</option><option>Hanamkonda</option></select>
                </label>
                <label className="text-sm font-bold text-slate-700">Business Registration Number (If Applicable)
                  <input name="businessRegistrationNumber" value={form.businessRegistrationNumber} onChange={update} maxLength={100} className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700 sm:col-span-2">Trade License / Relevant Certification (If Applicable)
                  <textarea name="certificationDetails" value={form.certificationDetails} onChange={update} maxLength={1000} rows={2} className="input-field mt-1.5" />
                </label>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800"><Clock3 className="h-5 w-5" aria-hidden="true" /></span>
                <div><h2 className="text-lg font-black text-blue-950">Services & coverage</h2><p className="text-xs text-slate-500">Tell us what you provide and where you can work.</p></div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-bold text-slate-700">Service Category *
                  <select name="serviceCategory" value={form.serviceCategory} onChange={update} required className="input-field mt-1.5"><option value="">Select from existing categories</option>{HOSPITAL_SERVICE_NAMES.map((name) => <option key={name} value={name}>{name}</option>)}</select>
                </label>
                <label className="text-sm font-bold text-slate-700">Service Availability *
                  <select name="serviceAvailability" value={form.serviceAvailability} onChange={update} required className="input-field mt-1.5"><option value="">Select availability</option><option>24/7</option><option>Daytime</option><option>On Call</option></select>
                </label>
                <label className="text-sm font-bold text-slate-700">Years of Experience *
                  <input type="number" name="yearsOfExperience" value={form.yearsOfExperience} onChange={update} required min="0" max="80" step="1" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700">Number of Employees *
                  <input type="number" name="numberOfEmployees" value={form.numberOfEmployees} onChange={update} required min="0" max="100000" step="1" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700 sm:col-span-2">Specific Services Offered *
                  <textarea name="specificServicesOffered" value={form.specificServicesOffered} onChange={update} required maxLength={2000} rows={3} placeholder="List the specific services you offer" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700 sm:col-span-2">Service Description *
                  <textarea name="serviceDescription" value={form.serviceDescription} onChange={update} required maxLength={5000} rows={4} placeholder="Describe your services and relevant experience" className="input-field mt-1.5" />
                </label>
                <label className="text-sm font-bold text-slate-700 sm:col-span-2">Service Coverage Area *
                  <textarea name="serviceCoverageArea" value={form.serviceCoverageArea} onChange={update} required maxLength={1000} rows={2} placeholder="Areas served in Warangal / Hanamkonda" className="input-field mt-1.5" />
                </label>
              </div>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
              <div className="mb-6 flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><FileText className="h-5 w-5" aria-hidden="true" /></span>
                <div><h2 className="text-lg font-black text-blue-950">Business files</h2><p className="text-xs text-slate-500">Images: JPG, PNG, or WebP. Supporting documents may also be PDF.</p></div>
              </div>
              <div className="grid gap-5 md:grid-cols-2">
                <FileField id="businessLogo" label="Upload Business Logo" hint="Required · one image, up to 1 MB" accept={imageTypes} files={businessLogo ? [businessLogo] : []} required onChange={(event) => setBusinessLogo(event.target.files?.[0] || null)} />
                <FileField id="servicePhotos" label="Upload Service Photos" hint="Required · 1–5 images, up to 1 MB each" accept={imageTypes} files={servicePhotos} multiple required onChange={(event) => updateMultipleFiles(event, setServicePhotos, 'service photos')} />
                <div className="md:col-span-2">
                  <FileField id="documents" label="Upload Certificates / Documents (If Applicable)" hint="Optional · up to 5 images or PDFs, up to 1 MB each" accept={`${imageTypes},.pdf,application/pdf`} files={documents} multiple onChange={(event) => updateMultipleFiles(event, setDocuments, 'supporting documents')} />
                </div>
                <label className="text-sm font-bold text-slate-700 md:col-span-2">Additional Information
                  <textarea name="additionalInformation" value={form.additionalInformation} onChange={update} maxLength={3000} rows={3} className="input-field mt-1.5" />
                </label>
              </div>
              <p className="mt-5 text-xs leading-5 text-slate-500">Combined upload size is limited to 6 MB. Submitting creates a provider application for admin review; it does not change your hospital request account.</p>
              <button type="submit" disabled={submitting} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-900 px-5 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
                {submitting ? 'Submitting registration...' : 'Submit Hospital Service Registration'}
                {!submitting && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
              </button>
            </section>
          </form>
        )}
      </div>
    </div>
  );
}
