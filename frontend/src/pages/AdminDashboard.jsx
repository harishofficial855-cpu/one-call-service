import React, { useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { Trash2, Plus, Pencil, X, Check, Loader2, Eye, Image as ImageIcon } from 'lucide-react';
import { useAuthStore } from '../store';
import { useNavigate } from 'react-router-dom';
import { categoryImageUrl } from '../services/categoryLandingApi';
import { getApiErrorMessage } from '../services/apiErrorMessage';
import HospitalRequestsPanel from '../components/HospitalRequestsPanel';
import HospitalServiceProvidersPanel from '../components/HospitalServiceProvidersPanel';
import AdminLeadAnalytics from '../components/AdminLeadAnalytics';
import AdminRegistrations from '../components/AdminRegistrations';
import AdminProviders from '../components/AdminProviders';
import ServiceBranchesPanel from '../components/ServiceBranchesPanel';
import AdminMediaManager from '../components/AdminMediaManager';
import ServiceImageControl from '../components/ServiceImageControl';
import AdminReviewModeration from '../components/AdminReviewModeration';
import AdminCategoryLandings from '../components/AdminCategoryLandings';
import AdminMemberships from '../components/AdminMemberships';
import AdminComplaints from '../components/AdminComplaints';

const EMPTY_FORM = { name: '', category: '', description: '', basePrice: '', originalPrice: '', discountPercent: 0, commissionPercent: 10, priceType: 'Starting', inspectionCharge: 0, durationMinutes: 60, image: '', estimatedTime: '', isActive: true };
const CATEGORIES = ['Haircut', 'Women Haircut', "Women's Haircut", 'Plumber', 'Electrician', 'Electrical Services', 'Water Tank Cleaning', 'House Cleaning', 'Painting Service', 'Electronics Repair Service', 'Home Construction', 'Reels / Event Video Shoot', 'Chef', 'Security', 'Water Can', 'Tent Service', 'Goat Cutter', 'Mutton Cutter', 'Chicken Cutter', 'Yoga & Diet Teacher', 'Nurse', 'Physiotherapy', 'Food Diet Teacher', 'Caretaker', 'Other'];
const currencyFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const formatCurrency = (value) => (
  value === null || value === undefined || value === '' || !Number.isFinite(Number(value))
    ? '—'
    : currencyFormat.format(Number(value))
);

const providerDetails = (service) => {
  const account = service.providerAccount
    || (service.createdBy && typeof service.createdBy === 'object' ? service.createdBy : null);
  const hasProvider = Boolean(service.createdBy || service.providerName?.trim() || service.phone?.trim());
  const linkStatus = service.providerLinkStatus;
  const approved = !hasProvider || (
    account?.role === 'provider'
    && account.approvalStatus === 'Approved'
    && account.isActive !== false
    && linkStatus !== 'ambiguous'
  );
  let status = 'Platform managed';
  if (hasProvider && linkStatus === 'ambiguous') status = 'Ambiguous provider link';
  else if (hasProvider && !account) status = 'Provider needs linking';
  else if (hasProvider && account?.role !== 'provider') status = 'Not a provider account';
  else if (hasProvider && account.approvalStatus !== 'Approved') status = account.approvalStatus || 'Approval unknown';
  else if (hasProvider && account.isActive === false) status = 'Inactive';
  else if (hasProvider) status = 'Approved';

  return {
    account,
    hasProvider,
    approved,
    status,
    name: account?.name || service.providerName || (hasProvider ? 'Provider account not linked' : 'One Call Service'),
    email: account?.email || (hasProvider ? 'Email unavailable' : '—'),
  };
};

function ServiceThumbnail({ service, className }) {
  const [imageFailed, setImageFailed] = useState(false);
  const imageUrl = categoryImageUrl(service?.image);

  return (
    <div className={`relative flex items-center justify-center overflow-hidden rounded-lg border border-slate-700 bg-slate-800 text-slate-500 ${className}`}>
      {imageUrl && !imageFailed
        ? <img src={imageUrl} alt={service.name} loading="lazy" onError={() => setImageFailed(true)} className="absolute inset-0 h-full w-full object-cover" />
        : <ImageIcon size={20} aria-label="No service image" />}
    </div>
  );
}

export default function AdminDashboard() {
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [services, setServices] = useState([]);
  const [serviceLoading, setServiceLoading] = useState(true);
  const [serviceError, setServiceError] = useState('');
  const [serviceNotice, setServiceNotice] = useState('');
  const [serviceActionId, setServiceActionId] = useState('');
  const [serviceView, setServiceView] = useState(null);
  const [categories, setCategories] = useState([]);
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' });
  const [categoryEditId, setCategoryEditId] = useState('');
  const [categorySaving, setCategorySaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('stats');
  const [analytics, setAnalytics] = useState(null);
  const [analyticsError, setAnalyticsError] = useState('');
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsFrom, setAnalyticsFrom] = useState(() =>
    new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );
  const [analyticsTo, setAnalyticsTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [modal, setModal] = useState(null); // null | 'add' | 'edit'
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [commissions, setCommissions] = useState([]);
  const [providerAvailability, setProviderAvailability] = useState([]);
  const [operationsError, setOperationsError] = useState('');
  const [operationsLoading, setOperationsLoading] = useState(false);

  const loadServices = useCallback(async () => {
    setServiceLoading(true);
    setServiceError('');
    try {
      const { data } = await api.get('/admin/services');
      if (!Array.isArray(data?.services)) {
        throw new Error('The services API returned an unexpected response.');
      }
      setServices(data.services);
      return true;
    } catch (error) {
      setServices([]);
      setServiceError(getApiErrorMessage(error, error.message || 'Services could not be loaded.'));
      return false;
    } finally {
      setServiceLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([
      api.get('/admin/stats').then(r => setStats(r.data.stats)).catch(() => {}),
      api.get('/admin/categories').then(r => setCategories(r.data.categories || [])).catch(() => {}),
    ]).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (activeTab !== 'services') return undefined;
    loadServices();
    return undefined;
  }, [activeTab, loadServices]);

  useEffect(() => {
    if (activeTab !== 'analytics') return undefined;

    let isCurrentRequest = true;
    setAnalyticsLoading(true);
    setAnalyticsError('');
    api.get('/admin/analytics', { params: { from: analyticsFrom, to: analyticsTo } })
      .then(({ data }) => {
        if (isCurrentRequest) setAnalytics(data);
      })
      .catch((err) => {
        if (isCurrentRequest) {
          setAnalyticsError(err.response?.data?.message || 'Unable to load analytics report.');
        }
      })
      .finally(() => {
        if (isCurrentRequest) setAnalyticsLoading(false);
      });

    return () => { isCurrentRequest = false; };
  }, [activeTab, analyticsFrom, analyticsTo]);

  useEffect(() => {
    const endpoints = {
      bookings: ['/bookings', 'bookings', setBookings],
      commissions: ['/admin/commissions', 'commissions', setCommissions],
      providerAvailability: ['/admin/provider-availability', 'availability', setProviderAvailability],
    };
    const selected = endpoints[activeTab];
    if (!selected) return undefined;
    let active = true;
    setOperationsLoading(true);
    setOperationsError('');
    api.get(selected[0]).then(({ data }) => {
      if (active) selected[2](data[selected[1]] || []);
    }).catch((error) => {
      if (active) setOperationsError(error.response?.data?.message || 'Admin data could not be loaded.');
    }).finally(() => {
      if (active) setOperationsLoading(false);
    });
    return () => { active = false; };
  }, [activeTab]);

  const openAdd = () => { setForm(EMPTY_FORM); setEditId(null); setModal('add'); };
  const openEdit = (s) => { setForm({ name: s.name, category: s.category, description: s.description || '', basePrice: s.basePrice, originalPrice: s.originalPrice ?? '', discountPercent: s.discountPercent || 0, commissionPercent: s.commissionPercent ?? 10, priceType: s.priceType || 'Starting', inspectionCharge: s.inspectionCharge || 0, durationMinutes: s.durationMinutes || 60, image: s.image || '', estimatedTime: s.estimatedTime || '' }); setEditId(s._id); setModal('edit'); };
  const closeModal = () => { setModal(null); setEditId(null); };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setServiceError('');
    setServiceNotice('');
    try {
      if (modal === 'add') {
        await api.post('/admin/services', form);
      } else {
        await api.put(`/admin/services/${editId}`, form);
      }
      closeModal();
      setServiceNotice(modal === 'add' ? 'Service created successfully.' : 'Service updated successfully.');
      await loadServices();
    } catch (err) {
      setServiceError(err.response?.data?.message || 'Service could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const deleteService = async (service) => {
    if (!window.confirm(`Delete "${service.name}"? It will be archived, preserving the service and provider records.`)) return;
    setServiceActionId(service._id);
    setServiceError('');
    setServiceNotice('');
    try {
      const { data } = await api.delete(`/admin/services/${service._id}`);
      setServiceNotice(data.message || 'Service archived successfully.');
      await loadServices();
    } catch (err) {
      setServiceError(err.response?.data?.message || 'Service could not be archived.');
    } finally {
      setServiceActionId('');
    }
  };

  const updateListedService = (updatedService) => {
    setServices((current) => current.map((service) => (
      service._id === updatedService._id ? updatedService : service
    )));
    setServiceView((current) => (
      current?._id === updatedService._id ? updatedService : current
    ));
  };

  const updateServiceStatus = async (service, action) => {
    const reasonRequired = ['reject', 'suspend'].includes(action);
    const reason = reasonRequired
      ? window.prompt(action === 'reject' ? 'Reason for rejecting this service:' : 'Reason for suspending this service:')
      : '';
    if (reasonRequired && reason === null) return;
    if (['approve', 'reject', 'suspend'].includes(action) &&
        !window.confirm(`Confirm ${action} for "${service.name}"?`)) return;

    setServiceActionId(`${service._id}:${action}`);
    setServiceError('');
    setServiceNotice('');
    try {
      const { data } = await api.patch(`/admin/services/${service._id}/status`, { action, reason });
      setServiceNotice(data.message || `Service ${action} successful.`);
      await loadServices();
    } catch (err) {
      setServiceError(err.response?.data?.message || `Service could not be ${action}d.`);
    } finally {
      setServiceActionId('');
    }
  };

  const saveCategory = async (event) => {
    event.preventDefault();
    setCategorySaving(true);
    setOperationsError('');
    try {
      const { data } = categoryEditId
        ? await api.put(`/admin/categories/${categoryEditId}`, categoryForm)
        : await api.post('/admin/categories', categoryForm);
      setCategories((current) => categoryEditId
        ? current.map((category) => category._id === categoryEditId ? data.category : category)
        : [...current, data.category].sort((a, b) => a.name.localeCompare(b.name)));
      setCategoryForm({ name: '', description: '' });
      setCategoryEditId('');
    } catch (error) {
      setOperationsError(error.response?.data?.message || 'Category could not be saved.');
    } finally {
      setCategorySaving(false);
    }
  };

  const toggleCategory = async (category) => {
    try {
      const { data } = await api.put(`/admin/categories/${category._id}`, { isActive: !category.isActive });
      setCategories((current) => current.map((item) => item._id === category._id ? data.category : item));
    } catch (error) {
      setOperationsError(error.response?.data?.message || 'Category could not be updated.');
    }
  };

  const removeCategory = async (category) => {
    if (!window.confirm(`Delete "${category.name}"? Categories already used by services or providers cannot be deleted.`)) return;
    try {
      await api.delete(`/admin/categories/${category._id}`);
      setCategories((current) => current.filter((item) => item._id !== category._id));
    } catch (error) {
      setOperationsError(error.response?.data?.message || 'Category could not be deleted.');
    }
  };

  const tabs = ['stats', 'services', 'categories', 'bookings', 'commissions', 'providerAvailability', 'memberships', 'complaints', 'categoryLandings', 'media', 'reviews', 'providers', 'branches', 'registrations', 'analytics', 'leads', 'hospitalRequests', 'hospitalProviders'];
  const dailyRows = (analytics?.dailyTotals || []).reduce((rows, event) => {
    const row = rows.get(event.date) || { date: event.date, total: 0, pageViews: 0, calls: 0, whatsapp: 0 };
    row.total += event.count;
    if (event.eventType === 'page_view') row.pageViews += event.count;
    if (event.eventType === 'provider_click' && event.action === 'call') row.calls += event.count;
    if (event.eventType === 'provider_click' && event.action === 'whatsapp') row.whatsapp += event.count;
    rows.set(event.date, row);
    return rows;
  }, new Map());
  const providerRows = (analytics?.providerClicks || []).reduce((rows, click) => {
    const row = rows.get(click.providerId) || {
      providerId: click.providerId,
      providerName: click.providerName,
      serviceName: click.serviceName,
      calls: 0,
      whatsapp: 0,
    };
    if (click.action === 'call') row.calls = click.count;
    if (click.action === 'whatsapp') row.whatsapp = click.count;
    rows.set(click.providerId, row);
    return rows;
  }, new Map());
  const viewedProvider = serviceView ? providerDetails(serviceView) : null;
  const viewedPrice = Number(serviceView?.basePrice);
  const viewedCommissionPercent = Number(serviceView?.commissionPercent ?? 10);
  const viewedPricingValid = Number.isFinite(viewedPrice)
    && Number.isFinite(viewedCommissionPercent)
    && viewedCommissionPercent >= 0
    && viewedCommissionPercent <= 100;
  const viewedCommission = viewedPricingValid
    ? Math.round((viewedPrice * viewedCommissionPercent / 100) * 100) / 100
    : null;

  return (
    <div className="min-h-screen bg-slate-900">
      <div className="container-custom py-10">
        <h1 className="text-3xl font-black text-white mb-1">Admin Control Panel</h1>
        <p className="text-slate-400 mb-8">Manage all platform operations</p>
        <button
          type="button"
          onClick={() => { logout(); navigate('/admin'); }}
          className="text-sm text-amber-300 hover:text-amber-200 underline underline-offset-4 mb-6"
        >
          Sign out
        </button>

        {/* Tabs */}
        <div className="flex max-w-full space-x-1 mb-8 overflow-x-auto bg-slate-800 p-1 rounded-xl">
          {tabs.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              className={`px-6 py-2.5 rounded-lg font-semibold text-sm capitalize transition-all ${
                activeTab === tab ? 'bg-amber-500 text-white shadow-lg' : 'text-slate-400 hover:text-white'
              }`}>
              {tab === 'stats' ? 'Dashboard' : tab === 'services' ? 'Manage Services' : tab === 'categories' ? 'Categories' : tab === 'bookings' ? 'Bookings' : tab === 'commissions' ? 'Commissions' : tab === 'providerAvailability' ? 'Provider Availability' : tab === 'memberships' ? 'Memberships' : tab === 'complaints' ? 'Complaints' : tab === 'categoryLandings' ? 'Category Pages' : tab === 'media' ? 'Media' : tab === 'reviews' ? 'Reviews' : tab === 'providers' ? 'Service Providers' : tab === 'branches' ? 'Service Areas' : tab === 'hospitalRequests' ? 'Hospital Requests' : tab === 'hospitalProviders' ? 'Hospital Providers' : tab === 'leads' ? 'AI SMART LEAD ANALYTICS' : tab === 'registrations' ? 'Registrations' : 'Analytics'}
            </button>
          ))}
        </div>

        {/* Stats Tab */}
        {activeTab === 'stats' && (
          loading ? <p className="text-slate-400">Loading...</p> : stats ? (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                {[
                  { label: 'Customers', value: stats.totalCustomers || 0, color: 'text-blue-400' },
                  { label: 'Providers', value: stats.totalProviders || 0, color: 'text-green-400' },
                  { label: 'Bookings', value: stats.totalBookings || 0, color: 'text-amber-400' },
                  { label: 'Revenue', value: `₹${stats.totalRevenue || 0}`, color: 'text-purple-400' },
                  { label: 'Commission', value: `₹${stats.totalPlatformCommission || 0}`, color: 'text-amber-300' },
                  { label: 'Provider Earnings', value: `₹${stats.totalProviderEarnings || 0}`, color: 'text-green-400' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="card-shadow p-6">
                    <p className="text-slate-400 text-sm mb-1">{label}</p>
                    <p className={`text-3xl font-black ${color}`}>{value}</p>
                  </div>
                ))}
              </div>

              {stats.bookingsByStatus && (
                <div className="card-shadow p-6 max-w-md">
                  <h2 className="text-white font-bold text-lg mb-4">Bookings by Status</h2>
                  <div className="space-y-3">
                    {Object.entries(stats.bookingsByStatus).map(([status, count]) => (
                      <div key={status} className="flex items-center justify-between">
                        <span className="text-slate-300 capitalize">{status}</span>
                        <span className="bg-amber-500/20 text-amber-400 px-3 py-1 rounded-full text-sm font-bold">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : <p className="text-red-400">Error loading dashboard</p>
        )}

        {activeTab === 'categories' && (
          <section className="space-y-6">
            {operationsError && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{operationsError}</p>}
            <form onSubmit={saveCategory} className="card-shadow grid gap-3 p-5 sm:grid-cols-[1fr_2fr_auto]">
              <label className="text-sm font-semibold text-slate-300">
                Category name
                <input required minLength={2} maxLength={80} value={categoryForm.name} onChange={(event) => setCategoryForm((current) => ({ ...current, name: event.target.value }))} className="input-field mt-1" />
              </label>
              <label className="text-sm font-semibold text-slate-300">
                Description
                <input maxLength={500} value={categoryForm.description} onChange={(event) => setCategoryForm((current) => ({ ...current, description: event.target.value }))} className="input-field mt-1" />
              </label>
              <div className="flex items-end gap-2">
                <button type="submit" disabled={categorySaving} className="btn-primary py-2">{categorySaving ? 'Saving...' : categoryEditId ? 'Save changes' : 'Add category'}</button>
                {categoryEditId && <button type="button" onClick={() => { setCategoryEditId(''); setCategoryForm({ name: '', description: '' }); }} className="btn-secondary py-2">Cancel</button>}
              </div>
            </form>
            <div className="card-shadow overflow-x-auto p-5">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-slate-700 text-xs uppercase text-slate-400"><tr>{['Category', 'Description', 'Status', 'Actions'].map((head) => <th key={head} className="py-3 pr-4">{head}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-700/50 text-slate-200">
                  {categories.map((category) => <tr key={category._id}>
                    <td className="py-3 pr-4 font-semibold">{category.name}</td>
                    <td className="py-3 pr-4">{category.description || '—'}</td>
                    <td className="py-3 pr-4">{category.isActive ? 'Active' : 'Disabled'}</td>
                    <td className="py-3 pr-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => { setCategoryEditId(category._id); setCategoryForm({ name: category.name, description: category.description || '' }); }} className="text-blue-300 underline">Edit</button>
                        <button type="button" onClick={() => toggleCategory(category)} className="text-amber-300 underline">{category.isActive ? 'Disable' : 'Enable'}</button>
                        <button type="button" onClick={() => removeCategory(category)} className="text-red-300 underline">Delete</button>
                      </div>
                    </td>
                  </tr>)}
                  {!categories.length && <tr><td colSpan="4" className="py-8 text-center text-slate-400">No custom categories yet. Existing categories remain available.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {['bookings', 'commissions', 'providerAvailability'].includes(activeTab) && (
          <section className="card-shadow overflow-x-auto p-5">
            {operationsError && <p role="alert" className="mb-4 text-sm text-red-300">{operationsError}</p>}
            {operationsLoading ? <p className="py-8 text-slate-300">Loading records...</p> : activeTab === 'bookings' ? (
              <>
                <h2 className="mb-4 text-lg font-bold text-white">All bookings</h2>
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-700 text-xs uppercase text-slate-400"><tr>{['Booking ID', 'Customer', 'Service', 'Date / time', 'Amount', 'Status'].map((head) => <th key={head} className="py-3 pr-4">{head}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-700/50 text-slate-200">
                    {bookings.map((booking) => <tr key={booking._id}>
                      <td className="py-3 pr-4">{booking.bookingId}</td>
                      <td className="py-3 pr-4">{booking.customerId?.name || booking.customerDetails?.fullName || '—'}</td>
                      <td className="py-3 pr-4">{booking.serviceName || booking.serviceId?.name || '—'}</td>
                      <td className="py-3 pr-4">{booking.date ? new Date(booking.date).toLocaleDateString() : '—'} {booking.timeSlot}</td>
                      <td className="py-3 pr-4">₹{booking.finalAmount ?? '—'}</td>
                      <td className="py-3 pr-4">{booking.status}</td>
                    </tr>)}
                    {!bookings.length && <tr><td colSpan="6" className="py-8 text-center text-slate-400">No bookings found.</td></tr>}
                  </tbody>
                </table>
              </>
            ) : activeTab === 'commissions' ? (
              <>
                <h2 className="mb-4 text-lg font-bold text-white">Commission and provider earnings</h2>
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-700 text-xs uppercase text-slate-400"><tr>{['Booking ID', 'Provider', 'Amount', 'Rate', 'Commission', 'Provider earnings', 'Settlement'].map((head) => <th key={head} className="py-3 pr-4">{head}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-700/50 text-slate-200">
                    {commissions.map((entry) => <tr key={entry._id}>
                      <td className="py-3 pr-4">{entry.bookingId?.bookingId || '—'}</td>
                      <td className="py-3 pr-4">{entry.providerId?.userId?.name || '—'}</td>
                      <td className="py-3 pr-4">₹{entry.bookingAmount}</td>
                      <td className="py-3 pr-4">{entry.commissionRate}%</td>
                      <td className="py-3 pr-4">₹{entry.platformCommission}</td>
                      <td className="py-3 pr-4">₹{entry.providerEarnings}</td>
                      <td className="py-3 pr-4">{entry.settlementStatus}</td>
                    </tr>)}
                    {!commissions.length && <tr><td colSpan="7" className="py-8 text-center text-slate-400">No completed-service commissions recorded yet.</td></tr>}
                  </tbody>
                </table>
              </>
            ) : (
              <>
                <h2 className="mb-4 text-lg font-bold text-white">Provider weekly availability (Asia/Kolkata)</h2>
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-700 text-xs uppercase text-slate-400"><tr>{['Provider', 'Category', 'Location', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((head) => <th key={head} className="py-3 pr-4">{head}</th>)}</tr></thead>
                  <tbody className="divide-y divide-slate-700/50 text-slate-200">
                    {providerAvailability.map((entry) => <tr key={entry._id}>
                      <td className="py-3 pr-4">{entry.providerId?.userId?.name || '—'}</td>
                      <td className="py-3 pr-4">{entry.providerId?.serviceCategory || '—'}</td>
                      <td className="py-3 pr-4">{entry.providerId?.location || '—'}</td>
                      {['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map((day) => {
                        const schedule = entry.schedule?.[day];
                        return <td key={day} className="py-3 pr-4">{schedule?.available ? `${schedule.start}–${schedule.end}` : 'Unavailable'}</td>;
                      })}
                    </tr>)}
                    {!providerAvailability.length && <tr><td colSpan="10" className="py-8 text-center text-slate-400">No providers have set weekly availability yet.</td></tr>}
                  </tbody>
                </table>
              </>
            )}
          </section>
        )}

        {activeTab === 'analytics' && (
          <section aria-label="Website analytics">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 mb-6">
              <div>
                <label htmlFor="analytics-from" className="block text-sm font-semibold text-slate-300 mb-1">From</label>
                <input id="analytics-from" type="date" value={analyticsFrom}
                  onChange={(event) => setAnalyticsFrom(event.target.value)} className="input-field" />
              </div>
              <div>
                <label htmlFor="analytics-to" className="block text-sm font-semibold text-slate-300 mb-1">To</label>
                <input id="analytics-to" type="date" value={analyticsTo}
                  onChange={(event) => setAnalyticsTo(event.target.value)} className="input-field" />
              </div>
              <p className="text-xs text-slate-400 sm:ml-auto max-w-md">
                Contact metrics count button clicks only; they do not confirm calls, sent WhatsApp messages, or completed bookings.
              </p>
            </div>

            {analyticsLoading ? (
              <p role="status" className="text-slate-300 py-8">Loading analytics...</p>
            ) : analyticsError ? (
              <p role="alert" className="text-red-300 py-8">{analyticsError}</p>
            ) : analytics ? (
              <div className="space-y-8">
                <div className="card-shadow p-6">
                  <h2 className="text-white font-bold text-lg mb-4">Daily event totals (UTC)</h2>
                  {(dailyRows.size > 0) ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px]">
                        <thead><tr className="text-left text-xs uppercase text-slate-400 border-b border-slate-700">
                          {['Date', 'All events', 'Page views', 'Call clicks', 'WhatsApp clicks'].map((heading) => (
                            <th key={heading} className="py-3 pr-4">{heading}</th>
                          ))}
                        </tr></thead>
                        <tbody className="divide-y divide-slate-700/50">
                          {[...dailyRows.values()].sort((a, b) => b.date.localeCompare(a.date)).map((row) => (
                            <tr key={row.date} className="text-slate-200">
                              <td className="py-3 pr-4">{row.date}</td><td className="py-3 pr-4">{row.total}</td>
                              <td className="py-3 pr-4">{row.pageViews}</td><td className="py-3 pr-4">{row.calls}</td>
                              <td className="py-3 pr-4">{row.whatsapp}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="text-slate-400">No events recorded for this date range.</p>}
                </div>

                <div className="card-shadow p-6">
                  <h2 className="text-white font-bold text-lg mb-4">Provider contact clicks</h2>
                  {providerRows.size > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px]">
                        <thead><tr className="text-left text-xs uppercase text-slate-400 border-b border-slate-700">
                          {['Provider / service', 'Call clicks', 'WhatsApp clicks'].map((heading) => (
                            <th key={heading} className="py-3 pr-4">{heading}</th>
                          ))}
                        </tr></thead>
                        <tbody className="divide-y divide-slate-700/50">
                          {[...providerRows.values()].map((row) => (
                            <tr key={row.providerId} className="text-slate-200">
                              <td className="py-3 pr-4">{row.providerName ? `${row.providerName} — ` : ''}{row.serviceName}</td>
                              <td className="py-3 pr-4">{row.calls}</td><td className="py-3 pr-4">{row.whatsapp}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="text-slate-400">No provider contact clicks recorded for this date range.</p>}
                </div>

                <div className="card-shadow p-6">
                  <h2 className="text-white font-bold text-lg mb-4">Most-viewed service pages</h2>
                  {analytics.mostViewedServices.length > 0 ? (
                    <ol className="divide-y divide-slate-700/50">
                      {analytics.mostViewedServices.map((service) => (
                        <li key={service.pagePath} className="flex items-center justify-between gap-4 py-3 text-slate-200">
                          <span>{service.serviceName}</span><span className="text-amber-400 font-bold">{service.views} views</span>
                        </li>
                      ))}
                    </ol>
                  ) : <p className="text-slate-400">No service-page views recorded for this date range.</p>}
                </div>
              </div>
            ) : null}
          </section>
        )}

        {activeTab === 'hospitalRequests' && <HospitalRequestsPanel />}
        {activeTab === 'hospitalProviders' && <HospitalServiceProvidersPanel />}
        {activeTab === 'media' && <AdminMediaManager />}
        {activeTab === 'categoryLandings' && <AdminCategoryLandings />}
        {activeTab === 'reviews' && <AdminReviewModeration />}
        {activeTab === 'memberships' && <AdminMemberships />}
        {activeTab === 'complaints' && <AdminComplaints />}
        {activeTab === 'providers' && <AdminProviders onProviderDeleted={loadServices} />}
        {activeTab === 'leads' && <AdminLeadAnalytics />}
        {activeTab === 'registrations' && <AdminRegistrations />}
        {activeTab === 'branches' && <ServiceBranchesPanel />}

        {/* Services Tab */}
        {activeTab === 'services' && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-white">
                {serviceLoading ? 'Loading services...' : serviceError ? 'Services unavailable' : `All Services (${services.length})`}
              </h2>
              <button onClick={openAdd}
                className="btn-primary flex items-center space-x-2 py-2 text-sm">
                <Plus size={18} />
                <span>Add Service</span>
              </button>
            </div>

            {serviceError && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-950/40 p-3 text-sm text-red-300">{serviceError}</p>}
            {serviceNotice && <p role="status" className="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-sm text-emerald-300">{serviceNotice}</p>}
            {serviceError && <button type="button" onClick={loadServices} disabled={serviceLoading} className="mb-4 text-sm font-semibold text-amber-300 underline disabled:opacity-50">Retry loading services</button>}

            <div className="card-shadow overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-slate-800 border-b border-slate-700">
                    <tr>
                      {['Image', 'Service Name', 'Category', 'Provider Name', 'Provider Email', 'Customer Price', 'Platform Commission', 'Provider Receives', 'Provider Approval', 'Service Status', 'Rating', 'Actions'].map(h => (
                        <th key={h} className="px-5 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700/50">
                    {serviceLoading ? (
                      <tr><td colSpan="12" role="status" className="px-5 py-10 text-center text-slate-300"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading services from the admin API...</td></tr>
                    ) : serviceError ? (
                      <tr><td colSpan="12" className="px-5 py-10 text-center text-red-300">Services could not be loaded. Use Retry loading services to try again.</td></tr>
                    ) : services.length > 0 ? services.map((s) => {
                      const actionBusy = serviceActionId.startsWith(`${s._id}:`) || serviceActionId === s._id;
                      const archived = Boolean(s.deletedAt || s.archivedAt || s.isDeleted);
                      const approvalStatus = s.approvalStatus || 'Approved';
                      const provider = providerDetails(s);
                      const customerPrice = Number(s.basePrice);
                      const commissionPercent = Number(s.commissionPercent ?? 10);
                      const hasValidPricing = Number.isFinite(customerPrice)
                        && Number.isFinite(commissionPercent)
                        && commissionPercent >= 0
                        && commissionPercent <= 100;
                      const commissionAmount = hasValidPricing
                        ? Math.round((customerPrice * commissionPercent / 100) * 100) / 100
                        : null;
                      const providerAmount = hasValidPricing
                        ? Math.round((customerPrice - commissionAmount) * 100) / 100
                        : null;
                      const hasDiscount = Number(s.originalPrice) > customerPrice;
                      return (
                      <tr key={s._id} className="hover:bg-slate-800/50 transition-colors">
                        <td className="px-5 py-4">
                          <ServiceImageControl service={s} mode="admin" compact onUpdated={updateListedService} />
                        </td>
                        <td className="px-5 py-4 text-white font-semibold">{s.name}</td>
                        <td className="px-5 py-4">
                          <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-3 py-1 rounded-full text-xs font-semibold">{s.category}</span>
                        </td>
                        <td className="px-5 py-4 text-sm text-slate-300">{provider.name}</td>
                        <td className="px-5 py-4 text-sm text-slate-400">{provider.email}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-amber-300 font-bold">
                          {formatCurrency(s.basePrice)}
                          {hasDiscount && (
                            <span className="mt-1 block text-xs font-normal text-slate-500 line-through">{formatCurrency(s.originalPrice)}</span>
                          )}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-300">
                          {hasValidPricing ? (
                            <>
                              <span>{formatCurrency(commissionAmount)}</span>
                              <span className="block text-xs text-slate-500">{commissionPercent}%</span>
                            </>
                          ) : '—'}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-300">
                          {provider.hasProvider ? formatCurrency(providerAmount) : '—'}
                        </td>
                        <td className="px-5 py-4 text-xs">
                          <span className={`rounded-full border px-2.5 py-1 font-semibold ${
                            provider.approved
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                              : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                          }`}>{provider.status}</span>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-300">
                          <span>{archived ? 'Archived' : approvalStatus}</span>
                          {!archived && <span className="block text-slate-500">{s.moderationStatus === 'Suspended' ? 'Suspended' : s.isActive ? 'Active' : 'Inactive'}</span>}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-300">
                          {s.rating > 0 && s.reviewCount > 0 ? `⭐ ${s.rating} (${s.reviewCount})` : '—'}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex min-w-56 flex-wrap gap-2">
                            <button type="button" onClick={() => setServiceView(s)}
                              className="flex items-center space-x-1 rounded-lg border border-slate-500/30 bg-slate-500/10 px-3 py-1.5 text-xs font-semibold text-slate-200">
                              <Eye size={13} /><span>View Service</span>
                            </button>
                            {!archived && <button onClick={() => openEdit(s)} disabled={actionBusy}
                              className="flex items-center space-x-1 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-400 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all">
                              <Pencil size={13} /><span>Edit</span>
                            </button>}
                            {!archived && approvalStatus === 'Pending' && <>
                              <button type="button" onClick={() => updateServiceStatus(s, 'approve')} disabled={actionBusy || !provider.approved} title={!provider.approved ? 'Approve and activate the provider account before approving this service.' : undefined} className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 disabled:cursor-not-allowed disabled:opacity-50">{actionBusy ? 'Updating...' : 'Approve'}</button>
                              <button type="button" onClick={() => updateServiceStatus(s, 'reject')} disabled={actionBusy} className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-300 disabled:opacity-50">Reject</button>
                            </>}
                            {!archived && approvalStatus === 'Approved' && s.moderationStatus !== 'Suspended' && (
                              <button type="button" onClick={() => updateServiceStatus(s, s.isActive ? 'deactivate' : 'activate')} disabled={actionBusy || (!s.isActive && !provider.approved)} title={!s.isActive && !provider.approved ? 'Approve and activate the provider account before activating this service.' : undefined} className="rounded-lg border border-slate-500/30 bg-slate-500/10 px-3 py-1.5 text-xs font-semibold text-slate-200 disabled:cursor-not-allowed disabled:opacity-50">{s.isActive ? 'Deactivate' : 'Activate'}</button>
                            )}
                            {!archived && s.moderationStatus === 'Suspended' && <button type="button" onClick={() => updateServiceStatus(s, 'unsuspend')} disabled={actionBusy} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 disabled:opacity-50">Unsuspend</button>}
                            {!archived && s.moderationStatus !== 'Suspended' && <button onClick={() => updateServiceStatus(s, 'suspend')}
                              disabled={actionBusy}
                              className="rounded-lg border border-orange-500/30 bg-orange-500/10 px-3 py-1.5 text-xs font-semibold text-orange-300 disabled:opacity-50">
                              Suspend
                            </button>}
                            {!archived && <button onClick={() => deleteService(s)}
                              disabled={actionBusy}
                              className="flex items-center space-x-1 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all">
                              <Trash2 size={13} /><span>{actionBusy ? 'Deleting...' : 'Delete'}</span>
                            </button>}
                          </div>
                        </td>
                      </tr>
                    )}) : (
                      <tr><td colSpan="12" className="px-5 py-10 text-center text-slate-500">No services are registered in the database.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {serviceView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <section role="dialog" aria-modal="true" aria-labelledby="service-view-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-800 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-700 p-6">
              <h3 id="service-view-title" className="text-lg font-bold text-white">Service details</h3>
              <button type="button" onClick={() => setServiceView(null)} aria-label="Close service details" className="text-slate-400 transition-colors hover:text-white"><X size={20} /></button>
            </div>
            <div className="space-y-5 p-6">
              <ServiceThumbnail service={serviceView} className="h-52 w-full" />
              <div>
                <h4 className="text-xl font-bold text-white">{serviceView.name}</h4>
                <p className="mt-1 text-sm text-amber-300">{serviceView.category}</p>
                <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">{serviceView.description || 'No description provided.'}</p>
              </div>
              <dl className="grid gap-4 rounded-xl border border-slate-700 bg-slate-900/50 p-4 sm:grid-cols-2">
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Provider</dt><dd className="mt-1 text-sm text-white">{viewedProvider.name}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Provider email</dt><dd className="mt-1 break-all text-sm text-white">{viewedProvider.email}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Provider approval</dt><dd className="mt-1 text-sm text-white">{viewedProvider.status}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Service status</dt><dd className="mt-1 text-sm text-white">{serviceView.deletedAt || serviceView.archivedAt || serviceView.isDeleted ? 'Archived' : `${serviceView.approvalStatus || 'Approved'} · ${serviceView.moderationStatus === 'Suspended' ? 'Suspended' : serviceView.isActive ? 'Active' : 'Inactive'}`}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Customer price</dt><dd className="mt-1 text-sm text-white">{formatCurrency(serviceView.basePrice)}{Number(serviceView.originalPrice) > viewedPrice && <span className="ml-2 text-slate-500 line-through">{formatCurrency(serviceView.originalPrice)}</span>}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Platform commission</dt><dd className="mt-1 text-sm text-white">{viewedPricingValid ? `${formatCurrency(viewedCommission)} (${viewedCommissionPercent}%)` : '—'}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Provider receives</dt><dd className="mt-1 text-sm text-white">{viewedProvider.hasProvider && viewedPricingValid ? formatCurrency(viewedPrice - viewedCommission) : '—'}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-slate-500">Rating</dt><dd className="mt-1 text-sm text-white">{serviceView.rating > 0 && serviceView.reviewCount > 0 ? `⭐ ${serviceView.rating} (${serviceView.reviewCount} reviews)` : '—'}</dd></div>
              </dl>
            </div>
          </section>
        </div>
      )}

      {/* Add/Edit Modal */}
      {modal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between p-6 border-b border-slate-700">
              <h3 className="text-white font-bold text-lg">{modal === 'add' ? 'Add New Service' : 'Edit Service'}</h3>
              <button onClick={closeModal} className="text-slate-400 hover:text-white transition-colors"><X size={20} /></button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">Service Name</label>
                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}
                  className="input-field" placeholder="e.g. Basic Plumbing" required />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">Category</label>
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}
                  className="input-field" required>
                  <option value="">Select category</option>
                  {[...new Set([...CATEGORIES, ...categories.map(({ name }) => name)])].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">Description</label>
                <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                  className="input-field" rows={6} maxLength={9000} placeholder="Service description (up to 9000 characters)..." />
                <p className={`text-xs mt-1 text-right ${form.description.length > 8500 ? 'text-red-400' : 'text-slate-500'}`}>
                  {form.description.length} / 9000
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Customer Selling Price (₹)</label>
                  <input type="number" value={form.basePrice} onChange={e => setForm({ ...form, basePrice: e.target.value })}
                    className="input-field" placeholder="499" required min="0" />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Original Price (₹)</label>
                  <input type="number" value={form.originalPrice} onChange={e => setForm({ ...form, originalPrice: e.target.value })}
                    className="input-field" placeholder="699" min="0" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Price Type</label>
                  <select value={form.priceType} onChange={e => setForm({ ...form, priceType: e.target.value })} className="input-field">
                    <option value="Fixed">Fixed price</option>
                    <option value="Starting">Starting price</option>
                    <option value="Inspection">Inspection charge</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Inspection Charge (₹)</label>
                  <input type="number" value={form.inspectionCharge} onChange={e => setForm({ ...form, inspectionCharge: e.target.value })} className="input-field" min="0" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Customer Discount (%)</label>
                  <input type="number" value={form.discountPercent} onChange={e => setForm({ ...form, discountPercent: e.target.value })} className="input-field" min="0" max="100" />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Platform Commission (%)</label>
                  <input type="number" value={form.commissionPercent} onChange={e => setForm({ ...form, commissionPercent: e.target.value })} className="input-field" min="0" max="100" step="0.01" />
                  <p className="mt-1 text-xs text-slate-400">Commission is applied to booking payments, not the customer discount.</p>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Service Duration (minutes)</label>
                  <input type="number" value={form.durationMinutes} onChange={e => setForm({ ...form, durationMinutes: e.target.value })} className="input-field" min="15" max="480" />
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-300">Service image</p>
                <ServiceImageControl
                  service={{ ...form, _id: editId }}
                  mode="admin"
                  onUpdated={(updatedService) => {
                    updateListedService(updatedService);
                    setForm((current) => ({ ...current, image: updatedService.image || '' }));
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">Est. Time</label>
                  <input value={form.estimatedTime} onChange={e => setForm({ ...form, estimatedTime: e.target.value })}
                    className="input-field" placeholder="1-2 hours" />
                </div>
              </div>
              <div className="flex space-x-3 pt-2">
                <button type="button" onClick={closeModal} className="btn-secondary flex-1">Cancel</button>
                <button type="submit" disabled={saving}
                  className="btn-primary flex-1 flex items-center justify-center space-x-2">
                  <Check size={16} />
                  <span>{saving ? 'Saving...' : modal === 'add' ? 'Add Service' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
