import User from '../models/User.js';
import Provider from '../models/Provider.js';
import Service from '../models/Service.js';
import Booking from '../models/Booking.js';
import Payment from '../models/Payment.js';
import bcrypt from 'bcryptjs';
import AdminCredential from '../models/AdminCredential.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';
import {
  isEmailConfigured,
  isResendApiKeyRenameConfigured,
  renameConfiguredResendApiKey,
  sendAdminPasswordResetCode,
  ADMIN_RESET_CODE_EXPIRY_MS,
  generateAdminResetCode,
} from '../services/email.js';
import { hasOnlyAllowedFields } from '../utils/requestValidation.js';
import { mapLegacyProvider } from '../services/legacyProviderMapper.js';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import Commission from '../models/Commission.js';
import ProviderAvailability from '../models/ProviderAvailability.js';
import {
  EMAIL_PATTERN,
  ensureAdminCredential,
  getAdminEmail,
} from '../services/adminBootstrap.js';

const getAdminConfiguration = () => {
  const email = getAdminEmail();
  if (!email || !process.env.JWT_SECRET?.trim()) {
    return null;
  }
  return { email };
};

const getOrCreateAdminCredential = async () => {
  const result = await ensureAdminCredential({
    adminPasswordHash: process.env.ADMIN_PASSWORD_HASH,
    adminPassword: process.env.ADMIN_PASSWORD,
  });
  return result.credential;
};

const respondToUnavailableAdminCredential = (res, purpose) => {
  console.error(`Admin ${purpose} is unavailable because no stored credential or valid bootstrap hash exists.`);
  return res.status(503).json({
    success: false,
    message: purpose === 'login' ? 'Admin login is unavailable' : 'Password reset is unavailable',
  });
};

export const loginAdmin = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const configuration = getAdminConfiguration();

  if (!configuration) {
    console.error('Admin login is unavailable because ADMIN_EMAIL or JWT_SECRET is not configured.');
    return res.status(503).json({ success: false, message: 'Admin login is unavailable' });
  }

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    password.length < 1 ||
    password.length > 256
  ) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const credential = await getOrCreateAdminCredential();
  if (!credential) return respondToUnavailableAdminCredential(res, 'login');

  const emailMatches = email.trim().toLowerCase() === configuration.email;
  const passwordMatches = await bcrypt.compare(password, credential.passwordHash);
  if (!emailMatches || !passwordMatches) {
    return res.status(401).json({ success: false, message: 'Invalid email or password' });
  }

  const user = { id: 'environment-admin', name: 'Admin', email: configuration.email, role: 'admin' };
  const token = signJwtToken(user);

  res.status(200).json({
    success: true,
    message: 'Admin login successful',
    token,
    user,
  });
});

export const requestAdminPasswordReset = asyncHandler(async (req, res) => {
  const configuration = getAdminConfiguration();
  if (!configuration) {
    console.error('Admin password reset is unavailable because ADMIN_EMAIL or JWT_SECRET is not configured.');
    return res.status(503).json({ success: false, message: 'Password reset is unavailable' });
  }

  if (!isEmailConfigured()) {
    console.error('Admin password reset is unavailable because Resend configuration is incomplete.');
    return res.status(503).json({ success: false, message: 'Password reset email is not configured' });
  }

  if (!hasOnlyAllowedFields(req.body, ['email'])) {
    return res.status(400).json({ success: false, message: 'Invalid password reset request.' });
  }

  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }

  if (email !== configuration.email) {
    return res.status(200).json({
      success: true,
      message: 'If the address matches the configured admin account, a reset code will be sent.',
    });
  }

  const now = new Date();
  const adminCredential = await getOrCreateAdminCredential();
  if (!adminCredential) return respondToUnavailableAdminCredential(res, 'password reset');

  const code = generateAdminResetCode();
  const codeHash = await bcrypt.hash(code, 10);
  const minuteAgo = new Date(now.getTime() - 60 * 1000);
  const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const resetValues = {
    resetCodeHash: codeHash,
    resetCodeExpiresAt: new Date(now.getTime() + ADMIN_RESET_CODE_EXPIRY_MS),
    resetCodeAttempts: 0,
    resetRequestedAt: now,
  };
  const requestCooldownPassed = {
    $or: [
      { resetRequestedAt: null },
      { resetRequestedAt: { $lte: minuteAgo } },
    ],
  };
  let credential = await AdminCredential.findOneAndUpdate(
    {
      _id: 'admin',
      $and: [
        requestCooldownPassed,
        {
          $or: [
            { resetRequestWindowStartedAt: null },
            { resetRequestWindowStartedAt: { $lte: hourAgo } },
          ],
        },
      ],
    },
    {
      $set: {
        ...resetValues,
        resetRequestWindowStartedAt: now,
        resetRequestCount: 1,
      },
    },
    { returnDocument: 'after' }
  );

  if (!credential) {
    credential = await AdminCredential.findOneAndUpdate(
      {
        _id: 'admin',
        ...requestCooldownPassed,
        resetRequestWindowStartedAt: { $gt: hourAgo, $lte: now },
        resetRequestCount: { $lt: 5 },
      },
      {
        $set: resetValues,
        $inc: { resetRequestCount: 1 },
      },
      { returnDocument: 'after' }
    );
  }

  if (!credential) {
    return res.status(429).json({
      success: false,
      message: 'Please wait before requesting another reset code.',
    });
  }

  try {
    await sendAdminPasswordResetCode(configuration.email, code);
  } catch (error) {
    await AdminCredential.updateOne(
      { _id: 'admin', resetCodeHash: codeHash },
      {
        $set: { resetCodeHash: null, resetCodeExpiresAt: null, resetCodeAttempts: 0 },
      }
    );
    console.error(
      'Admin password reset email delivery failed.',
      JSON.stringify({
        code: typeof error?.code === 'string' ? error.code : 'EMAIL_DELIVERY_ERROR',
        providerCode: typeof error?.providerCode === 'string' ? error.providerCode : null,
        providerStatusCode: Number.isInteger(error?.providerStatusCode) ? error.providerStatusCode : null,
        providerName: typeof error?.providerName === 'string' ? error.providerName : null,
      })
    );
    return res.status(502).json({
      success: false,
      message: 'Reset email could not be sent. Try again later.',
    });
  }

  return res.status(200).json({
    success: true,
    message: 'If the address matches the configured admin account, a reset code will be sent.',
  });
});

