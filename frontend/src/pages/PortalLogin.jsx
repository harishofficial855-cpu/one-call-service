import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store';

const PORTALS = {
  customer: { title: 'Customer Login', endpoint: '/auth/customer/login', register: '/register', destination: '/' },
  provider: { title: 'Service Provider Login', endpoint: '/auth/provider/login', register: '/register-provider', destination: '/provider/dashboard' },
};

function GoogleSignIn({ onCredential, disabled }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const [unavailable, setUnavailable] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) {
      setUnavailable(true);
      return undefined;
    }
    let active = true;
    const renderButton = () => {
      if (!active || !window.google?.accounts?.id || !containerRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => callbackRef.current(response.credential),
      });
      window.google.accounts.id.renderButton(containerRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 360,
      });
    };
    const existing = document.querySelector('script[data-google-identity]');
    if (existing) {
      existing.addEventListener('load', renderButton, { once: true });
      renderButton();
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentity = 'true';
      script.onload = renderButton;
      script.onerror = () => setUnavailable(true);
      document.head.appendChild(script);
    }
    return () => { active = false; };
  }, [clientId]);

  if (!clientId || unavailable) {
    return <p className="text-center text-xs text-slate-500">Google sign-in is unavailable until configured by the administrator.</p>;
  }
  return <div ref={containerRef} className={disabled ? 'pointer-events-none opacity-60' : 'flex justify-center'} />;
}

export default function PortalLogin({ role = 'customer' }) {
  const portal = PORTALS[role];
  const [form, setForm] = useState({ email: '', password: '' });
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((state) => state.login);
  const isCustomer = role === 'customer';

  const finishLogin = (user, token) => {
    login(user, token);
    const returnTo = location.state?.from;
    navigate(returnTo?.pathname || portal.destination, {
      state: returnTo?.state,
      replace: true,
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post(portal.endpoint, form);
      finishLogin(data.user, data.token);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to sign in. Check your details and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/auth/google', { credential });
      finishLogin(data.user, data.token);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const googleCallback = useRef(handleGoogleCredential);
  googleCallback.current = handleGoogleCredential;
  const onGoogleCredential = (credential) => googleCallback.current(credential);

  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-md rounded-3xl border border-blue-100 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-7 text-center">
          <img src="/logo.png" alt="One Call Service" className="mx-auto mb-4 h-14 w-14 rounded-xl object-contain" />
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">One Call. Every Service.</p>
          <h1 className="mt-2 text-3xl font-black text-blue-950">{portal.title}</h1>
        </div>
        {error && <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm font-bold text-slate-700">
            Email ID
            <span className="relative mt-1.5 block">
              <Mail className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className="input-field pl-10" placeholder="you@example.com" />
            </span>
          </label>
          <label className="block text-sm font-bold text-slate-700">
            Password
            <span className="relative mt-1.5 block">
              <Lock className="absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
              <input type={visible ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className="input-field pl-10 pr-12" placeholder="Your password" />
              <button type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? 'Hide password' : 'Show password'} className="absolute right-3 top-3 text-slate-500">
                {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </span>
          </label>
          {isCustomer && <div className="text-right"><Link to="/forgot-password" className="text-sm font-semibold text-blue-700 hover:text-blue-900">Forgot password?</Link></div>}
          <button type="submit" disabled={loading} className="btn-primary flex w-full items-center justify-center gap-2 py-3">
            {loading ? 'Signing in...' : 'Login'} {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
        {isCustomer && (
          <>
            <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />OR<span className="h-px flex-1 bg-slate-200" /></div>
            <GoogleSignIn onCredential={onGoogleCredential} disabled={loading} />
          </>
        )}
        <p className="mt-6 text-center text-sm text-slate-600">
          No account? <Link to={portal.register} className="font-bold text-blue-700 hover:text-blue-900">Create an account</Link>
        </p>
        <Link to="/login" className="mt-4 block text-center text-xs font-semibold text-slate-500 hover:text-blue-800">Choose a different portal</Link>
      </section>
    </main>
  );
}
