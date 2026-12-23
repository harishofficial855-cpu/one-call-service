import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, CheckCircle2, Clock3, MapPin, UserCircle } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store';
import { connectRealtime } from '../services/realtime';
import ProviderWorksManager from '../components/ProviderWorksManager';

const ACTIVE_STATUSES = ['Provider Assigned', 'On The Way', 'Service Started'];
const SERVICE_CATEGORIES = [
  'Plumber',
  'House Cleaning',
  'Water Tank Cleaning',
  'Painting Service',
  'Home Construction',
  'Electronics Repair Service',
  'Electrical Services',
  'Haircut',
  'Mutton Cutter',
  "Women's Haircut",
];

function formatDate(date) {
  return new Date(date).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export default function ProviderDashboard() {
  const account = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [provider, setProvider] = useState(null);
  const [serviceCategory, setServiceCategory] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyBookingId, setBusyBookingId] = useState('');
  const [liveAlertsEnabled, setLiveAlertsEnabled] = useState(false);
  const audioContextRef = useRef(null);

  const reloadBookings = useCallback(async () => {
    try {
      const { data } = await api.get('/providers/bookings');
      setBookings(data.bookings || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'We could not refresh your booking requests.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      api.get('/providers/bookings'),
      api.get('/providers/profile'),
    ]).then(([bookingsResult, providerResult]) => {
      if (!active) return;
      if (bookingsResult.status === 'fulfilled') {
        setBookings(bookingsResult.value.data.bookings || []);
      } else {
        setError(bookingsResult.reason.response?.data?.message || 'We could not load your assigned bookings.');
      }
      if (providerResult.status === 'fulfilled') {
        const profile = providerResult.value.data.provider || null;
        setProvider(profile);
        setServiceCategory(profile?.serviceCategory || '');
      } else if (providerResult.reason.response?.status !== 404) {
        setError((current) => current || 'We could not load your provider profile.');
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const socket = connectRealtime();
    if (!socket) return undefined;
    const refresh = (request) => {
      reloadBookings();
      if (liveAlertsEnabled && audioContextRef.current?.state === 'running') {
        const context = audioContextRef.current;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(0.08, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.2);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.2);
      }
      if (liveAlertsEnabled && 'Notification' in window && window.Notification.permission === 'granted') {
        new window.Notification('New service request', {
          body: `${request?.serviceName || 'A service'} is requested in ${request?.location?.city || 'your coverage area'}.`,
        });
      }
    };
    socket.on('booking:request', refresh);
    socket.on('notification:new', (notification) => {
      if (notification.type === 'Booking Created') reloadBookings();
    });
    socket.on('connect_error', () => setError('Live updates are unavailable. Your dashboard can still be refreshed manually.'));
    return () => socket.disconnect();
  }, [liveAlertsEnabled, reloadBookings]);

  useEffect(() => () => {
    audioContextRef.current?.close();
  }, []);

  const pendingCount = bookings.filter((booking) => booking.status === 'Pending' || booking.status === 'Confirmed').length;
  const activeCount = bookings.filter((booking) => ACTIVE_STATUSES.includes(booking.status)).length;
  const completedCount = bookings.filter((booking) => booking.status === 'Completed').length;

  const saveServiceCategory = async (event) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileError('');
    try {
      const { data } = await api.put('/providers', { serviceCategory });
      setProvider(data.provider);
    } catch (saveError) {
      setProfileError(saveError.response?.data?.message || 'We could not update your service category.');
    } finally {
      setSavingProfile(false);
    }
  };

  const updateBooking = async (booking, action, status) => {
    setBusyBookingId(booking._id);
    setError('');
    try {
      if (action === 'accept' || action === 'reject') {
        await api.post(`/providers/bookings/${action}`, { bookingId: booking._id });
      } else {
        await api.put(`/providers/bookings/${booking._id}/status`, { status });
      }
      await reloadBookings();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'The booking request could not be updated.');
    } finally {
      setBusyBookingId('');
    }
  };

  const enableLiveAlerts = async () => {
    if ('Notification' in window && window.Notification.permission === 'default') {
      await window.Notification.requestPermission();
    }
    if ('AudioContext' in window) {
      try {
        const context = new window.AudioContext();
        await context.resume();
        audioContextRef.current = context;
      } catch {
        setError('Sound alerts could not be enabled. Browser notifications may still work if permission is granted.');
      }
    }
    setLiveAlertsEnabled(true);
  };

  return (
    <section className="container-custom min-h-[60vh] py-8 sm:py-12">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">Provider account</p>
          <h1 className="mt-2 text-3xl font-extrabold text-slate-900 sm:text-4xl">Your dashboard</h1>
          <p className="mt-2 text-slate-600">Bookings and profile details from your One Call Service account.</p>
        </div>
        <div className="flex items-center gap-4">
          <Link to="/notifications" className="text-sm font-bold text-blue-700 hover:text-blue-900">View notifications</Link>
          <button type="button" onClick={() => { logout(); navigate('/provider/login', { replace: true }); }} className="text-sm font-bold text-slate-600 underline">Sign out</button>
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p>{error}</p>
          <button type="button" onClick={reloadBookings} className="mt-2 font-bold underline">Refresh booking requests</button>
        </div>
      )}
      {account?.approvalStatus && account.approvalStatus !== 'Approved' && (
        <p role="status" className="mb-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Provider registration status: <strong>{account.approvalStatus}</strong>. Public service listings will remain hidden until approval.
          {account.rejectionReason && <span className="block mt-1">Review note: {account.rejectionReason}</span>}
        </p>
      )}

      {provider && (
        <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-5 sm:flex-row sm:items-center">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-blue-700 shadow-sm"><UserCircle className="h-6 w-6" /></div>
          <div className="min-w-0 flex-1">
            <form onSubmit={saveServiceCategory} className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="sr-only" htmlFor="provider-service-category">Selected service category</label>
              <select
                id="provider-service-category"
                value={serviceCategory}
                onChange={(event) => setServiceCategory(event.target.value)}
                className="w-full max-w-xs rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm font-bold text-slate-900"
              >
                {SERVICE_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
              <button
                type="submit"
                disabled={savingProfile || serviceCategory === provider.serviceCategory}
                className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingProfile ? 'Saving...' : 'Save category'}
              </button>
            </form>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {provider.location && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4 text-blue-600" />{provider.location}</span>}
              {provider.experience && <span>{provider.experience} experience</span>}
            </div>
          </div>
          {provider.isVerified && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">Verified</span>}
        </div>
      )}
      {profileError && <p role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{profileError}</p>}

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { title: 'Pending', value: pendingCount, icon: Clock3 },
          { title: 'In progress', value: activeCount, icon: CalendarDays },
          { title: 'Completed', value: completedCount, icon: CheckCircle2 },
        ].map(({ title, value, icon: Icon }) => (
          <div key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-600">{title}</p>
              <Icon className="h-5 w-5 text-blue-600" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-extrabold text-slate-900">{loading ? '—' : value}</p>
          </div>
        ))}
      </div>

      <div className="mb-8">
        <ProviderWorksManager mode="provider" providerName={account?.name || 'Your service card'} />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-xl font-extrabold text-slate-900">Request board</h2>
          <p className="mt-1 text-sm text-slate-500">Eligible customer requests arrive here in real time. Contact details are shown after you accept.</p>
          {!liveAlertsEnabled && <button type="button" onClick={enableLiveAlerts} className="mt-3 rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50">Enable request sound and browser alerts</button>}
        </div>
        {loading ? (
          <div className="space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}</div>
        ) : bookings.length ? (
          <div className="space-y-3">
            {bookings.map((booking) => (
              <article key={booking._id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <h3 className="font-bold text-slate-900">{booking.serviceName || booking.serviceId?.name || 'Service booking'}</h3>
                    <p className="mt-1 text-xs text-slate-500">Booking ID: {booking.bookingId}</p>
                    {booking.customerDetails?.fullName && <p className="mt-2 text-sm text-slate-600">Customer: {booking.customerDetails.fullName}</p>}
                    {booking.instructions && <p className="mt-2 text-sm text-slate-600">Details: {booking.instructions}</p>}
                    {booking.location?.street && <p className="mt-2 text-sm text-slate-600">Address: {booking.location.street}, {booking.location.area}, {booking.location.city} {booking.location.pincode}</p>}
                  </div>
                  <span className={`w-fit rounded-full px-3 py-1 text-xs font-bold ${booking.status === 'Completed' ? 'bg-emerald-100 text-emerald-800' : booking.status === 'Cancelled' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'}`}>
                    {booking.status}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                  {booking.date && <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-blue-600" />{formatDate(booking.date)}</span>}
                  {booking.timeSlot && <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4 text-blue-600" />{booking.timeSlot}</span>}
                  {booking.location?.city && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-blue-600" />{booking.location.city}</span>}
                  {booking.providerId && booking.customerDetails?.phone && <a href={`tel:${booking.customerDetails.phone}`} className="font-semibold text-blue-700 hover:text-blue-900">{booking.customerDetails.phone}</a>}
                  {booking.finalAmount != null && <span className="font-bold text-slate-800">₹{booking.finalAmount}</span>}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {booking.status === 'Pending' && (
                    <>
                      <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, 'accept')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Accept request</button>
                      <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, 'reject')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Reject</button>
                    </>
                  )}
                  {booking.status === 'Provider Assigned' && <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, '', 'On The Way')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Mark on the way</button>}
                  {booking.status === 'On The Way' && <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, '', 'Service Started')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Start service</button>}
                  {booking.status === 'Service Started' && <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, '', 'Completed')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Complete service</button>}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center">
            <CalendarDays className="mx-auto h-8 w-8 text-blue-600" aria-hidden="true" />
            <h3 className="mt-3 font-bold text-slate-900">No assigned bookings yet</h3>
            <p className="mt-1 text-sm text-slate-600">When a booking is assigned to your provider account, it will appear here.</p>
          </div>
        )}
      </section>
    </section>
  );
}
