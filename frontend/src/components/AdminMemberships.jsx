import React, { useEffect, useState } from 'react';
import api from '../services/api';

const EMPTY_PLAN = {
  name: '',
  description: '',
  price: '',
  durationDays: 30,
  discountPercent: 0,
  maxDiscount: '',
  maxDiscountUses: 0,
  benefits: '',
};

export default function AdminMemberships() {
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState(EMPTY_PLAN);
  const [editId, setEditId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadPlans = async () => {
    const { data } = await api.get('/memberships/admin/plans');
    setPlans(data.plans || []);
  };

  useEffect(() => {
    let active = true;
    api.get('/memberships/admin/plans')
      .then(({ data }) => { if (active) setPlans(data.plans || []); })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Membership plans could not be loaded.'); });
    return () => { active = false; };
  }, []);

  const savePlan = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    const payload = {
      ...form,
      price: Number(form.price),
      durationDays: Number(form.durationDays),
      discountPercent: Number(form.discountPercent),
      maxDiscount: form.maxDiscount === '' ? null : Number(form.maxDiscount),
      maxDiscountUses: Number(form.maxDiscountUses),
      benefits: form.benefits.split('\n').map((benefit) => benefit.trim()).filter(Boolean),
      isActive: true,
    };
    try {
      if (editId) await api.put(`/memberships/admin/plans/${editId}`, payload);
      else await api.post('/memberships/admin/plans', payload);
      setForm(EMPTY_PLAN);
      setEditId('');
      await loadPlans();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Membership plan could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const editPlan = (plan) => {
    setEditId(plan._id);
    setForm({
      name: plan.name,
      description: plan.description || '',
      price: plan.price,
      durationDays: plan.durationDays,
      discountPercent: plan.discountPercent,
      maxDiscount: plan.maxDiscount ?? '',
      maxDiscountUses: plan.maxDiscountUses || 0,
      benefits: (plan.benefits || []).join('\n'),
    });
  };

  const deactivatePlan = async (plan) => {
    if (!window.confirm(`Disable the ${plan.name} membership plan? Existing memberships will remain valid.`)) return;
    setBusy(true);
    setError('');
    try {
      await api.delete(`/memberships/admin/plans/${plan._id}`);
      await loadPlans();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Membership plan could not be disabled.');
    } finally {
      setBusy(false);
    }
  };

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  return (
    <section className="space-y-6">
      {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      <form onSubmit={savePlan} className="grid gap-4 rounded-2xl bg-white p-5 md:grid-cols-2">
        <h2 className="text-xl font-extrabold text-slate-900 md:col-span-2">{editId ? 'Edit membership plan' : 'Create membership plan'}</h2>
        <label className="text-sm font-semibold text-slate-700">Plan name<input required maxLength={100} value={form.name} onChange={(event) => setField('name', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700">Price (₹)<input required type="number" min="0" step="0.01" value={form.price} onChange={(event) => setField('price', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700">Validity in days<input required type="number" min="1" max="3650" value={form.durationDays} onChange={(event) => setField('durationDays', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700">Eligible discount (%)<input type="number" min="0" max="100" step="0.01" value={form.discountPercent} onChange={(event) => setField('discountPercent', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700">Maximum discount per booking (₹, optional)<input type="number" min="0" step="0.01" value={form.maxDiscount} onChange={(event) => setField('maxDiscount', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700">Maximum discounted bookings (0 = unlimited)<input type="number" min="0" step="1" value={form.maxDiscountUses} onChange={(event) => setField('maxDiscountUses', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700 md:col-span-2">Description<textarea maxLength={2000} rows={2} value={form.description} onChange={(event) => setField('description', event.target.value)} className="input-field mt-1" /></label>
        <label className="text-sm font-semibold text-slate-700 md:col-span-2">Benefits (one per line)<textarea rows={4} value={form.benefits} onChange={(event) => setField('benefits', event.target.value)} className="input-field mt-1" /></label>
        <div className="flex gap-2 md:col-span-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving...' : editId ? 'Save changes' : 'Create plan'}</button>
          {editId && <button type="button" onClick={() => { setEditId(''); setForm(EMPTY_PLAN); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">Cancel</button>}
        </div>
      </form>

      <div className="overflow-x-auto rounded-2xl bg-white">
        <table className="w-full min-w-[700px] text-left text-sm">
          <thead className="bg-slate-100 text-slate-600"><tr>{['Plan', 'Price', 'Validity', 'Discount', 'Status', 'Actions'].map((heading) => <th key={heading} className="p-3">{heading}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {plans.map((plan) => (
              <tr key={plan._id} className="text-slate-800">
                <td className="p-3 font-semibold">{plan.name}</td>
                <td className="p-3">₹{plan.price}</td>
                <td className="p-3">{plan.durationDays} days</td>
                <td className="p-3">{plan.discountPercent}%</td>
                <td className="p-3">{plan.isActive ? 'Active' : 'Disabled'}</td>
                <td className="p-3"><div className="flex gap-2">
                  <button type="button" onClick={() => editPlan(plan)} className="font-bold text-blue-700">Edit</button>
                  {plan.isActive && <button type="button" disabled={busy} onClick={() => deactivatePlan(plan)} className="font-bold text-red-700 disabled:opacity-50">Disable</button>}
                </div></td>
              </tr>
            ))}
            {!plans.length && <tr><td colSpan="6" className="p-5 text-center text-slate-500">No membership plans created.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
