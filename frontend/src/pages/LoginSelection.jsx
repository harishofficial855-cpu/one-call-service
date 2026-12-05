import { ArrowRight, Briefcase, Building2, Stethoscope, User } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { useAuthStore } from '../store';
import { getHospitalToken } from '../services/hospitalSession';

const portals = [
  {
    title: 'Customer Login',
    description: 'Find services, book and manage requests.',
    to: '/customer/login',
    registerTo: '/register',
    registerLabel: 'Create an Account',
    icon: User,
  },
  {
    title: 'Service Provider Login',
    description: 'Manage your services, listings and bookings.',
    to: '/provider/login',
    registerTo: '/register-provider',
    registerLabel: 'Register as a Provider',
    icon: Briefcase,
  },
  {
    title: 'Doctor Login',
    description: 'Access your doctor profile and availability.',
    to: '/doctor/login',
    registerTo: '/doctor/register',
    registerLabel: 'Doctor Registration',
    icon: Stethoscope,
  },
  {
    title: 'Hospital Login',
    description: 'Manage hospital service requirements and requests.',
    to: '/hospital/login',
    registerTo: '/hospital/register',
    registerLabel: 'Hospital Registration',
    icon: Building2,
  },
];

export default function LoginSelection() {
  const user = useAuthStore((state) => state.user);

  // Auto-redirect authenticated users to their corresponding dashboard
  if (user?.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (user?.role === 'provider') return <Navigate to="/provider/dashboard" replace />;
  if (user?.role === 'doctor') return <Navigate to="/doctor/dashboard" replace />;
  if (user?.role === 'customer') return <Navigate to="/" replace />;
  if (getHospitalToken()) return <Navigate to="/hospital" replace />;

  return (
    <main className="min-h-[85vh] bg-gradient-to-br from-blue-950 via-blue-900 to-slate-950 px-4 py-12 flex items-center justify-center">
      <div className="mx-auto max-w-4xl w-full">
        {/* Header */}
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <img
            src="/logo.png"
            alt="One Call Service"
            className="mx-auto mb-4 h-20 w-20 rounded-2xl bg-white object-contain p-2 shadow-xl"
          />
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-blue-200">
            One Call. Every Service.
          </p>
          <h1 className="mt-3 text-3xl font-black text-white sm:text-4xl">
            Welcome Back!
          </h1>
          <p className="mt-2 text-base font-semibold text-blue-200">
            Select Login Type
          </p>
        </div>

        {/* Four Separate Login Options */}
        <div className="grid gap-5 sm:grid-cols-2">
          {portals.map(({ title, description, to, registerTo, registerLabel, icon: Icon }) => (
            <div
              key={to}
              className="group flex flex-col justify-between rounded-2xl border border-white/15 bg-white/95 p-6 shadow-xl backdrop-blur-sm transition duration-200 hover:-translate-y-1 hover:border-blue-300 hover:shadow-2xl"
            >
              <Link to={to} className="flex items-start gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-800 group-hover:bg-blue-700 group-hover:text-white transition">
                  <Icon className="h-7 w-7" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xl font-black text-blue-950 group-hover:text-blue-700 transition">
                    {title}
                  </span>
                  <span className="mt-1 block text-xs font-medium text-slate-600 leading-relaxed">
                    {description}
                  </span>
                </span>
                <ArrowRight className="h-5 w-5 shrink-0 text-blue-600 transition group-hover:translate-x-1" />
              </Link>

              <div className="mt-5 border-t border-slate-200 pt-3 flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">New here?</span>
                <Link
                  to={registerTo}
                  className="font-bold text-blue-700 hover:text-blue-900 underline underline-offset-2"
                >
                  {registerLabel} →
                </Link>
              </div>
            </div>
          ))}
        </div>

        <p className="mt-8 text-center text-xs font-medium text-slate-400">
          Administrator account?{' '}
          <Link to="/admin" className="font-bold text-white underline underline-offset-4 hover:text-blue-200">
            Admin sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
