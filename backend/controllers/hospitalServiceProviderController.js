import HospitalServiceProvider, {
  HOSPITAL_PROVIDER_STATUSES,
} from '../models/HospitalServiceProvider.js';
import { HOSPITAL_SERVICE_NAMES } from '../models/hospitalServiceCatalog.js';

const MAX_TOTAL_UPLOAD_BYTES = 6 * 1024 * 1024;
const PHONE_PATTERN = /^(?:\+91)?[6-9]\d{9}$/;

const sendValidationError = (res, message) => res.status(400).json({ message });

const isAllowedFileSignature = (file) => {
  const { buffer, mimetype } = file;
  if (mimetype === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mimetype === 'image/webp') return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if (mimetype === 'application/pdf') return buffer.toString('ascii', 0, 5) === '%PDF-';
  return false;
};

const toAsset = (file) => ({
  filename: file.originalname.slice(0, 255),
  mimeType: file.mimetype,
  size: file.size,
  data: `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
});

const getTrimmedValue = (body, name) => (
  typeof body[name] === 'string' ? body[name].trim() : ''
);

export const registerHospitalServiceProvider = async (req, res, next) => {
  try {
    const body = req.body || {};
    const fields = {
      hospitalName: getTrimmedValue(body, 'hospitalName'),
      authorizedPersonName: getTrimmedValue(body, 'authorizedPersonName'),
      contactPersonName: getTrimmedValue(body, 'contactPersonName'),
      mobileNumber: getTrimmedValue(body, 'mobileNumber').replace(/[\s-]/g, ''),
      whatsappNumber: getTrimmedValue(body, 'whatsappNumber').replace(/[\s-]/g, ''),
      email: getTrimmedValue(body, 'email').toLowerCase(),
      businessAddress: getTrimmedValue(body, 'businessAddress'),
      city: getTrimmedValue(body, 'city'),
      serviceCategory: getTrimmedValue(body, 'serviceCategory'),
      specificServicesOffered: getTrimmedValue(body, 'specificServicesOffered'),
      serviceDescription: getTrimmedValue(body, 'serviceDescription'),
      yearsOfExperience: body.yearsOfExperience === undefined || body.yearsOfExperience === ''
        ? Number.NaN
        : Number(body.yearsOfExperience),
      numberOfEmployees: body.numberOfEmployees === undefined || body.numberOfEmployees === ''
        ? Number.NaN
        : Number(body.numberOfEmployees),
      serviceAvailability: getTrimmedValue(body, 'serviceAvailability'),
      serviceCoverageArea: getTrimmedValue(body, 'serviceCoverageArea'),
      businessRegistrationNumber: getTrimmedValue(body, 'businessRegistrationNumber'),
      certificationDetails: getTrimmedValue(body, 'certificationDetails'),
      additionalInformation: getTrimmedValue(body, 'additionalInformation'),
    };

    const requiredTextFields = [
      'hospitalName',
      'authorizedPersonName',
      'contactPersonName',
      'mobileNumber',
      'whatsappNumber',
      'email',
      'businessAddress',
      'city',
      'serviceCategory',
      'specificServicesOffered',
      'serviceDescription',
      'serviceAvailability',
      'serviceCoverageArea',
    ];
    if (requiredTextFields.some((field) => !fields[field])) {
      return sendValidationError(res, 'Please complete all required registration fields.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email) || fields.email.length > 254) {
      return sendValidationError(res, 'Enter a valid email address.');
    }
    if (!PHONE_PATTERN.test(fields.mobileNumber) || !PHONE_PATTERN.test(fields.whatsappNumber)) {
      return sendValidationError(res, 'Enter valid 10-digit Indian mobile and WhatsApp numbers.');
    }
    if (!['Warangal', 'Hanamkonda'].includes(fields.city)) {
      return sendValidationError(res, 'Select Warangal or Hanamkonda as the service city.');
    }
    if (!HOSPITAL_SERVICE_NAMES.includes(fields.serviceCategory)) {
      return sendValidationError(res, 'Select a service category from the available list.');
    }
    if (!['24/7', 'Daytime', 'On Call'].includes(fields.serviceAvailability)) {
      return sendValidationError(res, 'Select a valid service availability.');
    }
    if (!Number.isInteger(fields.yearsOfExperience) || fields.yearsOfExperience < 0 || fields.yearsOfExperience > 80) {
      return sendValidationError(res, 'Years of experience must be a whole number between 0 and 80.');
    }
    if (!Number.isInteger(fields.numberOfEmployees) || fields.numberOfEmployees < 0 || fields.numberOfEmployees > 100000) {
      return sendValidationError(res, 'Number of employees must be a whole number between 0 and 100000.');
    }
    if (Object.entries(fields).some(([key, value]) => (
      typeof value === 'string' && value.length > ({
        hospitalName: 160,
        authorizedPersonName: 120,
        contactPersonName: 120,
        mobileNumber: 16,
        whatsappNumber: 16,
        businessAddress: 1000,
        specificServicesOffered: 2000,
        serviceDescription: 5000,
        serviceCoverageArea: 1000,
        businessRegistrationNumber: 100,
        certificationDetails: 1000,
        additionalInformation: 3000,
      }[key] || Infinity)
    ))) {
      return sendValidationError(res, 'One or more fields exceed the allowed length.');
    }

    const files = req.files || {};
    const logo = files.businessLogo?.[0];
    const servicePhotos = files.servicePhotos || [];
    const documents = files.documents || [];
    if (!logo || servicePhotos.length === 0) {
      return sendValidationError(res, 'Upload a business logo and at least one service photo.');
    }
    if (servicePhotos.length > 5 || documents.length > 5) {
      return sendValidationError(res, 'Upload no more than five service photos or five supporting documents.');
    }
    const allFiles = [logo, ...servicePhotos, ...documents];
    if (allFiles.reduce((total, file) => total + file.size, 0) > MAX_TOTAL_UPLOAD_BYTES) {
      return sendValidationError(res, 'The combined upload size must not exceed 6 MB.');
    }
    if (allFiles.some((file) => !isAllowedFileSignature(file))) {
      return sendValidationError(res, 'One or more uploads do not match an allowed image or PDF file type.');
    }
    if (documents.some((file) => !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype))) {
      return sendValidationError(res, 'Supporting documents must be an image or PDF.');
    }

    const registration = await HospitalServiceProvider.create({
      ...fields,
      businessLogo: toAsset(logo),
      servicePhotos: servicePhotos.map(toAsset),
      documents: documents.map(toAsset),
    });

    res.status(201).json({
      message: 'Hospital service provider registration submitted for review.',
      registration: { id: registration._id, status: registration.status },
    });
  } catch (error) {
    if (error.name === 'ValidationError') {
      return sendValidationError(res, error.message);
    }
    next(error);
  }
};

export const listHospitalServiceProviders = async (_req, res, next) => {
  try {
    const registrations = await HospitalServiceProvider.find()
      .select('-businessLogo.data -servicePhotos.data -documents.data')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ registrations });
  } catch (error) {
    next(error);
  }
};

export const getHospitalServiceProvider = async (req, res, next) => {
  try {
    const registration = await HospitalServiceProvider.findById(req.params.id)
      .select('+businessLogo.data +servicePhotos.data +documents.data')
      .lean();
    if (!registration) return res.status(404).json({ message: 'Hospital service provider registration not found.' });
    res.json({ registration });
  } catch (error) {
    next(error);
  }
};

export const updateHospitalServiceProviderStatus = async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!HOSPITAL_PROVIDER_STATUSES.includes(status)) {
      return sendValidationError(res, 'Select a valid registration status.');
    }
    const registration = await HospitalServiceProvider.findByIdAndUpdate(
      req.params.id,
      { status },
      { returnDocument: 'after', runValidators: true }
    ).select('-businessLogo.data -servicePhotos.data -documents.data');
    if (!registration) return res.status(404).json({ message: 'Hospital service provider registration not found.' });
    res.json({ registration });
  } catch (error) {
    next(error);
  }
};
