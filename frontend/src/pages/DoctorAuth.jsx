import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuthStore } from '../store';

const EMPTY = {
  firstName: '', lastName: '', phone: '', email: '', password: '', confirmPassword: '',
  hospitalId: '', hospitalName: '', hospitalAddress: '', hospitalEmail: '', hospitalPhone: '',
  specialization: '', qualification: '', yearsOfExperience: '', medicalRegistrationNumber: '',
  location: '', description: '',
};

export default function DoctorAuth() {
  const location = useLocation();
  const navigate = useNavigate();
  const registering = location.pathname.endsWith('/register');
  const [form, setForm] = useState(EMPTY);
  const [hospitals, setHospitals] = useState([]);
  const [hospitalChoice, setHospitalChoice] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const login = useAuthStore((state) => state.login);
  const set = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  useEffect(() => {
    if (!registering) return;
    api.get('/hospitals/public').then(({ data }) => setHospitals(data.hospitals || []))
      .catch(() => setError('Could not load approved hospitals. You can submit hospital details for verification.'));
  }, [registering]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      if (registering) {
        if (form.password !== form.confirmPassword) throw new Error('Passwords do not match.');
        const payload = { ...form, hospitalId: hospitalChoice && hospitalChoice !== 'custom' ? hospitalChoice : '' };
        const { data } = await api.post('/doctors/register', payload);
        setMessage(data.message);
        setForm(EMPTY);
        setHospitalChoice('');
      } else {
        const { data } = await api.post('/doctors/login', { email: form.email, password: form.password });
        login({ ...data.doctor, role: 'doctor' }, data.token);
        navigate('/doctor/dashboard', { replace: true });
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Unable to continue.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[75vh] bg-blue-50 px-4 py-10">
      <section className="mx-auto max-w-3xl rounded-3xl border border-blue-100 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-7 text-center">
          <img src="/logo.png" alt="One Call Service" className="mx-auto mb-3 h-14 w-14 rounded-xl object-contain" />
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-700">Independent doctor portal</p>
          <h1 className="mt-2 text-3xl font-black text-blue-950">{registering ? 'Doctor Registration' : 'Hospital Doctor Login'}</h1>
          <p className="mt-2 text-sm text-slate-500">Doctor accounts are separate from hospital and provider accounts.</p>
        </div>
        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="mb-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message} You may sign in to view your verification status.</p>}
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {registering ? (
            <>
              <Field label="First Name" name="firstName" value={form.firstName} onChange={set} />
              <Field label="Last Name" name="lastName" value={form.lastName} onChange={set} />
              <Field label="Phone Number" name="phone" type="tel" value={form.phone} onChange={set} />
              <Field label="Email ID" name="email" type="email" value={form.email} onChange={set} />
              <Field label="Password" name="password" type="password" value={form.password} onChange={set} />
              <Field label="Confirm Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={set} />
              <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
                Hospital
                <select value={hospitalChoice} onChange={(event) => { setHospitalChoice(event.target.value); setForm((current) => ({ ...current, hospitalId: event.target.value === 'custom' ? '' : event.target.value })); }} className="input-field mt-1.5">
                  <option value="">Select an approved hospital (optional)</option>
                  {hospitals.map((hospital) => <option key={hospital._id} value={hospital._id}>{hospital.hospitalName}</option>)}
                  <option value="custom">Submit new hospital details for verification</option>
                </select>
              </label>
              {(!hospitalChoice || hospitalChoice === 'custom') && (
                <>
                  <Field label="Hospital Name" name="hospitalName" value={form.hospitalName} onChange={set} />
                  <Field label="Hospital Address" name="hospitalAddress" value={form.hospitalAddress} onChange={set} />
                  <Field label="Hospital Contact Email (optional)" name="hospitalEmail" type="email" value={form.hospitalEmail} onChange={set} required={false} />
                  <Field label="Hospital Contact Phone (optional)" name="hospitalPhone" type="tel" value={form.hospitalPhone} onChange={set} required={false} />
                </>
              )}
              <Field label="Specialization" name="specialization" value={form.specialization} onChange={set} />
              <Field label="Qualification" name="qualification" value={form.qualification} onChange={set} />
              <Field label="Years of Experience" name="yearsOfExperience" type="number" value={form.yearsOfExperience} onChange={set} />
              <Field label="Medical Registration Number" name="medicalRegistrationNumber" value={form.medicalRegistrationNumber} onChange={set} />
              <Field label="Location" name="location" value={form.location} onChange={set} />
              <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
                Description
                <textarea name="description" rows={3} maxLength={2000} value={form.description} onChange={set} className="input-field mt-1.5" />
              </label>
            </>
          ) : (
            <>
              <Field label="Email ID" name="email" type="email" value={form.email} onChange={set} />
              <Field label="Password" name="password" type="password" value={form.password} onChange={set} />
            </>
          )}
          <button type="submit" disabled={loading} className="btn-primary py-3 sm:col-span-2">
            {loading ? 'Please wait...' : registering ? 'Submit for Admin Verification' : 'Doctor Login'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          {registering ? 'Already registered?' : 'Not registered yet?'}{' '}
          <Link to={registering ? '/doctor/login' : '/doctor/register'} className="font-bold text-blue-700">
            {registering ? 'Doctor login' : 'Register as a doctor'}
          </Link>
        </p>
        <Link to="/login" className="mt-4 block text-center text-xs font-semibold text-slate-500">Choose a different portal</Link>
      </section>
    </main>
  );
}

function Field({ label, name, value, onChange, type = 'text', required = true }) {
  return (
    <label className="block text-sm font-bold text-slate-700">
      {label}
      <input name={name} type={type} required={required} min={type === 'number' ? 0 : undefined} max={type === 'number' ? 70 : undefined} minLength={name === 'password' ? 8 : undefined} maxLength={200} value={value} onChange={onChange} className="input-field mt-1.5" />
    </label>
  );
}