export const resetAdminPassword = asyncHandler(async (req, res) => {
  const configuration = getAdminConfiguration();
  if (!configuration) {
    console.error('Admin password reset is unavailable because required server configuration is missing.');
    return res.status(503).json({ success: false, message: 'Password reset is unavailable' });
  }

  if (!hasOnlyAllowedFields(req.body, ['email', 'code', 'newPassword'])) {
    return res.status(400).json({ success: false, message: 'Invalid password reset request.' });
  }

  const { email, code, newPassword } = req.body;
  if (
    typeof email !== 'string' ||
    typeof code !== 'string' ||
    !/^\d{6}$/.test(code) ||
    typeof newPassword !== 'string' ||
    newPassword.length < 12 ||
    newPassword.length > 128
  ) {
    return res.status(400).json({
      success: false,
      message: 'Enter the six-digit code and a new password of 12 to 128 characters.',
    });
  }

  if (email.trim().toLowerCase() !== configuration.email) {
    return res.status(400).json({ success: false, message: 'Invalid or expired reset code.' });
  }

  const credential = await AdminCredential.findById('admin');
  if (
    !credential?.resetCodeHash ||
    !credential.resetCodeExpiresAt ||
    credential.resetCodeExpiresAt <= new Date() ||
    credential.resetCodeAttempts >= 5
  ) {
    return res.status(400).json({ success: false, message: 'Invalid or expired reset code.' });
  }

  const codeMatches = await bcrypt.compare(code, credential.resetCodeHash);
  if (!codeMatches) {
    await AdminCredential.updateOne(
      {
        _id: 'admin',
        resetCodeHash: credential.resetCodeHash,
        resetCodeExpiresAt: { $gt: new Date() },
        resetCodeAttempts: { $lt: 5 },
      },
      { $inc: { resetCodeAttempts: 1 } }
    );
    return res.status(400).json({ success: false, message: 'Invalid or expired reset code.' });
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);
  const updatedCredential = await AdminCredential.findOneAndUpdate(
    {
      _id: 'admin',
      resetCodeHash: credential.resetCodeHash,
      resetCodeExpiresAt: { $gt: new Date() },
      resetCodeAttempts: { $lt: 5 },
    },
    {
      $set: { passwordHash: newPasswordHash, resetCodeAttempts: 0 },
      $unset: { resetCodeHash: 1, resetCodeExpiresAt: 1 },
    },
    { returnDocument: 'after' }
  );

  if (!updatedCredential) {
    return res.status(400).json({ success: false, message: 'Invalid or expired reset code.' });
  }

  return res.status(200).json({
    success: true,
    message: 'Admin password updated. Sign in with your new password.',
  });
});

