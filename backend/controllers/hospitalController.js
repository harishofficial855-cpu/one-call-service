import Hospital, { HOSPITAL_REQUIREMENT_OPTIONS } from '../models/Hospital.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import HospitalServiceProvider from '../models/HospitalServiceProvider.js';
import HospitalRequest, {
  HOSPITAL_REQUEST_PRIORITIES,
  HOSPITAL_REQUEST_STATUSES,
} from '../models/HospitalRequest.js';
import { HOSPITAL_SERVICE_NAMES } from '../models/hospitalServiceCatalog.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

const hospitalProfile = (hospital) => ({
  id: hospital._id,
  hospitalName: hospital.hospitalName,
  email: hospital.email,
  phone: hospital.phone,
  address: hospital.address,
  contactPerson: hospital.contactPerson,
  requiredServices: hospital.requiredServices || [],
  description: hospital.description || '',
  approvalStatus: hospital.approvalStatus,
  rejectionReason: hospital.rejectionReason || '',
  isActive: hospital.isActive,
});

const createToken = (hospital) => signJwtToken({
  id: hospital._id,
  email: hospital.email,
  role: 'hospital',
});

export const registerHospital = asyncHandler(async (req, res) => {
  const {
    hospitalName, email, password, phone, address, contactPerson,
    requiredServices = [], description = '',
  } = req.body || {};
  if (![hospitalName, email, password, phone, address, contactPerson].every(
    (value) => typeof value === 'string' && value.trim()
  )) {
    return res.status(400).json({ success: false, message: 'All hospital registration fields are required' });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ success: false, message: 'Password must be 8 to 128 characters' });
  }
  if (
    !Array.isArray(requiredServices) ||
    requiredServices.some((service) => !HOSPITAL_REQUIREMENT_OPTIONS.includes(service)) ||
    new Set(requiredServices).size !== requiredServices.length ||
    typeof description !== 'string' ||
    description.length > 2000
  ) {
    return res.status(400).json({ success: false, message: 'Provide valid hospital services and description' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone.trim();
  const [userEmail, doctorEmail, userPhone, doctorPhone] = await Promise.all([
    User.exists({ email: normalizedEmail }),
    Doctor.exists({ email: normalizedEmail }),
    User.exists({ phone: normalizedPhone }),
    Doctor.exists({ phone: normalizedPhone }),
  ]);
  if (userEmail || doctorEmail) return res.status(409).json({ success: false, message: 'Email is already registered' });
  if (userPhone || doctorPhone) return res.status(409).json({ success: false, message: 'Phone number is already registered' });

  let hospital;
  try {
    hospital = await Hospital.create({
      hospitalName: hospitalName.trim(),
      email: normalizedEmail,
      password,
      phone: phone.trim(),
      address: address.trim(),
      contactPerson: contactPerson.trim(),
      requiredServices,
      description: description.trim(),
      approvalStatus: 'Pending',
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'Hospital email is already registered' });
    }
    throw error;
  }

  return res.status(201).json({
    success: true,
    message: 'Hospital registration submitted for admin approval',
    token: createToken(hospital),
    hospital: hospitalProfile(hospital),
  });
});

export const loginHospital = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ success: false, message: 'Hospital email and password are required' });
  }

  const hospital = await Hospital.findOne({ email: email.trim().toLowerCase() }).select('+password');
  if (!hospital || !(await hospital.matchPassword(password))) {
    return res.status(401).json({ success: false, message: 'Invalid hospital email or password' });
  }
  if (!hospital.isActive) {
    return res.status(403).json({ success: false, message: 'Hospital account is suspended' });
  }

  return res.status(200).json({
    success: true,
    message: 'Hospital sign in successful',
    token: createToken(hospital),
    hospital: hospitalProfile(hospital),
  });
});

export const getHospitalProfile = asyncHandler(async (req, res) => {
  const hospital = await Hospital.findById(req.user.id);
  if (!hospital) {
    return res.status(404).json({ success: false, message: 'Hospital account not found' });
  }
  return res.status(200).json({ success: true, hospital: hospitalProfile(hospital) });
});

