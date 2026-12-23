const MSG91_OTP_URL = 'https://control.msg91.com/api/v5/otp';

export class ProviderPhoneOtpError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'ProviderPhoneOtpError';
    this.statusCode = statusCode;
  }
}

const getConfiguration = () => {
  const authKey = process.env.MSG91_AUTH_KEY?.trim();
  const templateId = process.env.MSG91_OTP_TEMPLATE_ID?.trim();
  if (!authKey || !templateId) {
    throw new ProviderPhoneOtpError('Phone verification is not configured.', 503);
  }
  return { authKey, templateId };
};

export const normalizeProviderPhone = (phone) => {
  if (typeof phone !== 'string') return null;
  const digits = phone.replace(/[\s()+-]/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return null;
};

const parseProviderResponse = async (response) => {
  try {
    return await response.json();
  } catch {
    throw new ProviderPhoneOtpError('Phone verification service returned an invalid response.');
  }
};

export const sendProviderPhoneOtp = async (phone, fetchImpl = fetch) => {
  const mobile = normalizeProviderPhone(phone);
  if (!mobile) throw new ProviderPhoneOtpError('Enter a valid Indian mobile number.', 400);
  const { authKey, templateId } = getConfiguration();
  const url = new URL(MSG91_OTP_URL);
  url.searchParams.set('template_id', templateId);
  url.searchParams.set('mobile', mobile);

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', authkey: authKey },
      body: JSON.stringify({}),
    });
  } catch {
    throw new ProviderPhoneOtpError('Unable to contact the phone verification service.');
  }

  const payload = await parseProviderResponse(response);
  if (!response.ok || payload?.type !== 'success') {
    throw new ProviderPhoneOtpError('Unable to send the verification code.');
  }
};

export const verifyProviderPhoneOtp = async (phone, otp, fetchImpl = fetch) => {
  const mobile = normalizeProviderPhone(phone);
  if (!mobile) throw new ProviderPhoneOtpError('Enter a valid Indian mobile number.', 400);
  if (typeof otp !== 'string' || !/^\d{4,9}$/.test(otp)) return false;
  const { authKey } = getConfiguration();
  const url = new URL(`${MSG91_OTP_URL}/verify`);
  url.searchParams.set('mobile', mobile);
  url.searchParams.set('otp', otp);

  let response;
  try {
    response = await fetchImpl(url, { headers: { authkey: authKey } });
  } catch {
    throw new ProviderPhoneOtpError('Unable to contact the phone verification service.');
  }

  const payload = await parseProviderResponse(response);
  if (response.status === 401 || response.status === 403 || response.status >= 500) {
    throw new ProviderPhoneOtpError('Phone verification service is unavailable.');
  }
  return response.ok && payload?.type === 'success';
};
