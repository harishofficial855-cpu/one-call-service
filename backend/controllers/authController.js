import User from '../models/User.js';
import Provider, { PROVIDER_SERVICE_CATEGORIES } from '../models/Provider.js';
import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import Hospital from '../models/Hospital.js';
import Doctor from '../models/Doctor.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';
import { OAuth2Client } from 'google-auth-library';
import { isEmailConfigured, sendCustomerPasswordReset } from '../services/email.js';
import { createNotifications } from '../services/notifications.js';
import { normalizeProviderPhone } from '../services/providerPhoneOtp.js';
import { consumeProviderPhoneVerification } from '../services/providerPhoneVerification.js';
import {
  deleteProviderRegistrationUploads,
  ProviderUploadValidationError,
  storeProviderRegistrationUploads,
} from '../services/providerUploadStorage.js';
import ServiceCategory from '../models/ServiceCategory.js';

const googleOAuthClient = new OAuth2Client();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const generateToken = (user) => {
  return signJwtToken({
    id: user._id,
    email: user.email,
    role: user.role,
  });
};

export const register = asyncHandler(async (req, res) => {
  const {
    name, firstName, lastName, email, password, confirmPassword, phone, role,
    address, profilePhoto,
  } = req.body || {};

  if (
    typeof name !== 'string' || !name.trim() || name.trim().length > 160 ||
    typeof email !== 'string' || typeof password !== 'string' ||
    typeof phone !== 'string' || !phone.trim()
  ) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  if (role && role !== 'customer') {
    return res.status(400).json({ success: false, message: 'Use the dedicated registration flow for this account type' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone.trim();
  if (!EMAIL_PATTERN.test(normalizedEmail) || !/^[+()\d\s-]{7,30}$/.test(normalizedPhone)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address and phone number' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be 8 to 128 characters' });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: 'Passwords do not match' });
  }

  const [userDuplicate, hospitalDuplicate, doctorDuplicate, phoneUser, phoneHospital, phoneDoctor] = await Promise.all([
    User.exists({ email: normalizedEmail }),
    Hospital.exists({ email: normalizedEmail }),
    Doctor.exists({ email: normalizedEmail }),
    User.exists({ phone: normalizedPhone }),
    Hospital.exists({ phone: normalizedPhone }),
    Doctor.exists({ phone: normalizedPhone }),
  ]);
  if (userDuplicate || hospitalDuplicate || doctorDuplicate) {
    return res.status(409).json({ success: false, message: 'Email already registered' });
  }
  if (phoneUser || phoneHospital || phoneDoctor) {
    return res.status(409).json({ success: false, message: 'Phone number already registered' });
  }

  const userData = {
    name: name.trim(), email: normalizedEmail, password, phone: normalizedPhone,
    firstName: typeof firstName === 'string' ? firstName.trim() : name.trim().split(/\s+/)[0],
    lastName: typeof lastName === 'string' ? lastName.trim() : name.trim().split(/\s+/).slice(1).join(' '),
    role: 'customer',
    profilePhoto: typeof profilePhoto === 'string' ? profilePhoto : '',
    address: typeof address === 'string' ? { street: address } : address,
  };
  let user;
  try {
    user = await User.create(userData);
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Email or phone already registered' });
    throw error;
  }

  const token = generateToken(user);

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      profilePhoto: user.profilePhoto,
      address: user.address,
    },
  });
});

const loginAccount = (expectedRole) => asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};

  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required',
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({
    email: normalizedEmail,
    authProvider: 'local',
    ...(expectedRole ? { role: expectedRole } : {}),
  }).select('+password');

  if (!user || !user.isActive || !(await user.matchPassword(password))) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password',
    });
  }
  if (expectedRole === 'provider' && user.approvalStatus !== 'Approved') {
    return res.status(403).json({
      success: false,
      message: 'Your provider application must be approved before you can sign in.',
    });
  }

  const token = generateToken(user);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      approvalStatus: user.approvalStatus,
      profilePhoto: user.profilePhoto,
      address: user.address,
    },
  });
});

export const login = loginAccount();
export const loginCustomer = loginAccount('customer');
export const loginProvider = loginAccount('provider');

