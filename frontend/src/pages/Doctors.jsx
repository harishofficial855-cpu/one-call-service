import { useEffect, useState } from 'react';
import api from '../services/api';

export default function Doctors() {
  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/doctors/public').then(({ data }) => setDoctors(data.doctors || []))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Unable to load doctors.'));
  }, []);

  return (
    <main className="container-custom min-h-[60vh] py-10">
      <h1 className="text-3xl font-black text-blue-950">Verified Hospital Doctors</h1>
      <p className="mt-2 text-sm text-slate-600">Only profiles approved and verified by One Call Service administration are displayed.</p>
      {error && <p role="alert" className="mt-5 text-red-700">{error}</p>}
      {!error && doctors.length === 0 && <p className="mt-8 rounded-xl bg-slate-50 p-6 text-slate-600">No approved doctors are currently listed.</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {doctors.map((doctor) => (
          <article key={doctor._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">Verified</span>
            <h2 className="mt-4 text-xl font-bold text-slate-900">Dr. {doctor.firstName} {doctor.lastName}</h2>
            <p className="mt-1 font-semibold text-blue-800">{doctor.specialization}</p>
            <p className="mt-2 text-sm text-slate-600">{doctor.qualification} · {doctor.yearsOfExperience} years</p>
            <p className="mt-3 text-sm text-slate-600">{doctor.hospitalName}</p>
            <p className="text-sm text-slate-500">{doctor.location}</p>
            {doctor.description && <p className="mt-3 text-sm leading-6 text-slate-600">{doctor.description}</p>}
            <p className="mt-4 text-sm font-semibold text-emerald-700">{doctor.availability || 'Available for enquiries'}</p>
          </article>
        ))}
      </div>
    </main>
  );
}