export const updateHospitalProfile = asyncHandler(async (req, res) => {
  const fields = ['hospitalName', 'phone', 'address', 'contactPerson'];
  const updates = {};
  for (const field of fields) {
    if (typeof req.body?.[field] === 'string' && req.body[field].trim()) {
      updates[field] = req.body[field].trim();
    }
  }
  if (Object.keys(updates).length !== fields.length) {
    return res.status(400).json({ success: false, message: 'All profile fields are required' });
  }

  const hospital = await Hospital.findByIdAndUpdate(req.user.id, updates, {
    returnDocument: 'after',
    runValidators: true,
  });

  if (!hospital) {
    return res.status(404).json({ success: false, message: 'Hospital account not found' });
  }
  return res.status(200).json({
    success: true,
    message: 'Hospital profile updated',
    hospital: hospitalProfile(hospital),
  });
});

export const getPublicHospitals = asyncHandler(async (req, res) => {
  const hospitals = await Hospital.find({ approvalStatus: 'Approved', isActive: true })
    .select('hospitalName address')
    .sort({ hospitalName: 1 })
    .limit(200)
    .lean();
  return res.status(200).json({ success: true, hospitals });
});

export const createHospitalRequest = asyncHandler(async (req, res) => {
  const {
    hospitalName,
    hospitalLocation,
    contactPerson,
    phone,
    services,
    requirementDescription = '',
    requiredDate,
    priority = 'Normal',
  } = req.body || {};

  if (
    typeof hospitalName !== 'string' ||
    !hospitalName.trim() ||
    typeof hospitalLocation !== 'string' ||
    !hospitalLocation.trim() ||
    typeof contactPerson !== 'string' ||
    !contactPerson.trim() ||
    typeof phone !== 'string' ||
    !phone.trim() ||
    !Array.isArray(services) ||
    !services.length ||
    services.length > HOSPITAL_SERVICE_NAMES.length ||
    typeof requiredDate !== 'string' ||
    Number.isNaN(Date.parse(requiredDate)) ||
    (typeof requirementDescription !== 'string') ||
    requirementDescription.length > 3000 ||
    !HOSPITAL_REQUEST_PRIORITIES.includes(priority)
  ) {
    return res.status(400).json({ success: false, message: 'Provide valid hospital details, services, date, and priority' });
  }

  const serviceNames = new Set();
  for (const service of services) {
    if (
      !service ||
      !HOSPITAL_SERVICE_NAMES.includes(service.serviceName) ||
      !Number.isInteger(Number(service.quantity)) ||
      Number(service.quantity) < 1 ||
      Number(service.quantity) > 100000 ||
      typeof service.description !== 'string' ||
      service.description.length > 1000 ||
      serviceNames.has(service.serviceName)
    ) {
      return res.status(400).json({ success: false, message: 'One or more selected services are invalid' });
    }
    serviceNames.add(service.serviceName);
  }

  const hospital = await Hospital.findById(req.user.id);
  if (!hospital) {
    return res.status(404).json({ success: false, message: 'Hospital account not found' });
  }

  const request = await HospitalRequest.create({
    hospitalId: hospital._id,
    hospitalName: hospitalName.trim(),
    hospitalEmail: hospital.email,
    hospitalPhone: phone.trim(),
    contactPerson: contactPerson.trim(),
    hospitalLocation: hospitalLocation.trim(),
    services: services.map(({ serviceName, quantity, description }) => ({
      serviceName,
      quantity: Number(quantity),
      description: description.trim(),
    })),
    requirementDescription: requirementDescription.trim(),
    requiredDate: new Date(requiredDate),
    priority,
  });

  return res.status(201).json({
    success: true,
    message: 'Hospital service request submitted',
    request,
  });
});

export const getHospitalRequests = asyncHandler(async (req, res) => {
  const requests = await HospitalRequest.find({ hospitalId: req.user.id }).sort({ createdAt: -1 });
  return res.status(200).json({ success: true, requests });
});

export const cancelHospitalRequest = asyncHandler(async (req, res) => {
  const request = await HospitalRequest.findOne({ _id: req.params.id, hospitalId: req.user.id });
  if (!request) return res.status(404).json({ success: false, message: 'Hospital request not found' });
  if (!['Pending', 'Under Review'].includes(request.status)) {
    return res.status(400).json({ success: false, message: 'Only pending requests can be cancelled' });
  }
  request.status = 'Cancelled';
  await request.save();
  return res.status(200).json({ success: true, message: 'Hospital request cancelled', request });
});

