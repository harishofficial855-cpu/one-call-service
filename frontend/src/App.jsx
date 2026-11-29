import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Analytics } from '@vercel/analytics/react';
import { useAuthStore } from './store';

import Home from './pages/Home';
import Services from './pages/Services';
import ServiceDetails from './pages/ServiceDetails';
import Login from './pages/Login';
import Register from './pages/Register';
import RegisterProvider from './pages/RegisterProvider';
import CustomerDashboard from './pages/CustomerDashboard';
import MyBookings from './pages/MyBookings';
import Booking from './pages/Booking';
import BookingConfirmation from './pages/BookingConfirmation';
import Notifications from './pages/Notifications';
import ProviderDashboard from './pages/ProviderDashboard';
import AdminDashboard from './pages/AdminDashboard';
import AdminLogin from './pages/AdminLogin';
import AdminPasswordReset from './pages/AdminPasswordReset';
import Offers from './pages/Offers';
import About from './pages/About';
import Contact from './pages/Contact';
import NotFound from './pages/NotFound';

import Navbar from './components/Navbar';
import Footer from './components/Footer';
import AIChatbot from './components/AIChatbot';
import AnalyticsTracker from './components/AnalyticsTracker';
import HospitalPortal from './pages/HospitalPortal';
import HospitalAuth from './pages/HospitalAuth';
import HospitalServiceProviderRegistration from './pages/HospitalServiceProviderRegistration';
import { getHospitalToken } from './services/hospitalSession';

const ProtectedRoute = ({ children, requiredRole }) => {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  if (!user) return <Navigate to={requiredRole === 'admin' ? '/admin' : '/login'} state={{ from: location }} replace />;
  if (requiredRole && user.role !== requiredRole) return <Navigate to="/" />;
  return children;
};

const AdminPortal = () => {
  const user = useAuthStore((state) => state.user);
  if (user?.role === 'admin') return <AdminDashboard />;
  if (user) return <Navigate to="/" replace />;
  return <AdminLogin />;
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
      <AnalyticsTracker />
      <div className="flex flex-col min-h-screen">
        {!hospitalPortal && <Navbar />}
        <main className={hospitalPortal ? 'flex-grow' : 'flex-grow pb-20 md:pb-0'}>
          <Routes>
            {/* Public */}
            <Route path="/" element={<Home />} />
            <Route path="/services" element={<Services />} />
            <Route path="/services/:id" element={<ServiceDetails />} />
            <Route path="/booking" element={<ProtectedRoute requiredRole="customer"><Booking /></ProtectedRoute>} />
            <Route path="/booking/confirmation/:bookingId" element={<ProtectedRoute requiredRole="customer"><BookingConfirmation /></ProtectedRoute>} />
            <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/about" element={<About />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/register-provider" element={<RegisterProvider />} />

            {/* Separate hospital portal and authentication */}
            <Route path="/hospital" element={<HospitalPortal />} />
            <Route path="/hospital/login" element={<HospitalAuth />} />
            <Route path="/hospital/register" element={<HospitalAuth />} />
            <Route path="/hospital/provider-register" element={<HospitalServiceProviderRegistration />} />
            <Route path="/hospital/requests" element={<HospitalProtectedRoute><HospitalPortal /></HospitalProtectedRoute>} />
            <Route path="/hospital/profile" element={<HospitalProtectedRoute><HospitalPortal /></HospitalProtectedRoute>} />

            {/* Auth */}
            {!user && (
              <>
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
              </>
            )}

            {/* Customer */}
            <Route path="/dashboard" element={<ProtectedRoute requiredRole="customer"><CustomerDashboard /></ProtectedRoute>} />
            <Route path="/my-bookings" element={<ProtectedRoute requiredRole="customer"><MyBookings /></ProtectedRoute>} />

            {/* Provider */}
            <Route path="/provider/dashboard" element={<ProtectedRoute requiredRole="provider"><ProviderDashboard /></ProtectedRoute>} />

            {/* Admin */}
            <Route path="/admin" element={<AdminPortal />} />
            <Route path="/admin/forgot-password" element={<AdminPasswordReset />} />
            <Route path="/admin/dashboard" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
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