export const createProviderRegistrationHandler = ({
  storeUploads = storeProviderRegistrationUploads,
  deleteUploads = deleteProviderRegistrationUploads,
} = {}) => asyncHandler(async (req, res) => {
  const {
    firstName, lastName, name, phone, email, password, confirmPassword,
    serviceCategory, experience, location, description, phoneVerificationToken,
  } = req.body || {};
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedPhone = typeof phone === 'string' ? phone.trim() : '';
  const providerName = [firstName, lastName].filter((part) => typeof part === 'string' && part.trim())
    .map((part) => part.trim()).join(' ') || (typeof name === 'string' ? name.trim() : '');
  if (
    !providerName ||
    !EMAIL_PATTERN.test(normalizedEmail) ||
    !/^[+()\d\s-]{7,30}$/.test(normalizedPhone) ||
    !normalizeProviderPhone(normalizedPhone) ||
    typeof password !== 'string' ||
    typeof confirmPassword !== 'string' ||
    typeof serviceCategory !== 'string' ||
    !(typeof experience === 'string' || typeof experience === 'number') ||
    typeof location !== 'string' ||
    !location.trim() ||
    typeof description !== 'string' ||
    !description.trim()
  ) {
    return res.status(400).json({ success: false, message: 'Complete all required provider registration fields' });
  }
  if (
    providerName.length > 160 ||
    String(experience).trim().length > 80 ||
    location.trim().length > 200 ||
    description.trim().length > 2000
  ) {
    return res.status(400).json({ success: false, message: 'Provider registration fields exceed their allowed lengths' });
  }
  const dynamicCategory = SERVICE_CATEGORIES.includes(serviceCategory) || PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory)
    ? false
    : await ServiceCategory.exists({ name: serviceCategory.trim(), isActive: true });
  if (!SERVICE_CATEGORIES.includes(serviceCategory) && !PROVIDER_SERVICE_CATEGORIES.includes(serviceCategory) && !dynamicCategory) {
    return res.status(400).json({ success: false, message: 'Select a valid service category' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be 8 to 128 characters' });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: 'Passwords do not match' });
  }
  if (!req.files?.profilePhoto?.[0] || !req.files?.identityDocument?.[0]) {
    return res.status(400).json({ success: false, message: 'A profile image and identity document are required.' });
  }
  const [userEmail, hospitalEmail, doctorEmail, userPhone, hospitalPhone, doctorPhone] = await Promise.all([
    User.exists({ email: normalizedEmail }),
    Hospital.exists({ email: normalizedEmail }),
    Doctor.exists({ email: normalizedEmail }),
    User.exists({ phone: normalizedPhone }),
    Hospital.exists({ phone: normalizedPhone }),
    Doctor.exists({ phone: normalizedPhone }),
  ]);
  if (userEmail || hospitalEmail || doctorEmail) return res.status(409).json({ success: false, message: 'Email already registered' });
  if (userPhone || hospitalPhone || doctorPhone) return res.status(409).json({ success: false, message: 'Phone number already registered' });

  const phoneVerified = await consumeProviderPhoneVerification(
    normalizeProviderPhone(normalizedPhone),
    phoneVerificationToken
  );
  if (!phoneVerified) {
    return res.status(403).json({ success: false, message: 'Verify this mobile number before submitting the application.' });
  }

  let user;
  let provider;
  let uploadReferences;
  try {
    user = await User.create({
      name: providerName,
      firstName: typeof firstName === 'string' ? firstName.trim() : providerName.split(' ')[0],
      lastName: typeof lastName === 'string' ? lastName.trim() : '',
      email: normalizedEmail,
      phone: normalizedPhone,
      password,
      role: 'provider',
      approvalStatus: 'Pending',
    });
    uploadReferences = await storeUploads(req.files, user._id);
    user.profilePhoto = uploadReferences.profilePhoto;
    await user.save();
    const category = serviceCategory;
    provider = await Provider.create({
      userId: user._id,
      serviceCategory,
      experience: String(experience).trim(),
      location: location.trim(),
      serviceLocations: [location.trim()],
      description: description.trim(),
      isVerified: false,
      isActive: true,
      documents: uploadReferences.documents,
    });
    await Service.create({
      name: `${serviceCategory} Service`,
      category,
      description: description.trim(),
      basePrice: 0,
      isActive: false,
      approvalStatus: 'Pending',
      providerName,
      phone: normalizedPhone,
      experience: String(experience).trim(),
      serviceLocation: location.trim(),
      address: location.trim(),
      profilePhoto: uploadReferences.profilePhoto,
      createdBy: user._id,
    });
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    await createNotifications(admins.map(({ _id }) => ({
      userId: _id,
      type: 'Provider Registration',
      title: 'New provider registration',
      message: `${providerName} submitted a ${serviceCategory} provider application for review.`,
      bookingId: undefined,
    })));

    return res.status(201).json({
      success: true,
      message: 'Provider application submitted for admin review.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        approvalStatus: user.approvalStatus,
      },
      provider: { id: provider._id, serviceCategory, location: provider.location, approvalStatus: 'Pending' },
    });
  } catch (error) {
    if (user?._id) {
      await Promise.all([
        Service.deleteMany({ createdBy: user._id }),
        Provider.deleteOne({ userId: user._id }),
        User.deleteOne({ _id: user._id }),
      ]);
    }
    if (uploadReferences) {
      try {
        await deleteUploads(uploadReferences);
      } catch (cleanupError) {
        console.error('Provider registration upload cleanup failed.', cleanupError);
      }
    }
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Email or phone already registered' });
    if (error instanceof ProviderUploadValidationError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    throw error;
  }
});

export const registerProvider = createProviderRegistrationHandler();

export const loginWithGoogle = asyncHandler(async (req, res) => {
  const idToken = req.body?.credential;
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return res.status(503).json({ success: false, message: 'Google sign-in is not configured' });
  }
  if (typeof idToken !== 'string' || idToken.length > 10000) {
    return res.status(400).json({ success: false, message: 'A valid Google credential is required' });
  }
  let payload;
  try {
    const ticket = await googleOAuthClient.verifyIdToken({ idToken, audience: clientId });
    payload = ticket.getPayload();
  } catch {
    return res.status(401).json({ success: false, message: 'Google credential is invalid or expired' });
  }
  if (!payload?.email || payload.email_verified !== true || !payload.sub) {
    return res.status(401).json({ success: false, message: 'Google account email must be verified' });
  }
  const email = payload.email.toLowerCase();
  let user = await User.findOne({ $or: [{ googleId: payload.sub }, { email }] });
  if (user && user.role !== 'customer') {
    return res.status(409).json({ success: false, message: 'This email belongs to a different portal' });
  }
  if (!user) {
    const [hospital, doctor] = await Promise.all([
      Hospital.exists({ email }),
      Doctor.exists({ email }),
    ]);
    if (hospital || doctor) {
      return res.status(409).json({ success: false, message: 'This email belongs to a different portal' });
    }
    user = await User.create({
      name: payload.name || email.split('@')[0],
      email,
      authProvider: 'google',
      googleId: payload.sub,
      role: 'customer',
    });

  } else if (user.googleId && user.googleId !== payload.sub) {
    return res.status(409).json({ success: false, message: 'Google account does not match the linked customer account' });
  } else {
    user.googleId = payload.sub;
    await user.save();
  }
  if (!user.isActive) return res.status(403).json({ success: false, message: 'Customer account is suspended' });
  return res.status(200).json({
    success: true,
    message: 'Google sign-in successful',
    token: generateToken(user),
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    },
  });
});

