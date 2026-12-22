import { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';

const SERVICE_CATEGORIES = [
  'Haircut', 'Women Haircut', 'Plumber', 'Electrician', 'Water Tank Cleaning',
  'House Cleaning', 'Painting Service', 'Electronics Repair Service', 'Home Construction',
  'Chef', 'Security', 'Water Can', 'Tent Service', 'Goat Cutter', 'Chicken Cutter',
  'Yoga & Diet Teacher', 'Nurse', 'Physiotherapy', 'Food Diet Teacher', 'Caretaker', 'Other',
];

const INITIAL = {
  firstName: '', lastName: '', phone: '', email: '', serviceCategory: '',
  experience: '', location: '', description: '', password: '', confirmPassword: '',
};

const INITIAL_FILES = {
  profilePhoto: null,
  identityDocument: null,
  panDocument: null,
  licenseDocument: null,
};

export default function ProviderRegistration() {
  const [form, setForm] = useState(INITIAL);
  const [files, setFiles] = useState(INITIAL_FILES);
  const [otp, setOtp] = useState('');
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [verificationToken, setVerificationToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);

  const update = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setError('');
    setSuccess('');
    if (name === 'phone') {
      setVerifiedPhone('');
      setVerificationToken('');
      setOtpSent(false);
      setOtp('');
    }
  };

  const updateFile = (event) => {
    const file = event.target.files?.[0] || null;
    const maximumBytes = event.target.name === 'profilePhoto' ? 1024 * 1024 : 5 * 1024 * 1024;
    if (file && file.size > maximumBytes) {
      event.target.value = '';
      setFiles((current) => ({ ...current, [event.target.name]: null }));
      setError(event.target.name === 'profilePhoto'
        ? 'Profile image must be smaller than 1 MB.'
        : 'Documents must be 5 MB or smaller.');
      return;
    }
    setFiles((current) => ({ ...current, [event.target.name]: file }));
    setError('');
  };

  const requestOtp = async () => {
    setError('');
    setVerifiedPhone('');
    setVerificationToken('');
    setOtpLoading(true);
    try {
      await api.post('/auth/provider/phone-otp/request', { phone: form.phone.trim() });
      setOtpSent(true);
      setOtp('');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to send a verification code.');
    } finally {
      setOtpLoading(false);
    }
  };

  const verifyOtp = async () => {
    setError('');
    setOtpLoading(true);
    try {
      const { data } = await api.post('/auth/provider/phone-otp/verify', {
        phone: form.phone.trim(),
        otp: otp.trim(),
      });
      setVerifiedPhone(form.phone.trim());
      setVerificationToken(data.verificationToken);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Unable to verify this mobile number.');
    } finally {
      setOtpLoading(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError('');
    setSuccess('');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (!verificationToken || verifiedPhone !== form.phone.trim()) {
      return setError('Verify your mobile number before submitting the application.');
    }
    if (!files.profilePhoto || !files.identityDocument) {
      return setError('Upload a profile image and identity document to continue.');
    }

    setLoading(true);
    const payload = new FormData();
    Object.entries(form).forEach(([key, value]) => payload.append(key, value));
    payload.append('phoneVerificationToken', verificationToken);
    Object.entries(files).forEach(([key, file]) => {
      if (file) payload.append(key, file);
    });

    try {
      const { data } = await api.post('/auth/provider/register', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSuccess(data.message || 'Provider application submitted for admin review.');
      formElement.reset();
      setForm(INITIAL);
      setFiles(INITIAL_FILES);
      setOtp('');
      setVerifiedPhone('');
      setVerificationToken('');
      setOtpSent(false);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Provider registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-[75vh] bg-blue-50 px-4 py-10">
      <section className="mx-auto max-w-3xl rounded-3xl border border-blue-100 bg-white p-7 shadow-xl sm:p-9">
        <div className="mb-7 text-center">
          <img src="/logo.png" alt="One Call Service" className="mx-auto mb-3 h-14 w-14 rounded-xl object-contain" />
          <h1 className="text-3xl font-black text-blue-950">Service Provider Registration</h1>
          <p className="mt-2 text-sm text-slate-500">Submit your details for admin review. You can sign in after your application is approved.</p>
        </div>
        {error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {success && (
          <div role="status" className="mb-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-bold">{success}</p>
            <Link to="/provider/login" className="mt-2 inline-block font-bold underline">Provider login</Link>
          </div>
        )}
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="First Name" name="firstName" value={form.firstName} onChange={update} />
          <Field label="Last Name" name="lastName" value={form.lastName} onChange={update} />
          <label className="block text-sm font-bold text-slate-700">
            Mobile Number
            <div className="mt-1.5 flex gap-2">
              <input name="phone" type="tel" required maxLength={30} value={form.phone} onChange={update} placeholder="9876543210 or +91 9876543210" className="input-field min-w-0 flex-1" />
              <button type="button" disabled={otpLoading || !form.phone.trim()} onClick={requestOtp} className="rounded-xl border border-blue-200 px-3 text-xs font-bold text-blue-800 disabled:opacity-50">
                {otpLoading ? 'Sending...' : otpSent ? 'Resend code' : 'Send code'}
              </button>
            </div>
          </label>
          <label className="block text-sm font-bold text-slate-700">
            Mobile verification code
            <div className="mt-1.5 flex gap-2">
              <input aria-label="Mobile verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={9} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, ''))} className="input-field min-w-0 flex-1" disabled={!otpSent || Boolean(verifiedPhone)} />
              <button type="button" disabled={otpLoading || !otpSent || otp.length < 4 || Boolean(verifiedPhone)} onClick={verifyOtp} className="rounded-xl border border-blue-200 px-3 text-xs font-bold text-blue-800 disabled:opacity-50">
                {otpLoading ? 'Checking...' : verifiedPhone ? 'Verified' : 'Verify'}
              </button>
            </div>
          </label>
          {verifiedPhone && <p className="text-xs font-semibold text-emerald-700 sm:col-span-2">Mobile number verified.</p>}
          <Field label="Email ID" name="email" type="email" value={form.email} onChange={update} />
          <label className="block text-sm font-bold text-slate-700">
            Service Category
            <select name="serviceCategory" value={form.serviceCategory} onChange={update} required className="input-field mt-1.5">
              <option value="">Select a category</option>
              {SERVICE_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <Field label="Experience" name="experience" value={form.experience} onChange={update} placeholder="e.g. 3 years" />
          <Field label="Location" name="location" value={form.location} onChange={update} />
          <Field label="Create Password" name="password" type="password" value={form.password} onChange={update} />
          <Field label="Rewrite Password" name="confirmPassword" type="password" value={form.confirmPassword} onChange={update} />
          <FileField label="Profile Image" name="profilePhoto" accept="image/jpeg,image/png,image/webp" onChange={updateFile} required />
          <FileField label="Identity Document" name="identityDocument" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={updateFile} required />
          <FileField label="PAN Document (optional)" name="panDocument" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={updateFile} />
          <FileField label="Service License (optional)" name="licenseDocument" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={updateFile} />
          <label className="block text-sm font-bold text-slate-700 sm:col-span-2">
            Description
            <textarea name="description" rows={4} maxLength={2000} required value={form.description} onChange={update} className="input-field mt-1.5" />
          </label>
          <button type="submit" disabled={loading || !verificationToken || verifiedPhone !== form.phone.trim()} className="btn-primary py-3 sm:col-span-2">
            {loading ? 'Submitting application...' : 'Submit provider application'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-slate-600">
          Already registered? <Link to="/provider/login" className="font-bold text-blue-700">Provider login</Link>
        </p>
      </section>
    </main>
  );
}

function Field({ label, name, value, onChange, type = 'text', placeholder }) {
  return (
    <label className="block text-sm font-bold text-slate-700">
      {label}
      <input name={name} type={type} required minLength={name.includes('assword') ? 8 : undefined} maxLength={200} value={value} onChange={onChange} placeholder={placeholder} className="input-field mt-1.5" />
    </label>
  );
}

function FileField({ label, name, accept, onChange, required = false }) {
  return (
    <label className="block text-sm font-bold text-slate-700">
      {label}
      <input name={name} type="file" accept={accept} required={required} onChange={onChange} className="input-field mt-1.5 text-xs" />
    </label>
  );
}
