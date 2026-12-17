import mongoose from 'mongoose';
import Doctor from '../models/Doctor.js';
import Hospital from '../models/Hospital.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

const doctorView = (doctor) => ({
  id: doctor._id,
  firstName: doctor.firstName,
  lastName: doctor.lastName,
  phone: doctor.phone,
  email: doctor.email,
  hospitalId: doctor.hospitalId,
  hospitalName: doctor.hospitalName,
  hospitalAddress: doctor.hospitalAddress,
  specialization: doctor.specialization,
  qualification: doctor.qualification,
  yearsOfExperience: doctor.yearsOfExperience,
  medicalRegistrationNumber: doctor.medicalRegistrationNumber,
  location: doctor.location,
  description: doctor.description,
  isAvailable: doctor.isAvailable,
  availability: doctor.availability,
  approvalStatus: doctor.approvalStatus,
  verificationStatus: doctor.verificationStatus,
  rejectionReason: doctor.rejectionReason,
  isActive: doctor.isActive,
});

const createToken = (doctor) => signJwtToken({
  id: doctor._id,
  email: doctor.email,
  role: 'doctor',
});

export const registerDoctor = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const requiredText = [
    'firstName', 'lastName', 'phone', 'email', 'password', 'confirmPassword',
    'specialization', 'qualification', 'medicalRegistrationNumber', 'location',
  ];
  if (!requiredText.every((key) => typeof body[key] === 'string' && body[key].trim())) {
    return res.status(400).json({ success: false, message: 'Complete all required doctor registration fields' });
  }
  const yearsOfExperience = Number(body.yearsOfExperience);
  if (!Number.isInteger(yearsOfExperience) || yearsOfExperience < 0 || yearsOfExperience > 70) {
    return res.status(400).json({ success: false, message: 'Enter valid years of experience' });
  }
  if (body.password !== body.confirmPassword) {
    return res.status(400).json({ success: false, message: 'Passwords do not match' });
  }
  if (body.password.length < 8 || body.password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be 8 to 128 characters' });
  }
  const email = body.email.trim().toLowerCase();
  const registrationNumber = body.medicalRegistrationNumber.trim();
  const [userEmail, hospitalEmail, doctorEmail, userPhone, hospitalPhone, doctorPhone, existingRegistration] = await Promise.all([
    User.exists({ email }),
    Hospital.exists({ email }),
    Doctor.exists({ email }),
    User.exists({ phone: body.phone.trim() }),
    Hospital.exists({ phone: body.phone.trim() }),
    Doctor.exists({ phone: body.phone.trim() }),
    Doctor.exists({ medicalRegistrationNumber: registrationNumber }),
  ]);
  if (userEmail || hospitalEmail || doctorEmail) {
    return res.status(409).json({ success: false, message: 'Email is already registered' });
  }
  if (userPhone || hospitalPhone || doctorPhone) {
    return res.status(409).json({ success: false, message: 'Phone number is already registered' });
  }
  if (existingRegistration) {
    return res.status(409).json({ success: false, message: 'Medical registration number is already submitted' });
  }

  let hospitalId = null;
  let hospitalName = typeof body.hospitalName === 'string' ? body.hospitalName.trim() : '';
  let hospitalAddress = typeof body.hospitalAddress === 'string' ? body.hospitalAddress.trim() : '';
  let hospitalEmailValue = typeof body.hospitalEmail === 'string' ? body.hospitalEmail.trim().toLowerCase() : '';
  let hospitalPhoneValue = typeof body.hospitalPhone === 'string' ? body.hospitalPhone.trim() : '';
  if (body.hospitalId) {
    if (!mongoose.isValidObjectId(body.hospitalId)) {
      return res.status(400).json({ success: false, message: 'Select a valid hospital' });
    }
    const hospital = await Hospital.findById(body.hospitalId).select('hospitalName address email phone');
    if (!hospital) return res.status(404).json({ success: false, message: 'Hospital not found' });
    hospitalId = hospital._id;
    hospitalName = hospital.hospitalName;
    hospitalAddress = hospital.address;
    hospitalEmailValue = hospital.email;
    hospitalPhoneValue = hospital.phone;
  } else if (!hospitalName || !hospitalAddress) {
    return res.status(400).json({
      success: false,
      message: 'Select an existing hospital or provide its name and address for verification',
    });
  }

  try {
    const doctor = await Doctor.create({
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      phone: body.phone.trim(),
      email,
      password: body.password,
      hospitalId,
      hospitalName,
      hospitalAddress,
      hospitalEmail: hospitalEmailValue,
      hospitalPhone: hospitalPhoneValue,
      specialization: body.specialization.trim(),
      qualification: body.qualification.trim(),
      yearsOfExperience,
      medicalRegistrationNumber: registrationNumber,
      location: body.location.trim(),
      description: typeof body.description === 'string' ? body.description.trim() : '',
    });
    return res.status(201).json({
      success: true,
      message: 'Doctor application submitted for admin verification',
      doctor: doctorView(doctor),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Email or medical registration number is already registered' });
    }
    throw error;
  }
});

