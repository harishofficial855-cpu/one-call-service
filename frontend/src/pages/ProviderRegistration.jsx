import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store';

const SERVICE_CATEGORIES = [
  'Haircut', 'Women Haircut', 'Plumber', 'Electrician', 'Water Tank Cleaning',
  'House Cleaning', 'Painting Service', 'Electronics Repair Service', 'Home Construction',
  'Chef', 'Security', 'Water Can', 'Tent Service', 'Goat Cutter', 'Chicken Cutter',
  'Yoga & Diet Teacher', 'Nurse', 'Physiotherapy', 'Food Diet Teacher', 'Caretaker', 'Other',
];
const INITIAL = {
  firstName: '', lastName: '', phone: '', email: '', serviceCategory: '',
  experience: '', location: '', description: '', password: '', confirmPassword: '',
};

export default function ProviderRegistration() {
  const [form, setForm] = useState(INITIAL);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const update = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/provider/register', form);
      login(data.user, data.token);
      navigate('/provider/dashboard', { replace: true });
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
          <p className="mt-2 text-sm text-slate-500">Your listing will be visible after admin approval.</p>
        </div>
        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="First Name" name="firstName" value={form.firstName} onChange={update} />
          <Field label="Last Name" name="lastName" value={form.lastName} onChange={update} />
          <Field label="Phone Number" name="phone" type="tel" value={form.phone} onChange={update} />
          <Field label="Email ID" name="email" type="email" value={form.email} onChange={update} />
          <label className="block text-sm font-bold text-slate-700">
            Service Category
            <select name="serviceCategory" value={form.serviceCategory} onChange={update} required className="input-field mt-1.5">
              <option value="">Select a category</option>
              {SERVICE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <Field label="Experience" name="experience" value={form.experience} onChange={update} placeholder="e.g. 3 years" />
          <Field label="Location" name="location" value={form.location} onChange={update} />
          <Field label="Create Password" name="password" type="password" value={form.password} onChange={update} />
          <Field label="Rewrite Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={update} />
          <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
            Description
            <textarea name="description" rows={4} maxLength={2000} required value={form.description} onChange={update} className="input-field mt-1.5" />
          </label>
          <button type="submit" disabled={loading} className="btn-primary py-3 sm:col-span-2">{loading ? 'Submitting...' : 'Submit for Approval'}</button>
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
