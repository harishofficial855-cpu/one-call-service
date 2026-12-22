import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { useAuthStore } from './store';

// Always-loaded layout components (small, needed on every page)
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AIChatbot from './components/AIChatbot';
import AnalyticsTracker from './components/AnalyticsTracker';
import PageMetadata from './seo/PageMetadata';
import { getHospitalToken } from './services/hospitalSession';

// Lazy-loaded pages — each becomes its own chunk
const Home = lazy(() => import('./pages/Home'));
const Services = lazy(() => import('./pages/Services'));
const ServiceDetails = lazy(() => import('./pages/ServiceDetails'));
const ServiceAreaPage = lazy(() => import('./pages/ServiceAreaPage'));
const CategoryLandingPage = lazy(() => import('./pages/CategoryLandingPage'));
const CategoryShowcaseService = lazy(() => import('./pages/CategoryShowcaseService'));
const Doctors = lazy(() => import('./pages/Doctors'));
const Offers = lazy(() => import('./pages/Offers'));
const About = lazy(() => import('./pages/About'));
const Contact = lazy(() => import('./pages/Contact'));

const PortalLogin = lazy(() => import('./pages/PortalLogin'));
const LoginSelection = lazy(() => import('./pages/LoginSelection'));
const CustomerRegistration = lazy(() => import('./pages/CustomerRegistration'));
const ProviderRegistration = lazy(() => import('./pages/ProviderRegistration'));
const ProviderRegistrationPayment = lazy(() => import('./pages/ProviderRegistrationPayment'));
const DoctorAuth = lazy(() => import('./pages/DoctorAuth'));
const DoctorDashboard = lazy(() => import('./pages/DoctorDashboard'));

const CustomerDashboard = lazy(() => import('./pages/CustomerDashboard'));
const MyBookings = lazy(() => import('./pages/MyBookings'));
const Memberships = lazy(() => import('./pages/Memberships'));
const ComplaintCenter = lazy(() => import('./pages/ComplaintCenter'));
const Booking = lazy(() => import('./pages/Booking'));
const BookingConfirmation = lazy(() => import('./pages/BookingConfirmation'));
const Notifications = lazy(() => import('./pages/Notifications'));

const ProviderDashboard = lazy(() => import('./pages/ProviderDashboard'));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));
const AdminLogin = lazy(() => import('./pages/AdminLogin'));
const AdminPasswordReset = lazy(() => import('./pages/AdminPasswordReset'));

const HospitalPortal = lazy(() => import('./pages/HospitalPortal'));
const HospitalAuth = lazy(() => import('./pages/HospitalAuth'));
const HospitalServiceProviderRegistration = lazy(() => import('./pages/HospitalServiceProviderRegistration'));

const NotFound = lazy(() => import('./pages/NotFound'));

// Named exports from CustomerPasswordReset need special handling
const LazyRequestPasswordReset = lazy(() =>
  import('./pages/CustomerPasswordReset').then((m) => ({ default: m.RequestPasswordReset }))
);
const LazyResetCustomerPassword = lazy(() =>
  import('./pages/CustomerPasswordReset').then((m) => ({ default: m.ResetCustomerPassword }))
);

const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="w-8 h-8 border-4 border-amber-400 border-t-transparent rounded-full animate-spin" />
  </div>
);

const ProtectedRoute = ({ children, requiredRole }) => {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  const loginPath = requiredRole === 'admin'
    ? '/admin'
    : requiredRole === 'provider'
      ? '/provider/login'
      : requiredRole === 'doctor'
        ? '/doctor/login'
        : '/customer/login';
  if (!user) return <Navigate to={loginPath} state={{ from: location }} replace />;
  if (requiredRole && user.role !== requiredRole) return <Navigate to="/" replace />;
  return children;
};

const AdminPortal = () => {
  const user = useAuthStore((state) => state.user);
  if (user?.role === 'admin') return <AdminDashboard />;
  if (user?.role === 'provider') return <Navigate to="/provider/dashboard" replace />;
  if (user?.role === 'doctor') return <Navigate to="/doctor/dashboard" replace />;
  if (user?.role === 'customer') return <Navigate to="/" replace />;
  return <AdminLogin />;
};

const HomeRoute = () => {
  const user = useAuthStore((state) => state.user);
  if (user?.role === 'provider') return <Navigate to="/provider/dashboard" replace />;
  if (user?.role === 'doctor') return <Navigate to="/doctor/dashboard" replace />;
  if (user?.role === 'admin') return <Navigate to="/admin/dashboard" replace />;
  if (!user && getHospitalToken()) return <Navigate to="/hospital" replace />;
  return <Home />;
};

