import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

const INITIAL = {
  firstName: '', lastName: '', phone: '', email: '', serviceCategory: '',
  experience: '', location: '', description: '', password: '', confirmPassword: '',
};

const INITIAL_FILES = {
  profilePhoto: null,
};

export default function ProviderRegistration() {
  const [form, setForm] = useState(INITIAL);
  const [files, setFiles] = useState(INITIAL_FILES);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    let active = true;
    api.get('/services/categories')
      .then(({ data }) => { if (active) setCategories(data.categories || []); })
      .catch(() => { if (active) setError('Service categories could not be loaded. Please try again.'); });
    return () => { active = false; };
  }, []);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setError('');
    setSuccess('');
  };

  const updateFile = (event) => {
    const file = event.target.files?.[0] || null;
    const maximumBytes = 1024 * 1024;
    if (file && file.size > maximumBytes) {
      event.target.value = '';
      setFiles((current) => ({ ...current, [event.target.name]: null }));
      setError('Profile image must be smaller than 1 MB.');
      return;
    }
    setFiles((current) => ({ ...current, [event.target.name]: file }));
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError('');
    setSuccess('');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');

    setLoading(true);
    const payload = new FormData();
    Object.entries(form).forEach(([key, value]) => payload.append(key, value));
    Object.entries(files).forEach(([key, file]) => {
      if (file) payload.append(key, file);
    });

    try {
      const { data } = await api.post('/auth/provider/register', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSuccess(data.message || 'Provider application submitted for admin review.');
      formElement.reset();
      setForm(INITIAL);
      setFiles(INITIAL_FILES);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Provider registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[75vh] bg-blue-50 px-4 py-10">
      <section className="mx-auto max-w-3xl rounded-3xl border border-blue-100 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-7 text-center">
          <img src="/logo.png" alt="One Call Service" className="mx-auto mb-3 h-14 w-14 rounded-xl object-contain" />
          <h1 className="text-3xl font-black text-blue-950">Service Provider Registration</h1>
          <p className="mt-2 text-sm text-slate-500">Submit your details for admin review. You can sign in after your application is approved.</p>
        </div>
        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {success && (
          <div role="status" className="mb-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-bold">{success}</p>
            <Link to="/provider/login" className="mt-2 inline-block font-bold underline">Provider login</Link>
          </div>
        )}
        <form onSubmit={submit} className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-blue-900">Personal details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First Name" name="firstName" value={form.firstName} onChange={update} />
              <Field label="Last Name" name="lastName" value={form.lastName} onChange={update} />
              <Field label="Mobile Number" name="phone" type="tel" value={form.phone} onChange={update} placeholder="9876543210 or +91 9876543210" />
              <Field label="Email ID" name="email" type="email" value={form.email} onChange={update} />
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-blue-900">Service details</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700">
                Service Category
                <select name="serviceCategory" value={form.serviceCategory} onChange={update} required className="input-field mt-1.5">
                  <option value="">Select a category</option>
                  {categories.map((category) => <option key={category}>{category}</option>)}
                </select>
              </label>
              <Field label="Experience" name="experience" value={form.experience} onChange={update} placeholder="e.g. 3 years" />
              <Field label="Location" name="location" value={form.location} onChange={update} />
              <FileField label="Profile Image (optional)" name="profilePhoto" accept="image/jpeg,image/png,image/webp" onChange={updateFile} />
              <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
                Description
                <textarea name="description" rows={4} maxLength={2000} required value={form.description} onChange={update} className="input-field mt-1.5" />
              </label>
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
            <h2 className="mb-4 text-sm font-extrabold uppercase tracking-wide text-blue-900">Account security</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Create Password" name="password" type="password" value={form.password} onChange={update} />
              <Field label="Confirm Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={update} />
            </div>
          </section>
          <button type="submit" disabled={loading} className="btn-primary w-full py-3">
            {loading ? 'Submitting application...' : 'Submit Provider Application'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered? <Link to="/provider/login" className="font-bold text-blue-700">Provider login</Link>
        </p>
      </section>
    </main>
  );
}

function Field({ label, name, value, onChange, type = 'text', placeholder }) {
  return (
    <label className="block text-sm font-bold text-slate-700">
      {label}
      <input name={name} type={type} required minLength={name.includes('assword') ? 8 : undefined} maxLength={200} value={value} onChange={onChange} placeholder={placeholder} className="input-field mt-1.5" />
    </label>
  );
}

function FileField({ label, name, accept, onChange }) {
  return (
    <label className="block text-sm font-bold text-slate-700">
      {label}
      <input name={name} type="file" accept={accept} onChange={onChange} className="input-field mt-1.5 text-xs" />
    </label>
  );
}