export const loginDoctor = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ success: false, message: 'Doctor email and password are required' });
  }
  const doctor = await Doctor.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!doctor || !(await doctor.matchPassword(password))) {
    return res.status(401).json({ success: false, message: 'Invalid doctor email or password' });
  }
  if (!doctor.isActive) return res.status(403).json({ success: false, message: 'Doctor account is suspended' });
  return res.status(200).json({
    success: true,
    message: 'Doctor sign in successful',
    token: createToken(doctor),
    doctor: doctorView(doctor),
  });
});

export const getDoctorProfile = asyncHandler(async (req, res) => {
  const doctor = await Doctor.findById(req.user.id);
  if (!doctor || !doctor.isActive) {
    return res.status(404).json({ success: false, message: 'Doctor account not found or inactive' });
  }
  return res.status(200).json({ success: true, doctor: doctorView(doctor) });
});

export const updateDoctorProfile = asyncHandler(async (req, res) => {
  const allowedFields = ['phone', 'specialization', 'qualification', 'yearsOfExperience', 'location', 'description', 'isAvailable', 'availability'];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body?.[field] !== undefined) updates[field] = req.body[field];
  }
  if (!Object.keys(updates).length) {
    return res.status(400).json({ success: false, message: 'Provide at least one profile field to update' });
  }
  if (updates.yearsOfExperience !== undefined) {
    updates.yearsOfExperience = Number(updates.yearsOfExperience);
    if (!Number.isInteger(updates.yearsOfExperience) || updates.yearsOfExperience < 0 || updates.yearsOfExperience > 70) {
      return res.status(400).json({ success: false, message: 'Enter valid years of experience' });
    }
  }
  if (updates.isAvailable !== undefined && typeof updates.isAvailable !== 'boolean') {
    return res.status(400).json({ success: false, message: 'Availability must be true or false' });
  }
  const doctor = await Doctor.findByIdAndUpdate(req.user.id, updates, { returnDocument: 'after', runValidators: true });
  if (!doctor) return res.status(404).json({ success: false, message: 'Doctor account not found' });
  return res.status(200).json({ success: true, doctor: doctorView(doctor) });
});

export const getPublicDoctors = asyncHandler(async (req, res) => {
  const filter = { approvalStatus: 'Approved', verificationStatus: 'Verified', isActive: true, isAvailable: true };
  if (typeof req.query.specialization === 'string' && req.query.specialization.trim()) {
    filter.specialization = req.query.specialization.trim();
  }
  if (typeof req.query.location === 'string' && req.query.location.trim()) {
    filter.location = { $regex: req.query.location.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  }
  const doctors = await Doctor.find(filter)
    .select('-password -medicalRegistrationNumber -hospitalEmail -hospitalPhone -hospitalAddress')
    .sort({ lastName: 1, firstName: 1 })
    .limit(100)
    .lean();
  return res.status(200).json({ success: true, doctors });
});