const HospitalProtectedRoute = ({ children }) => {
  const location = useLocation();
  if (!getHospitalToken()) {
    return <Navigate to="/hospital/login" state={{ from: location }} replace />;
  }
  return children;
};

function AppLayout({ user }) {
  const { pathname } = useLocation();
  const hospitalPortal = pathname.startsWith('/hospital');
  return (
    <>
      <PageMetadata />
      <AnalyticsTracker />
      <div className="flex flex-col min-h-screen">
        {!hospitalPortal && <Navbar />}
        <main className={hospitalPortal ? 'flex-grow' : 'flex-grow pb-20 md:pb-0'}>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public */}
              <Route path="/" element={<HomeRoute />} />
              <Route path="/services" element={<Services />} />
              <Route path="/doctors" element={<Doctors />} />
              <Route path="/forgot-password" element={<LazyRequestPasswordReset />} />
              <Route path="/reset-password/:token" element={<LazyResetCustomerPassword />} />
              <Route path="/local-services/:slug" element={<ServiceAreaPage />} />
              <Route path="/category/:slug/service/:serviceId" element={<CategoryShowcaseService />} />
              <Route path="/category/:slug/:gender" element={<CategoryLandingPage />} />
              <Route path="/category/:slug" element={<CategoryLandingPage />} />
              <Route path="/services/:id" element={<ServiceDetails />} />
              <Route path="/booking" element={<ProtectedRoute requiredRole="customer"><Booking /></ProtectedRoute>} />
              <Route path="/booking/confirmation/:bookingId" element={<ProtectedRoute requiredRole="customer"><BookingConfirmation /></ProtectedRoute>} />
              <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
              <Route path="/offers" element={<Offers />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/login" element={<LoginSelection />} />
              <Route path="/register-provider" element={<ProviderRegistration />} />
              <Route path="/provider/register" element={<ProviderRegistration />} />
              <Route path="/provider/registration/payment" element={<ProviderRegistrationPayment />} />

              {/* Hospital portal */}
              <Route path="/hospital" element={<HospitalPortal />} />
              <Route path="/hospital/login" element={<HospitalAuth />} />
              <Route path="/hospital/register" element={<HospitalAuth />} />
              <Route path="/hospital/provider-register" element={<HospitalServiceProviderRegistration />} />
              <Route path="/hospital/requests" element={<Navigate to="/hospital" replace />} />
              <Route path="/hospital/profile" element={<HospitalProtectedRoute><HospitalPortal /></HospitalProtectedRoute>} />

              {/* Auth */}
              {!user && (
                <>
                  <Route path="/customer/login" element={<PortalLogin role="customer" />} />
                  <Route path="/provider/login" element={<PortalLogin role="provider" />} />
                  <Route path="/register" element={<CustomerRegistration />} />
                  <Route path="/customer/register" element={<CustomerRegistration />} />
                  <Route path="/doctor/login" element={<DoctorAuth />} />
                  <Route path="/doctor/register" element={<DoctorAuth />} />
                </>
              )}

              {/* Customer */}
              <Route path="/dashboard" element={<ProtectedRoute requiredRole="customer"><CustomerDashboard /></ProtectedRoute>} />
              <Route path="/my-bookings" element={<ProtectedRoute requiredRole="customer"><MyBookings /></ProtectedRoute>} />
              <Route path="/memberships" element={<ProtectedRoute requiredRole="customer"><Memberships /></ProtectedRoute>} />
              <Route path="/complaints" element={<ProtectedRoute><ComplaintCenter /></ProtectedRoute>} />

              {/* Provider */}
              <Route path="/provider/dashboard" element={<ProtectedRoute requiredRole="provider"><ProviderDashboard /></ProtectedRoute>} />
              <Route path="/doctor/dashboard" element={<ProtectedRoute requiredRole="doctor"><DoctorDashboard /></ProtectedRoute>} />

              {/* Admin */}
              <Route path="/admin" element={<AdminPortal />} />
              <Route path="/admin/forgot-password" element={<AdminPasswordReset />} />
              <Route path="/admin/dashboard" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </main>
        {!hospitalPortal && <Footer />}
        {!hospitalPortal && <AIChatbot />}
        <Analytics />
      </div>
    </>
  );
}

export default function App() {
  const user = useAuthStore((state) => state.user);

  return (
    <BrowserRouter>
      <AppLayout user={user} />
    </BrowserRouter>
  );
}
