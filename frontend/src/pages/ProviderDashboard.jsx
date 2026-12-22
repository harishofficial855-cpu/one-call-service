import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarDays, CheckCircle2, Clock3, MapPin, UserCircle } from 'lucide-react';
import api from '../services/api';
import { useAuthStore } from '../store';
import { connectRealtime } from '../services/realtime';
import ProviderServicesPanel from '../components/ProviderServicesPanel';

const ACTIVE_STATUSES = ['Accepted', 'Provider Assigned', 'On The Way', 'Service Started'];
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

const AVAILABILITY_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const defaultAvailability = () => ({
  durationMinutes: 60,
  slotIntervalMinutes: 30,
  temporarilyDisabled: false,
  schedule: Object.fromEntries(AVAILABILITY_DAYS.map((day) => [
    day,
    { available: day !== 'tuesday', start: '09:00', end: '18:00', breaks: [] },
  ])),
});

export default function ProviderDashboard() {
  const account = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [provider, setProvider] = useState(null);
  const [serviceCategory, setServiceCategory] = useState('');
  const [serviceCategories, setServiceCategories] = useState(SERVICE_CATEGORIES);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyBookingId, setBusyBookingId] = useState('');
  const [liveAlertsEnabled, setLiveAlertsEnabled] = useState(false);
  const audioContextRef = useRef(null);
  const [availability, setAvailability] = useState(null);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [blockedDate, setBlockedDate] = useState('');
  const [blockedTime, setBlockedTime] = useState('');
  const [blockMessage, setBlockMessage] = useState('');
  const [earnings, setEarnings] = useState(null);
  const [quotationDrafts, setQuotationDrafts] = useState({});
  const [quotationError, setQuotationError] = useState('');
  const [quotationBusyId, setQuotationBusyId] = useState('');
  const [payoutForm, setPayoutForm] = useState({ payoutType: 'bank', accountHolderName: '', accountNumber: '', ifsc: '', upiVpa: '', pan: '', aadhar: '', license: '', passport: '', voterId: '' });
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [payoutMessage, setPayoutMessage] = useState('');
  const [payoutError, setPayoutError] = useState('');

  const reloadBookings = useCallback(async () => {
    try {
      const { data } = await api.get('/providers/bookings');
      setBookings(data.bookings || []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'We could not refresh your booking requests.');
    }
  }, []);

  const submitQuotation = async (event, booking) => {
    event.preventDefault();
    const draft = quotationDrafts[booking._id] || {};
    setQuotationBusyId(booking._id);
    setQuotationError('');
    try {
      await api.post(`/providers/bookings/${booking._id}/quotation`, {
        amount: Number(draft.amount),
        note: draft.note || '',
      });
      await reloadBookings();
    } catch (requestError) {
      setQuotationError(requestError.response?.data?.message || 'Inspection quotation could not be submitted.');
    } finally {
      setQuotationBusyId('');
    }
  };

  const savePayoutDetails = async (event) => {
    event.preventDefault();
    setPayoutBusy(true);
    setPayoutError('');
    setPayoutMessage('');
    try {
      const bankDetails = payoutForm.payoutType === 'upi'
        ? { accountHolderName: payoutForm.accountHolderName, upiVpa: payoutForm.upiVpa }
        : { accountHolderName: payoutForm.accountHolderName, accountNumber: payoutForm.accountNumber, ifsc: payoutForm.ifsc };
      const documents = {
        pan: payoutForm.pan,
        aadhar: payoutForm.aadhar,
        license: payoutForm.license,
        passport: payoutForm.passport,
        voterId: payoutForm.voterId,
      };
      const { data } = await api.put('/providers', { bankDetails, documents });
      setProvider(data.provider);
      setPayoutMessage('Payout and identity details saved securely.');
    } catch (requestError) {
      setPayoutError(requestError.response?.data?.message || 'Payout details could not be saved.');
    } finally {
      setPayoutBusy(false);
    }
  };

  const onboardCashfree = async () => {
    setPayoutBusy(true);
    setPayoutError('');
    setPayoutMessage('');
    try {
      const { data } = await api.post('/providers/cashfree/vendor');
      setProvider((current) => ({ ...current, cashfreeVendorId: data.vendorId, cashfreeVendorStatus: data.status }));
      setPayoutMessage(data.message);
    } catch (requestError) {
      setPayoutError(requestError.response?.data?.message || 'Cashfree vendor onboarding could not be submitted.');
    } finally {
      setPayoutBusy(false);
    }
  };

  const refreshCashfreeVendor = async () => {
    setPayoutBusy(true);
    setPayoutError('');
    try {
      const { data } = await api.get('/providers/cashfree/vendor');
      setProvider((current) => ({ ...current, cashfreeVendorId: data.vendorId, cashfreeVendorStatus: data.status }));
      setPayoutMessage(`Cashfree vendor status: ${data.status}.`);
    } catch (requestError) {
      setPayoutError(requestError.response?.data?.message || 'Cashfree vendor status could not be refreshed.');
    } finally {
      setPayoutBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.get('/services/categories')
      .then(({ data }) => { if (active && Array.isArray(data.categories)) setServiceCategories(data.categories); })
      .catch(() => { if (active) setProfileError('Service categories could not be refreshed.'); });
    Promise.allSettled([
      api.get('/providers/bookings'),
      api.get('/providers/profile'),
      api.get('/providers/availability'),
      api.get('/providers/earnings'),
    ]).then(([bookingsResult, providerResult, availabilityResult, earningsResult]) => {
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
        setPayoutForm((current) => ({
          ...current,
          ...(profile?.bankDetails || {}),
          ...(profile?.documents || {}),
          payoutType: profile?.bankDetails?.upiVpa ? 'upi' : 'bank',
        }));
      } else if (providerResult.reason.response?.status !== 404) {
        setError((current) => current || 'We could not load your provider profile.');
      }
      if (availabilityResult.status === 'fulfilled') {
        setAvailability(availabilityResult.value.data.availability || defaultAvailability());
      } else if (availabilityResult.reason.response?.status !== 404) {
        setError((current) => current || availabilityResult.reason.response?.data?.message || 'We could not load provider availability.');
      }
      if (earningsResult.status === 'fulfilled') {
        setEarnings(earningsResult.value.data);
      } else if (earningsResult.reason.response?.status !== 404) {
        setError((current) => current || earningsResult.reason.response?.data?.message || 'We could not load provider earnings.');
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

  const updateAvailabilityField = (day, field, value) => {
    setAvailability((current) => {
      const base = current || defaultAvailability();
      return {
        ...base,
        schedule: {
          ...base.schedule,
          [day]: { ...(base.schedule?.[day] || { available: false, start: '09:00', end: '18:00', breaks: [] }), [field]: value },
        },
      };
    });
  };

  const updateAvailabilityBreak = (day, field, value) => {
    setAvailability((current) => {
      const base = current || defaultAvailability();
      const daySchedule = base.schedule?.[day] || { available: false, start: '09:00', end: '18:00', breaks: [] };
      const pause = { start: daySchedule.breaks?.[0]?.start || '', end: daySchedule.breaks?.[0]?.end || '' };
      pause[field] = value;
      return {
        ...base,
        schedule: {
          ...base.schedule,
          [day]: { ...daySchedule, breaks: pause.start || pause.end ? [pause] : [] },
        },
      };
    });
  };

  const blockAvailability = async (event) => {
    event.preventDefault();
    setBlockMessage('');
    try {
      const { data } = await api.post('/providers/availability/block-slot', {
        date: blockedDate,
        timeSlot: blockedTime,
      });
      setBlockMessage(data.message || (blockedTime ? 'Time slot blocked.' : 'Holiday blocked.'));
      setBlockedDate('');
      setBlockedTime('');
    } catch (requestError) {
      setBlockMessage(requestError.response?.data?.message || 'Could not block this date or time.');
    }
  };

  const saveAvailability = async (event) => {
    event.preventDefault();
    setAvailabilitySaving(true);
    setError('');
    try {
      const current = availability || defaultAvailability();
      const payload = {
        ...current,
        schedule: Object.fromEntries(AVAILABILITY_DAYS.map((day) => [
          day,
          {
            ...current.schedule[day],
            breaks: (current.schedule[day].breaks || []).filter((pause) => pause.start && pause.end),
          },
        ])),
      };
      const { data } = await api.put('/providers/availability', payload);
      setAvailability(data.availability);
    } catch (saveError) {
      setError(saveError.response?.data?.message || 'Availability could not be saved.');
    } finally {
      setAvailabilitySaving(false);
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
          <Link to="/complaints" className="text-sm font-bold text-blue-700 underline">Support</Link>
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
                {serviceCategories.map((category) => <option key={category} value={category}>{category}</option>)}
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

      <ProviderServicesPanel account={account} />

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

      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-extrabold text-slate-900">Earnings and commission</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ['Completed booking value', earnings?.totals?.bookingAmount],
            ['Provider earnings', earnings?.totals?.providerEarnings],
            ['Platform commission', earnings?.totals?.platformCommission],
          ].map(([label, amount]) => (
            <div key={label} className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-500">{label}</p>
              <p className="mt-1 text-xl font-extrabold text-slate-900">{amount == null ? '—' : `₹${amount.toFixed(2)}`}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">Accounting is recorded once per completed booking. Payment and settlement states are available in the admin ledger.</p>
      </section>

      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5">
          <h2 className="text-xl font-extrabold text-slate-900">My availability</h2>
          <p className="mt-1 text-sm text-slate-500">Weekly hours use Asia/Kolkata (IST). Bookable slots are generated automatically.</p>
        </div>
        <form onSubmit={saveAvailability} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-semibold text-slate-700">
              Service duration
              <select
                value={(availability || defaultAvailability()).durationMinutes}
                onChange={(event) => setAvailability((current) => ({ ...(current || defaultAvailability()), durationMinutes: Number(event.target.value) }))}
                className="input-field mt-1"
              >
                {[30, 45, 60, 90, 120, 180, 240].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Slot interval
              <select
                value={(availability || defaultAvailability()).slotIntervalMinutes}
                onChange={(event) => setAvailability((current) => ({ ...(current || defaultAvailability()), slotIntervalMinutes: Number(event.target.value) }))}
                className="input-field mt-1"
              >
                {[15, 30, 45, 60, 90].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
              </select>
            </label>
            <label className="flex items-end gap-2 pb-2 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={(availability || defaultAvailability()).temporarilyDisabled}
                onChange={(event) => setAvailability((current) => ({ ...(current || defaultAvailability()), temporarilyDisabled: event.target.checked }))}
                className="h-4 w-4"
              />
              Temporarily disable bookings
            </label>
          </div>
          <div className="grid gap-2">
            {AVAILABILITY_DAYS.map((day) => {
              const dayValue = (availability?.schedule?.[day] || { available: day !== 'tuesday', start: '09:00', end: '18:00', breaks: [] });
              return (
                <div key={day} className="grid items-center gap-2 rounded-xl border border-slate-100 p-3 sm:grid-cols-[130px_100px_100px_100px_100px_90px]">
                  <label className="flex items-center gap-2 capitalize text-sm font-bold text-slate-800">
                    <input type="checkbox" checked={dayValue.available} onChange={(event) => updateAvailabilityField(day, 'available', event.target.checked)} className="h-4 w-4" />
                    {day}
                  </label>
                  <input type="time" value={dayValue.start} onChange={(event) => updateAvailabilityField(day, 'start', event.target.value)} disabled={!dayValue.available} className="input-field" aria-label={`${day} start`} />
                  <input type="time" value={dayValue.end} onChange={(event) => updateAvailabilityField(day, 'end', event.target.value)} disabled={!dayValue.available} className="input-field" aria-label={`${day} end`} />
                  <input type="time" value={dayValue.breaks?.[0]?.start || ''} onChange={(event) => updateAvailabilityBreak(day, 'start', event.target.value)} disabled={!dayValue.available} className="input-field" aria-label={`${day} break starts`} />
                  <input type="time" value={dayValue.breaks?.[0]?.end || ''} onChange={(event) => updateAvailabilityBreak(day, 'end', event.target.value)} disabled={!dayValue.available} className="input-field" aria-label={`${day} break ends`} />
                  <span className="text-xs text-slate-500">{dayValue.available ? 'Available' : 'Unavailable'}</span>
                </div>
              );
            })}
          </div>
          <button type="submit" disabled={availabilitySaving} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {availabilitySaving ? 'Saving...' : 'Save availability'}
          </button>
        </form>
        <form onSubmit={blockAvailability} className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-sm font-semibold text-slate-700">Block holiday / date<input type="date" required value={blockedDate} onChange={(event) => setBlockedDate(event.target.value)} className="input-field mt-1" /></label>
          <label className="text-sm font-semibold text-slate-700">Optional time slot<input type="time" value={blockedTime} onChange={(event) => setBlockedTime(event.target.value)} className="input-field mt-1" /></label>
          <button type="submit" className="self-end rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">Block date / slot</button>
          {blockMessage && <p role="status" className="text-sm text-slate-600 sm:col-span-3">{blockMessage}</p>}
        </form>
      </section>

      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">Cashfree vendor onboarding</h2>
            <p className="mt-1 text-sm text-slate-500">Payout details are sent to Cashfree only after you submit vendor onboarding.</p>
          </div>
          <span className="w-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800">
            Status: {provider?.cashfreeVendorStatus || 'Not configured'}
          </span>
        </div>
        {provider?.cashfreeVendorId ? (
          <button type="button" disabled={payoutBusy} onClick={refreshCashfreeVendor} className="mt-4 rounded-lg border border-blue-200 px-4 py-2 text-sm font-bold text-blue-800 disabled:opacity-50">
            {payoutBusy ? 'Checking...' : 'Refresh Cashfree status'}
          </button>
        ) : (
          <>
            <form onSubmit={savePayoutDetails} className="mt-5 space-y-4">
              <label className="block text-sm font-semibold text-slate-700">Payout method
                <select value={payoutForm.payoutType} onChange={(event) => setPayoutForm((current) => ({ ...current, payoutType: event.target.value }))} className="input-field mt-1">
                  <option value="bank">Bank account</option>
                  <option value="upi">UPI</option>
                </select>
              </label>
              <label className="block text-sm font-semibold text-slate-700">Account holder name
                <input required value={payoutForm.accountHolderName || ''} onChange={(event) => setPayoutForm((current) => ({ ...current, accountHolderName: event.target.value }))} className="input-field mt-1" maxLength={100} />
              </label>
              {payoutForm.payoutType === 'bank' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">Bank account number
                    <input required inputMode="numeric" value={payoutForm.accountNumber || ''} onChange={(event) => setPayoutForm((current) => ({ ...current, accountNumber: event.target.value }))} className="input-field mt-1" maxLength={18} />
                  </label>
                  <label className="text-sm font-semibold text-slate-700">IFSC
                    <input required value={payoutForm.ifsc || ''} onChange={(event) => setPayoutForm((current) => ({ ...current, ifsc: event.target.value.toUpperCase() }))} className="input-field mt-1" maxLength={11} />
                  </label>
                </div>
              ) : (
                <label className="block text-sm font-semibold text-slate-700">UPI VPA
                  <input required value={payoutForm.upiVpa || ''} onChange={(event) => setPayoutForm((current) => ({ ...current, upiVpa: event.target.value }))} className="input-field mt-1" maxLength={100} />
                </label>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['pan', 'PAN'],
                  ['aadhar', 'Aadhaar (optional address proof)'],
                  ['license', 'Driving licence (optional address proof)'],
                  ['passport', 'Passport (optional address proof)'],
                  ['voterId', 'Voter ID (optional address proof)'],
                ].map(([field, label]) => (
                  <label key={field} className="text-sm font-semibold text-slate-700">{label}
                    <input required={field === 'pan'} value={payoutForm[field] || ''} onChange={(event) => setPayoutForm((current) => ({ ...current, [field]: event.target.value }))} className="input-field mt-1" maxLength={100} />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={payoutBusy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">
                  {payoutBusy ? 'Saving...' : 'Save payout details'}
                </button>
                <button type="button" disabled={payoutBusy || !provider?.isVerified} onClick={onboardCashfree} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                  {payoutBusy ? 'Submitting...' : 'Submit Cashfree onboarding'}
                </button>
              </div>
            </form>
            {!provider?.isVerified && <p className="mt-3 text-xs text-amber-800">Provider approval is required before Cashfree vendor onboarding.</p>}
          </>
        )}
        {payoutMessage && <p role="status" className="mt-3 text-sm text-emerald-700">{payoutMessage}</p>}
        {payoutError && <p role="alert" className="mt-3 text-sm text-red-700">{payoutError}</p>}
      </section>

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
                  {['Accepted', 'Provider Assigned'].includes(booking.status) && <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, '', 'On The Way')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Mark on the way</button>}
                  {booking.status === 'On The Way' && <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, '', 'Service Started')} className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Start service</button>}
                  {booking.status === 'Service Started' && <button type="button" disabled={busyBookingId === booking._id} onClick={() => updateBooking(booking, '', 'Completed')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Complete service</button>}
                </div>
                {booking.providerId && booking.serviceId?.priceType === 'Inspection' &&
                  !booking.quotationHistory?.some((quotation) => quotation.status === 'Pending') &&
                  booking.paymentStatus !== 'Paid' &&
                  ['Accepted', 'Confirmed', 'Provider Assigned', 'On The Way', 'Service Started'].includes(booking.status) && (
                    <form onSubmit={(event) => submitQuotation(event, booking)} className="mt-4 grid gap-3 rounded-xl bg-amber-50 p-4 sm:grid-cols-[1fr_2fr_auto]">
                      <label className="text-xs font-bold text-slate-700">Final quotation (₹)
                        <input type="number" min="0.01" step="0.01" required value={quotationDrafts[booking._id]?.amount || ''} onChange={(event) => setQuotationDrafts((current) => ({ ...current, [booking._id]: { ...current[booking._id], amount: event.target.value } }))} className="input-field mt-1" />
                      </label>
                      <label className="text-xs font-bold text-slate-700">Work details
                        <input type="text" maxLength="2000" value={quotationDrafts[booking._id]?.note || ''} onChange={(event) => setQuotationDrafts((current) => ({ ...current, [booking._id]: { ...current[booking._id], note: event.target.value } }))} className="input-field mt-1" />
                      </label>
                      <button type="submit" disabled={quotationBusyId === booking._id} className="self-end rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
                        {quotationBusyId === booking._id ? 'Sending...' : 'Send quotation'}
                      </button>
                      {quotationError && <p role="alert" className="text-xs text-red-700 sm:col-span-3">{quotationError}</p>}
                    </form>
                  )}
                {booking.quotationHistory?.length > 0 && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                    <p className="font-bold">Inspection quotations</p>
                    {booking.quotationHistory.map((quotation) => (
                      <p key={quotation._id} className="mt-1">₹{quotation.amount} · {quotation.status}{quotation.note ? ` — ${quotation.note}` : ''}</p>
                    ))}
                  </div>
                )}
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
