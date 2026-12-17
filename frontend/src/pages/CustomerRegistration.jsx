import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store';

const INITIAL = { firstName: '', lastName: '', phone: '', email: '', password: '', confirmPassword: '' };

export default function CustomerRegistration() {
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
      const { data } = await api.post('/auth/register', {
        ...form,
        name: `${form.firstName.trim()} ${form.lastName.trim()}`,
        role: 'customer',
      });
      login(data.user, data.token);
      navigate('/', { replace: true });
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[75vh] bg-blue-50 px-4 py-10">
      <section className="mx-auto max-w-xl rounded-3xl border border-blue-100 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-7 text-center">
          <img src="/logo.png" alt="One Call Service" className="mx-auto mb-3 h-14 w-14 rounded-xl object-contain" />
          <h1 className="text-3xl font-black text-blue-950">Create Customer Account</h1>
          <p className="mt-2 text-sm text-slate-500">Join One Call Service and book local services.</p>
        </div>
        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First Name" name="firstName" value={form.firstName} onChange={update} autoComplete="given-name" />
            <Field label="Last Name" name="lastName" value={form.lastName} onChange={update} autoComplete="family-name" />
          </div>
          <Field label="Phone Number" name="phone" type="tel" value={form.phone} onChange={update} autoComplete="tel" />
          <Field label="Email ID" name="email" type="email" value={form.email} onChange={update} autoComplete="email" />
          <Field label="Create Password" name="password" type="password" value={form.password} onChange={update} autoComplete="new-password" />
          <Field label="Rewrite Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={update} autoComplete="new-password" />
          <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? 'Creating account...' : 'Create Account'}</button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered? <Link to="/customer/login" className="font-bold text-blue-700">Customer login</Link>
        </p>
      </section>
    </main>
  );
}

function Field({ label, name, value, onChange, type = 'text', autoComplete }) {
  return (
    <label className="block text-sm font-bold text-slate-700">
      {label}
      <input name={name} type={type} required maxLength={254} value={value} onChange={onChange} autoComplete={autoComplete} className="input-field mt-1.5" />
    </label>
  );
}
