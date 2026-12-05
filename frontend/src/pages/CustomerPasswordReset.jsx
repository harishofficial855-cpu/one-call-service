import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../services/api';

export function RequestPasswordReset() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/password-reset/request', { email });
      setMessage(data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to request a password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ResetLayout title="Forgot password">
      {message && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-bold text-slate-700">Email ID<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="input-field mt-1.5" /></label>
        <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? 'Sending...' : 'Send reset link'}</button>
      </form>
      <Link to="/customer/login" className="mt-5 block text-center text-sm font-bold text-blue-700">Back to customer login</Link>
    </ResetLayout>
  );
}

export function ResetCustomerPassword() {
  const { token } = useParams();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (password !== confirmPassword) return setError('Passwords do not match.');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/password-reset/confirm', { token, password, confirmPassword });
      setMessage(data.message);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to reset your password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ResetLayout title="Set a new password">
      {message && <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!message && <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-bold text-slate-700">New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} className="input-field mt-1.5" /></label>
        <label className="block text-sm font-bold text-slate-700">Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="input-field mt-1.5" /></label>
        <button type="submit" disabled={loading} className="btn-primary w-full py-3">{loading ? 'Updating...' : 'Update password'}</button>
      </form>}
      <Link to="/customer/login" className="mt-5 block text-center text-sm font-bold text-blue-700">Customer login</Link>
    </ResetLayout>
  );
}

function ResetLayout({ title, children }) {
  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-blue-100 bg-white p-8 shadow-xl">
        <img src="/logo.png" alt="One Call Service" className="mx-auto mb-4 h-14 w-14 rounded-xl object-contain" />
        <h1 className="mb-6 text-center text-2xl font-black text-blue-950">{title}</h1>
        {children}
      </section>
    </main>
  );
}
