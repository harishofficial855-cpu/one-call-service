import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import Hospital from '../models/Hospital.js';
import Provider from '../models/Provider.js';
import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import User from '../models/User.js';
import ServiceCategory from '../models/ServiceCategory.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { hasOnlyAllowedFields } from '../utils/requestValidation.js';
import { publicServiceFilter } from '../services/serviceVisibility.js';

const REGISTRATION_ROLES = ['customer', 'provider', 'hospital', 'doctor'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const searchRegex = (value) => (value ? { $regex: escapeRegex(value), $options: 'i' } : undefined);

export const getRegistrations = asyncHandler(async (req, res) => {
  const role = typeof req.query.role === 'string' ? req.query.role : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  if (role && !REGISTRATION_ROLES.includes(role)) {
    return res.status(400).json({ success: false, message: 'Select a valid registration category' });
  }
  if (status && !['Pending', 'Approved', 'Rejected', 'Suspended'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Select a valid registration status' });
  }
  const regex = searchRegex(search);
  const roles = role ? [role] : REGISTRATION_ROLES;
  const registrations = [];

  if (roles.includes('customer') || roles.includes('provider')) {
    const userQuery = { role: { $in: roles.filter((item) => ['customer', 'provider'].includes(item)) } };
    if (status === 'Suspended') userQuery.isActive = false;
    else if (status) userQuery.approvalStatus = status;
    if (regex) userQuery.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    const users = await User.find(userQuery).select('-password -googleId -profilePhoto').sort({ createdAt: -1 }).limit(500).lean();
    const providers = users.filter((user) => user.role === 'provider');
    const providerIds = providers.map((user) => user._id);
    const [profiles, services] = await Promise.all([
      Provider.find({ userId: { $in: providerIds } }).select('-bankDetails').lean(),
      Service.find({ createdBy: { $in: providerIds } }).select('name category description serviceLocation isActive createdBy').lean(),
    ]);
    const profileByUser = new Map(profiles.map((profile) => [profile.userId.toString(), profile]));
    const servicesByUser = new Map();
    services.forEach((service) => {
      const key = service.createdBy.toString();
      const list = servicesByUser.get(key) || [];
      list.push(service);
      servicesByUser.set(key, list);
    });
    users.forEach((user) => registrations.push({
      ...user,
      accountType: user.role,
      status: user.isActive ? user.approvalStatus : 'Suspended',
      providerProfile: profileByUser.get(user._id.toString()) || null,
      services: servicesByUser.get(user._id.toString()) || [],
    }));
  }

  if (roles.includes('hospital')) {
    const query = {};
    if (status === 'Suspended') query.isActive = false;
    else if (status) query.approvalStatus = status;
    if (regex) query.$or = [{ hospitalName: regex }, { email: regex }, { phone: regex }, { contactPerson: regex }];
    const hospitals = await Hospital.find(query).select('-password').sort({ createdAt: -1 }).limit(500).lean();
    hospitals.forEach((hospital) => registrations.push({
      ...hospital,
      accountType: 'hospital',
      status: hospital.isActive ? hospital.approvalStatus : 'Suspended',
    }));
  }

  if (roles.includes('doctor')) {
    const query = {};
    if (status === 'Suspended') query.isActive = false;
    else if (status) query.approvalStatus = status;
    if (regex) {
      query.$or = [
        { firstName: regex }, { lastName: regex }, { email: regex }, { phone: regex },
        { hospitalName: regex }, { specialization: regex }, { medicalRegistrationNumber: regex },
      ];
    }
    const doctors = await Doctor.find(query).select('-password').sort({ createdAt: -1 }).limit(500).lean();
    doctors.forEach((doctor) => registrations.push({
      ...doctor,
      accountType: 'doctor',
      status: doctor.isActive ? doctor.approvalStatus : 'Suspended',
    }));
  }

  registrations.sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  return res.status(200).json({ success: true, count: registrations.length, registrations });
});

export const updateRegistrationStatus = asyncHandler(async (req, res) => {
  const { role, id } = req.params;
  if (!REGISTRATION_ROLES.includes(role) || !mongoose.isValidObjectId(id)) {
    return res.status(400).json({ success: false, message: 'Select a valid registration' });
  }
  const { approvalStatus, isActive, rejectionReason } = req.body || {};
  if (role === 'customer') {
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Customer status must be active or suspended' });
    }
    const user = await User.findOneAndUpdate(
      { _id: id, role: 'customer' },
      { isActive },
      { returnDocument: 'after', runValidators: true }
    ).select('-password -googleId');
    if (!user) return res.status(404).json({ success: false, message: 'Customer not found' });
    return res.status(200).json({ success: true, registration: user, status: isActive ? 'Approved' : 'Suspended' });
  }

  if (!['Approved', 'Rejected'].includes(approvalStatus)) {
    return res.status(400).json({ success: false, message: 'Registration must be approved or rejected' });
  }
  if (approvalStatus === 'Rejected' && typeof rejectionReason === 'string' && rejectionReason.length > 500) {
    return res.status(400).json({ success: false, message: 'Rejection reason cannot exceed 500 characters' });
  }
  const active = isActive === undefined ? true : isActive;
  if (typeof active !== 'boolean') {
    return res.status(400).json({ success: false, message: 'Account active status must be true or false' });
  }
  const reason = approvalStatus === 'Rejected' && typeof rejectionReason === 'string' ? rejectionReason.trim() : '';

  if (role === 'provider') {
    const user = await User.findOneAndUpdate(
      { _id: id, role: 'provider' },
      { approvalStatus, rejectionReason: reason, isActive: active },
      { returnDocument: 'after', runValidators: true }
    ).select('-password -googleId');
    if (!user) return res.status(404).json({ success: false, message: 'Provider account not found' });
    await Promise.all([
      Provider.updateOne({ userId: user._id }, { isVerified: approvalStatus === 'Approved', isActive: active }),
      Service.updateMany({ createdBy: user._id }, { isActive: approvalStatus === 'Approved' && active }),
    ]);
    return res.status(200).json({ success: true, registration: user, status: active ? approvalStatus : 'Suspended' });
  }

  if (role === 'hospital') {
    const hospital = await Hospital.findByIdAndUpdate(
      id,
      { approvalStatus, rejectionReason: reason, isActive: active },
      { returnDocument: 'after', runValidators: true }
    ).select('-password');
    if (!hospital) return res.status(404).json({ success: false, message: 'Hospital not found' });
    return res.status(200).json({ success: true, registration: hospital, status: active ? approvalStatus : 'Suspended' });
  }

  const doctor = await Doctor.findByIdAndUpdate(
    id,
    {
      approvalStatus,
      verificationStatus: approvalStatus === 'Approved' ? 'Verified' : 'Rejected',
      rejectionReason: reason,
      isActive: active,
    },
    { returnDocument: 'after', runValidators: true }
  ).select('-password');
  if (!doctor) return res.status(404).json({ success: false, message: 'Doctor not found' });
  return res.status(200).json({
    success: true,
    registration: doctor,
    status: active ? approvalStatus : 'Suspended',
    verificationStatus: doctor.verificationStatus,
  });
});

export const updateProviderServiceCategory = asyncHandler(async (req, res) => {
  const { providerUserId } = req.params;
  if (!mongoose.isValidObjectId(providerUserId)) {
    return res.status(400).json({ success: false, message: 'Select a valid provider account.' });
  }
  if (!hasOnlyAllowedFields(req.body, ['serviceCategory'])) {
    return res.status(400).json({ success: false, message: 'Only a service category can be updated.' });
  }
  if (typeof req.body.serviceCategory !== 'string') {
    return res.status(400).json({ success: false, message: 'Select a supported service category.' });
  }
  const serviceCategory = req.body.serviceCategory.trim();
  if (!serviceCategory || serviceCategory.length > 80) {
    return res.status(400).json({ success: false, message: 'Select a supported service category.' });
  }

  const session = await mongoose.startSession();
  let outcome;
  try {
    await session.withTransaction(async () => {
      let isSupportedCategory = SERVICE_CATEGORIES.includes(serviceCategory);
      if (!isSupportedCategory) {
        const storedCategory = await ServiceCategory.findOne({ name: serviceCategory })
          .select('isActive')
          .session(session);
        isSupportedCategory = storedCategory
          ? storedCategory.isActive === true
          : Boolean(await Service.exists(publicServiceFilter({ category: serviceCategory })).session(session));
      }
      if (!isSupportedCategory) {
        outcome = {
          status: 400,
          body: { success: false, message: 'Select an active, supported service category.' },
        };
        return;
      }

      const provider = await User.findOneAndUpdate(
        { _id: providerUserId, role: 'provider' },
        { $set: { serviceCategory, serviceCategoryAdminAssigned: true } },
        { returnDocument: 'after', runValidators: true, session }
      ).select('serviceCategory approvalStatus isActive');
      if (!provider) {
        outcome = {
          status: 404,
          body: { success: false, message: 'Provider account not found.' },
        };
        return;
      }

      await Provider.updateMany(
        { userId: provider._id },
        { $set: { serviceCategory } },
        { runValidators: true, session }
      );
      outcome = {
        status: 200,
        body: {
          success: true,
          message: 'Provider service category saved.',
          provider: {
            serviceCategory: provider.serviceCategory,
            approvalStatus: provider.approvalStatus,
            isActive: provider.isActive,
          },
        },
      };
    });
  } finally {
    await session.endSession();
  }
  if (!outcome) throw new Error('Provider service category update completed without a result.');
  return res.status(outcome.status).json(outcome.body);
});