const SERVICE_CITIES = ['Warangal', 'Hanamkonda'];
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PROVIDER_FIELDS =
  'hospitalName contactPersonName mobileNumber whatsappNumber email businessAddress city serviceCategory specificServicesOffered serviceDescription yearsOfExperience numberOfEmployees serviceAvailability serviceCoverageArea businessLogo servicePhotos';
const PUBLIC_PROVIDER_FIELDS =
  'hospitalName mobileNumber whatsappNumber businessAddress city serviceCategory serviceDescription serviceAvailability serviceCoverageArea';

export const getHospitalServiceProviders = asyncHandler(async (req, res) => {
  const serviceCategory = typeof req.query.serviceCategory === 'string'
    ? req.query.serviceCategory.trim()
    : '';
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';

  if (!HOSPITAL_SERVICE_NAMES.includes(serviceCategory) || !SERVICE_CITIES.includes(city)) {
    return res.status(400).json({
      success: false,
      message: 'Select a valid hospital service and service location.',
    });
  }

  const providers = await HospitalServiceProvider.find({
    serviceCategory,
    status: 'Approved',
    isActive: { $ne: false },
    serviceCoverageArea: { $regex: `\\b${escapeRegex(city)}\\b`, $options: 'i' },
  })
    .select(PUBLIC_PROVIDER_FIELDS)
    .sort({ createdAt: -1 })
    .lean();

  return res.status(200).json({ success: true, providers });
});

export const getHospitalRequestProviders = asyncHandler(async (req, res) => {
  const request = await HospitalRequest.findOne({
    _id: req.params.id,
    hospitalId: req.user.id,
  }).lean();
  if (!request) {
    return res.status(404).json({ success: false, message: 'Hospital request not found' });
  }

  const cities = SERVICE_CITIES.filter((city) => (
    new RegExp(`\\b${escapeRegex(city)}\\b`, 'i').test(request.hospitalLocation)
  ));
  const serviceNames = [...new Set(request.services.map(({ serviceName }) => serviceName))];
  if (!cities.length || !serviceNames.length) {
    return res.status(200).json({ success: true, providersByService: {} });
  }

  const registrations = await HospitalServiceProvider.find({
    serviceCategory: { $in: serviceNames },
    status: 'Approved',
    isActive: { $ne: false },
    $or: cities.map((city) => ({
      serviceCoverageArea: { $regex: escapeRegex(city), $options: 'i' },
    })),
  })
    .select(PROVIDER_FIELDS)
    .select('+businessLogo.data +servicePhotos.data')
    .sort({ createdAt: -1 })
    .lean();

  const providersByService = Object.fromEntries(serviceNames.map((name) => [name, []]));
  registrations.forEach((registration) => {
    providersByService[registration.serviceCategory].push(registration);
  });

  return res.status(200).json({ success: true, providersByService });
});

export const getAllHospitalRequests = asyncHandler(async (req, res) => {
  const requests = await HospitalRequest.find().sort({ createdAt: -1 });
  return res.status(200).json({ success: true, requests });
});

export const updateHospitalRequest = asyncHandler(async (req, res) => {
  const { status, assignedProvider } = req.body || {};
  if (
    !HOSPITAL_REQUEST_STATUSES.includes(status) ||
    !assignedProvider ||
    typeof assignedProvider.name !== 'string' ||
    typeof assignedProvider.phone !== 'string' ||
    assignedProvider.name.length > 120 ||
    assignedProvider.phone.length > 30 ||
    (status === 'Provider Assigned' && (!assignedProvider.name.trim() || !assignedProvider.phone.trim()))
  ) {
    return res.status(400).json({ success: false, message: 'Provide a valid status and provider assignment' });
  }

  const request = await HospitalRequest.findByIdAndUpdate(
    req.params.id,
    {
      status,
      assignedProvider: {
        name: assignedProvider.name.trim(),
        phone: assignedProvider.phone.trim(),
      },
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (!request) {
    return res.status(404).json({ success: false, message: 'Hospital request not found' });
  }
  return res.status(200).json({
    success: true,
    message: 'Hospital request updated',
    request,
  });
});
