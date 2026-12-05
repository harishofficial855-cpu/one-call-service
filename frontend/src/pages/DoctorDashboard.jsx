import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store';

export default function DoctorDashboard() {
  const [doctor, setDoctor] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState('');
  const [isAvailable, setIsAvailable] = useState(false);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/doctors/me').then(({ data }) => {
      setDoctor(data.doctor);
      setAvailability(data.doctor.availability || '');
      setIsAvailable(data.doctor.isAvailable);
    }).catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load your doctor profile.'));
  }, []);

  const saveAvailability = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { data } = await api.put('/doctors/profile', { availability, isAvailable });
      setDoctor(data.doctor);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to update availability.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="container-custom min-h-[65vh] py-10">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Hospital doctor portal</p>
          <h1 className="mt-2 text-3xl font-black text-blue-950">Doctor Dashboard</h1>
        </div>
        <button type="button" onClick={() => { logout(); navigate('/doctor/login', { replace: true }); }} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold">Sign out</button>
      </div>
      {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {doctor && (
        <div className="grid gap-5 lg:grid-cols-[1fr_0.8fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">{doctor.firstName} {doctor.lastName}</h2>
            <p className="mt-1 text-slate-600">{doctor.specialization} · {doctor.qualification}</p>
            <p className="mt-3 text-sm text-slate-600">{doctor.hospitalName} · {doctor.location}</p>
            <p className="mt-4 text-sm text-slate-600">Experience: {doctor.yearsOfExperience} years</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Status label={`Registration: ${doctor.approvalStatus}`} approved={doctor.approvalStatus === 'Approved'} />
              <Status label={`Professional verification: ${doctor.verificationStatus}`} approved={doctor.verificationStatus === 'Verified'} />
            </div>
            {doctor.rejectionReason && <p className="mt-4 text-sm text-red-700">Review note: {doctor.rejectionReason}</p>}
            {doctor.approvalStatus !== 'Approved' && <p className="mt-4 text-sm text-slate-600">Your profile is not displayed publicly until admin approval and professional verification are complete.</p>}
          </section>
          <form onSubmit={saveAvailability} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">Availability</h2>
            <label className="mt-4 flex items-center gap-3 text-sm font-semibold text-slate-700">
              <input type="checkbox" checked={isAvailable} onChange={(event) => setIsAvailable(event.target.checked)} />
              Accepting appointment enquiries
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700">
              Availability details
              <textarea rows={4} maxLength={500} value={availability} onChange={(event) => setAvailability(event.target.value)} className="input-field mt-1.5" placeholder="Days and hours" />
            </label>
            <button type="submit" disabled={saving} className="btn-primary mt-4 w-full py-3">{saving ? 'Saving...' : 'Save Availability'}</button>
          </form>
        </div>
      )}
    </main>
  );
}

function Status({ label, approved }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-bold ${approved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{label}</span>;
}