export const renameResendApiKey = asyncHandler(async (req, res) => {
  if (!isResendApiKeyRenameConfigured()) {
    return res.status(503).json({
      success: false,
      message: 'Resend API key management is not configured',
    });
  }

  try {
    await renameConfiguredResendApiKey();
  } catch (error) {
    console.error('Resend API key rename failed.', error.code || 'RESEND_API_ERROR');
    return res.status(502).json({
      success: false,
      message: 'Resend API key could not be renamed',
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Resend API key renamed',
  });
});

export const getDashboardStats = asyncHandler(async (req, res) => {
  const totalCustomers = await User.countDocuments({ role: 'customer' });
  const totalProviders = await User.countDocuments({ role: 'provider' });
  const totalServices = await Service.countDocuments();
  const totalBookings = await Booking.countDocuments();
  const pendingBookings = await Booking.countDocuments({ status: 'Pending' });
  const completedBookings = await Booking.countDocuments({ status: 'Completed' });
  const cancelledBookings = await Booking.countDocuments({ status: 'Cancelled' });

  const payments = await Payment.find({ status: 'Paid' });
  const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0);
  const commissions = await Commission.find();
  const totalPlatformCommission = commissions.reduce((sum, commission) => sum + commission.platformCommission, 0);
  const totalProviderEarnings = commissions.reduce((sum, commission) => sum + commission.providerEarnings, 0);
  const pendingCommissionSettlements = await Commission.countDocuments({ settlementStatus: 'Pending' });

  res.status(200).json({
    success: true,
    stats: {
      totalCustomers,
      totalProviders,
      totalServices,
      totalBookings,
      pendingBookings,
      completedBookings,
      cancelledBookings,
      totalRevenue,
      totalPlatformCommission,
      totalProviderEarnings,
      pendingCommissionSettlements,
    },
  });
});

export const getAdminCommissions = asyncHandler(async (req, res) => {
  const commissions = await Commission.find()
    .populate('bookingId', 'bookingId serviceName date status')
    .populate('customerId', 'name')
    .populate({
      path: 'providerId',
      select: 'serviceCategory userId',
      populate: { path: 'userId', select: 'name' },
    })
    .sort({ createdAt: -1 })
    .lean();
  res.status(200).json({ success: true, count: commissions.length, commissions });
});

export const getProviderAvailabilityOverview = asyncHandler(async (req, res) => {
  const availability = await ProviderAvailability.find()
    .populate({
      path: 'providerId',
      select: 'serviceCategory location serviceLocations isVerified isActive userId',
      populate: { path: 'userId', select: 'name approvalStatus' },
    })
    .sort({ updatedAt: -1 })
    .lean();
  res.status(200).json({
    success: true,
    count: availability.length,
    availability: availability.filter((item) => item.providerId),
  });
});

export const getAllCustomers = asyncHandler(async (req, res) => {
  const customers = await User.find({ role: 'customer' }).sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: customers.length,
    customers,
  });
});

export const getCustomerById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const customer = await User.findById(id);

  if (!customer || customer.role !== 'customer') {
    return res.status(404).json({
      success: false,
      message: 'Customer not found',
    });
  }

  const bookingCount = await Booking.countDocuments({ customerId: id });
  const completedBookings = await Booking.countDocuments({
    customerId: id,
    status: 'Completed',
  });

  res.status(200).json({
    success: true,
    customer: {
      ...customer.toObject(),
      bookingCount,
      completedBookings,
    },
  });
});

