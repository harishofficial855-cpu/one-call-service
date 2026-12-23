import { asyncHandler } from '../middleware/errorHandler.js';
import {
  normalizeProviderPhone,
  ProviderPhoneOtpError,
  sendProviderPhoneOtp,
  verifyProviderPhoneOtp,
} from '../services/providerPhoneOtp.js';
import { createProviderPhoneVerification } from '../services/providerPhoneVerification.js';

const respondToOtpError = (res, error) => {
  if (!(error instanceof ProviderPhoneOtpError)) throw error;
  return res.status(error.statusCode).json({ success: false, message: error.message });
};

export const requestProviderPhoneOtp = asyncHandler(async (req, res) => {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  try {
    await sendProviderPhoneOtp(phone);
  } catch (error) {
    return respondToOtpError(res, error);
  }
  return res.status(200).json({ success: true, message: 'Verification code sent.' });
});

export const verifyProviderPhoneOtpCode = asyncHandler(async (req, res) => {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  try {
    const verified = await verifyProviderPhoneOtp(phone, otp);
    if (!verified) return res.status(400).json({ success: false, message: 'The verification code is invalid or expired.' });
    const verificationToken = await createProviderPhoneVerification(normalizeProviderPhone(phone));
    return res.status(200).json({ success: true, verificationToken });
  } catch (error) {
    return respondToOtpError(res, error);
  }
});