export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  res.status(200).json({
    success: true,
    user,
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, phone, profilePhoto, address } = req.body;
  const updates = { updatedAt: Date.now() };
  if (name !== undefined) updates.name = name;
  if (phone !== undefined) updates.phone = phone;
  if (profilePhoto !== undefined) updates.profilePhoto = profilePhoto;
  if (address !== undefined) updates.address = address;

  const user = await User.findByIdAndUpdate(req.user.id, updates, {
    returnDocument: 'after',
    runValidators: true,
  });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    user,
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ success: false, message: 'Provide a valid current password and an 8 to 128 character new password' });
  }

  const user = await User.findById(req.user.id).select('+password');
  if (!user || user.authProvider !== 'local') {
    return res.status(404).json({ success: false, message: 'Local password account not found' });
  }

  const isPasswordCorrect = await user.matchPassword(currentPassword);

  if (!isPasswordCorrect) {
    return res.status(401).json({
      success: false,
      message: 'Current password is incorrect',
    });
  }

  user.password = newPassword;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
  });
});

export const requestCustomerPasswordReset = asyncHandler(async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address' });
  }
  const user = await User.findOne({ email, role: 'customer', authProvider: 'local' });
  if (!user) {
    return res.status(200).json({ success: true, message: 'If that customer account exists, password reset instructions will be sent.' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ success: false, message: 'Password reset email is not configured' });
  }
  const token = randomBytes(32).toString('hex');
  user.passwordResetTokenHash = createHash('sha256').update(token).digest('hex');
  user.passwordResetExpiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await user.save();
  const resetUrl = new URL(`/reset-password/${token}`, process.env.FRONTEND_URL || 'http://localhost:5173').toString();
  try {
    await sendCustomerPasswordReset(email, resetUrl);
  } catch {
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();
    console.error('Customer password reset email delivery failed.');
    return res.status(502).json({ success: false, message: 'Password reset email could not be delivered' });
  }
  return res.status(200).json({
    success: true,
    message: 'If that customer account exists, password reset instructions will be sent.',
  });
});

export const resetCustomerPassword = asyncHandler(async (req, res) => {
  const { token, password, confirmPassword } = req.body || {};
  if (typeof token !== 'string' || !/^[a-f\d]{64}$/i.test(token)) {
    return res.status(400).json({ success: false, message: 'Password reset token is invalid or expired' });
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be 8 to 128 characters' });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ success: false, message: 'Passwords do not match' });
  }
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({
    role: 'customer',
    authProvider: 'local',
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt');
  if (!user) return res.status(400).json({ success: false, message: 'Password reset token is invalid or expired' });
  user.password = password;
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();
  return res.status(200).json({ success: true, message: 'Password updated. Sign in with your new password.' });
});