export const getAllProviders = asyncHandler(async (req, res) => {
  const [profiles, providerUsers, legacyServices, verifications] = await Promise.all([
    Provider.find()
      .select('userId serviceCategory experience description specialization location serviceLocations availability rating reviewCount completedJobs isVerified isActive createdAt updatedAt')
      .populate('userId', 'name email phone approvalStatus rejectionReason isActive serviceName serviceDescription')
      .sort({ createdAt: -1 })
      .lean(),
    User.find({ role: 'provider' })
      .select('name email phone approvalStatus rejectionReason serviceCategory serviceCategoryAdminAssigned serviceName experience serviceLocation serviceDescription address availableTime isActive createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    Service.find({})
      .select('_id name category description experience serviceLocation address availableTime providerName phone createdBy image basePrice originalPrice discountPercent commissionPercent approvalStatus moderationStatus isActive isDeleted archivedAt deletedAt')
      .lean(),
    ProviderServiceVerification.find().lean(),
  ]);
  const verificationByUser = new Map(
    verifications.map((verification) => [verification.providerUserId.toString(), verification])
  );
  const profileUserIds = new Set();
  const uniqueProfiles = profiles.filter((profile) => {
    const userId = profile.userId?._id?.toString() || profile.userId?.toString();
    if (!userId) return true;
    if (profileUserIds.has(userId)) return false;
    profileUserIds.add(userId);
    return true;
  });
  const exactServicesFor = (providerUserId) => (
    providerUserId
      ? legacyServices.filter((service) => (
        service.createdBy?.toString() === providerUserId.toString() &&
        service.isDeleted !== true &&
        !service.archivedAt &&
        !service.deletedAt &&
        service.moderationStatus !== 'Suspended'
      ))
      : []
  );
  const candidatesFor = (providerUserId, category, exactMatches) => {
    if (exactMatches.length) return [];
    const normalizedCategory = typeof category === 'string' ? category.trim().toLowerCase() : '';
    if (!normalizedCategory) return [];
    return legacyServices.filter((service) => (
      service.category?.trim().toLowerCase() === normalizedCategory &&
      (!service.createdBy || service.createdBy.toString() === providerUserId?.toString()) &&
      service.isActive === true &&
      service.isDeleted !== true &&
      !service.archivedAt &&
      !service.deletedAt &&
      service.moderationStatus !== 'Suspended' &&
      (!service.approvalStatus || service.approvalStatus === 'Approved')
    ));
  };
  const mappingStatusFor = (exactMatches) => (
    exactMatches.length === 1 ? 'verified' : exactMatches.length > 1 ? 'ambiguous' : 'unmatched'
  );
  const legacyProviders = providerUsers
    .filter((user) => !profileUserIds.has(user._id.toString()))
    .map((user) => {
      const exactMatches = exactServicesFor(user._id);
      const verification = verificationByUser.get(user._id.toString()) || null;
      const mapped = mapLegacyProvider(
        {
          ...user,
          approvalStatus: user.approvalStatus ?? null,
          isActive: user.isActive ?? null,
        },
        exactMatches
      );
      return {
        ...mapped,
        exactMatches,
        manualCandidates: candidatesFor(user._id, mapped.serviceCategory, exactMatches),
        legacyMappingStatus: mappingStatusFor(exactMatches),
        manualVerificationStatus: verification?.status || 'unverified',
        verification,
        userId: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          serviceName: user.serviceName || '',
          serviceDescription: user.serviceDescription || '',
        },
        rejectionReason: user.rejectionReason || '',
        approvalStatus: user.approvalStatus ?? null,
        isVerified: null,
        isActive: user.isActive ?? null,
      };
    });
  const providers = [
    ...uniqueProfiles.map((profile) => {
      const providerUserId = profile.userId?._id || profile.userId;
      const exactMatches = exactServicesFor(providerUserId);
      const verification = providerUserId
        ? verificationByUser.get(providerUserId.toString()) || null
        : null;
      return {
        _id: profile._id,
        providerProfileId: profile._id,
        userId: profile.userId,
        approvalStatus: profile.userId?.approvalStatus ?? null,
        rejectionReason: profile.userId?.rejectionReason || '',
        accountIsActive: profile.userId?.isActive ?? null,
        serviceCategory: profile.serviceCategory,
        experience: profile.experience,
        description: profile.description,
        specialization: profile.specialization,
        location: profile.location,
        serviceLocations: profile.serviceLocations,
        availability: profile.availability,
        rating: profile.rating,
        reviewCount: profile.reviewCount,
        completedJobs: profile.completedJobs,
        exactMatches,
        manualCandidates: candidatesFor(providerUserId, profile.serviceCategory, exactMatches),
        legacyMappingStatus: mappingStatusFor(exactMatches),
        manualVerificationStatus: verification?.status || 'unverified',
        verification,
        isVerified: profile.isVerified,
        isActive: profile.isActive,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
        registrationSource: 'Provider profile',
      };
    }),
    ...legacyProviders,
  ].sort((left, right) => new Date(right.createdAt || 0) - new Date(left.createdAt || 0));

  res.status(200).json({
    success: true,
    count: providers.length,
    providers,
  });
});

export const verifyProvider = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isVerified } = req.body;

  const provider = await Provider.findByIdAndUpdate(
    id,
    { isVerified },
    { returnDocument: 'after' }
  );

  if (!provider) {
    return res.status(404).json({
      success: false,
      message: 'Provider not found',
    });
  }

  res.status(200).json({
    success: true,
    message: 'Provider verification status updated',
    provider,
  });
});

export const activateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { isActive } = req.body;

  const user = await User.findByIdAndUpdate(
    id,
    { isActive },
    { returnDocument: 'after' }
  );

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  res.status(200).json({
    success: true,
    message: 'User status updated',
    user,
  });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await User.findByIdAndDelete(id);

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found',
    });
  }

  res.status(200).json({
    success: true,
    message: 'User deleted',
  });
});
