import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api from '../services/api';

export default function ProviderRegistrationPayment() {
  const location = useLocation();
  const reference = new URLSearchParams(location.hash.slice(1)).get('ref') || '';
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const checkStatus = useCallback(async () => {
    if (!reference) {
      setError('Payment reference is missing. Return to provider registration or contact support.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/auth/provider/registration-payment-status', { reference });
      setStatus(data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Payment status could not be verified right now.');
    } finally {
      setLoading(false);
    }
  }, [reference]);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  return (
    <main className="min-h-[70vh] bg-blue-50 px-4 py-12">
      <section className="mx-auto max-w-xl rounded-3xl border border-blue-100 bg-white p-8 text-center shadow-xl">
        <h1 className="text-2xl font-black text-blue-950">Provider registration payment</h1>
        <p className="mt-3 text-sm text-slate-600">Registration is confirmed only after the backend verifies the ₹1,000 payment with Cashfree.</p>
        {loading && <p role="status" className="mt-6 text-sm text-blue-800">Checking payment with Cashfree...</p>}
        {error && <p role="alert" className="mt-6 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {status?.paymentStatus === 'Paid' && (
          <div className="mt-6 rounded-xl bg-emerald-50 p-4 text-left text-sm text-emerald-900">
            <p className="font-bold">Payment verified.</p>
            <p className="mt-1">Provider approval status: {status.approvalStatus}.</p>
            {status.approvalStatus === 'Approved' && <Link to="/provider/login" className="mt-3 inline-block font-bold underline">Continue to provider login</Link>}
          </div>
        )}
        {status?.paymentStatus === 'Pending' && (
          <div className="mt-6 flex flex-col gap-3">
            <p className="text-sm font-semibold text-amber-800">No successful payment has been confirmed yet.</p>
            {status.paymentUrl && <a href={status.paymentUrl} className="btn-primary py-3">Continue to secure Cashfree checkout</a>}
          </div>
        )}
        <button type="button" onClick={checkStatus} disabled={loading} className="mt-6 rounded-xl border border-blue-200 px-4 py-2 text-sm font-bold text-blue-800 disabled:opacity-50">
          Check payment status
        </button>
      </section>
    </main>
  );
}
