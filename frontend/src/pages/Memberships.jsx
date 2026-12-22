import React, { useEffect, useState } from 'react';
import { Check, Crown } from 'lucide-react';
import api from '../services/api';
import { openCashfreeCheckout } from '../services/cashfreeCheckout';

export default function Memberships() {
  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [busyPlan, setBusyPlan] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadMemberships = async () => {
    const [plansResult, subscriptionsResult] = await Promise.all([
      api.get('/memberships/plans'),
      api.get('/memberships/my'),
    ]);
    setPlans(plansResult.data.plans || []);
    setSubscriptions(subscriptionsResult.data.subscriptions || []);
  };

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/memberships/plans'), api.get('/memberships/my')])
      .then(([plansResult, subscriptionsResult]) => {
        if (!active) return;
        setPlans(plansResult.data.plans || []);
        setSubscriptions(subscriptionsResult.data.subscriptions || []);
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Membership plans could not be loaded.');
      });
    return () => { active = false; };
  }, []);

  const purchase = async (plan) => {
    setBusyPlan(plan._id);
    setError('');
    setMessage('');
    try {
      const { data } = await api.post(`/memberships/plans/${plan._id}/purchase`);
      if (data.paymentSessionId) {
        const result = await openCashfreeCheckout(data.paymentSessionId, data.cashfreeEnvironment);
        if (result?.error) throw new Error(result.error.message || 'Cashfree checkout could not be started.');
        return;
      }
      setMessage(data.message || `${plan.name} membership activated.`);
      await loadMemberships();
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Membership purchase could not be completed.');
    } finally {
      setBusyPlan('');
    }
  };

  const activeMemberships = subscriptions.filter((subscription) =>
    subscription.status === 'Active' && subscription.isActive && new Date(subscription.endDate) > new Date()
  );

  return (
    <section className="min-h-[60vh] bg-slate-50 py-10 sm:py-14">
      <div className="container-custom">
        <div className="max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-blue-700">One Call Service</p>
          <h1 className="mt-2 flex items-center gap-3 text-3xl font-extrabold text-slate-900 sm:text-4xl">
            <Crown className="h-8 w-8 text-amber-500" /> Membership plans
          </h1>
          <p className="mt-3 text-slate-600">View your active plan and any eligible service discounts before booking.</p>
        </div>

        {error && <p role="alert" className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
        {message && <p role="status" className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">{message}</p>}
        {activeMemberships.length > 0 && (
          <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <h2 className="font-bold text-emerald-900">Your active memberships</h2>
            <ul className="mt-2 space-y-1 text-sm text-emerald-800">
              {activeMemberships.map((subscription) => (
                <li key={subscription._id}>
                  {subscription.planName} — valid through {new Date(subscription.endDate).toLocaleDateString()}
                  {subscription.discountPercent > 0 ? ` · ${subscription.discountPercent}% eligible service discount` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        {plans.length ? (
          <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <article key={plan._id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-xl font-extrabold text-slate-900">{plan.name}</h2>
                {plan.description && <p className="mt-2 text-sm text-slate-600">{plan.description}</p>}
                <p className="mt-5 text-3xl font-extrabold text-blue-800">₹{plan.price}<span className="ml-1 text-sm font-medium text-slate-500">/ {plan.durationDays} days</span></p>
                {plan.discountPercent > 0 && <p className="mt-2 text-sm font-semibold text-emerald-700">{plan.discountPercent}% off eligible bookings{plan.maxDiscount ? `, up to ₹${plan.maxDiscount}` : ''}</p>}
                <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
                  {(plan.benefits || []).map((benefit) => (
                    <li key={benefit} className="flex gap-2"><Check className="h-4 w-4 shrink-0 text-emerald-600" />{benefit}</li>
                  ))}
                </ul>
                <button type="button" disabled={busyPlan === plan._id} onClick={() => purchase(plan)} className="mt-6 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50">
                  {busyPlan === plan._id ? 'Processing...' : 'Choose membership'}
                </button>
              </article>
            ))}
          </div>
        ) : !error ? <p className="mt-8 rounded-xl bg-white p-6 text-slate-600">No membership plans are available right now.</p> : null}
      </div>
    </section>
  );
}
