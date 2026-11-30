import test from 'node:test';
import assert from 'node:assert/strict';
import Hospital from '../models/Hospital.js';
import HospitalRequest, {
  HOSPITAL_REQUEST_PRIORITIES,
  HOSPITAL_REQUEST_STATUSES,
} from '../models/HospitalRequest.js';
import HospitalServiceProvider, {
  HOSPITAL_PROVIDER_STATUSES,
} from '../models/HospitalServiceProvider.js';
import { HOSPITAL_SERVICE_CATEGORIES, HOSPITAL_SERVICE_NAMES } from '../models/hospitalServiceCatalog.js';

test('hospital accounts and requests use dedicated collections and account credentials are private', () => {
  assert.equal(Hospital.collection.collectionName, 'hospitals');
  assert.equal(HospitalRequest.collection.collectionName, 'hospitalrequests');
  assert.equal(Hospital.schema.path('password').options.select, false);

  const hospital = new Hospital({
    hospitalName: 'City Hospital',
    email: 'admin@cityhospital.example',
    password: 'hospital-pass-123',
    phone: '+91 9000000000',
    address: '1 Health Avenue',
    contactPerson: 'Hospital Manager',
  });
  assert.equal(hospital.validateSync(), undefined);
});

test('hospital request schemas accept valid selections and reject invalid service names', () => {
  assert.equal(HOSPITAL_SERVICE_CATEGORIES.length, 4);
  assert.deepEqual(HOSPITAL_SERVICE_NAMES, [
    'Patient Care Services',
    'Nursing Services',
    'Home Nursing Services',
    'Hospital Housekeeping',
    'Hospital Cleaning Services',
    'Hospital Security Services',
    'Hospital Laundry Services',
    'Medical Equipment Supply',
    'Medical Equipment Repair & Maintenance',
    'Medical Oxygen Cylinder Supply',
    'Medical Gas Pipeline Maintenance',
    'Diagnostic & Laboratory Services',
    'Blood Sample Collection',
    'Physiotherapy Services',
    'Biomedical Waste Management',
    'Hospital Pest Control',
    'Hospital Plumbing Services',
    'Hospital Electrical Maintenance',
    'Hospital AC & HVAC Maintenance',
    'Hospital Canteen & Catering Services',
    'Hospital Furniture Supply & Repair',
    'Hospital Painting Services',
    'Hospital Civil & Building Maintenance',
    'Hospital RO Water Plant Maintenance',
    'Hospital Fire Safety Equipment Maintenance',
  ]);
  assert.equal(HOSPITAL_SERVICE_NAMES.length, 25);
  assert.deepEqual(HOSPITAL_REQUEST_STATUSES, [
    'Pending',
    'Under Review',
    'Provider Assigned',
    'In Progress',
    'Completed',
    'Cancelled',
  ]);
  assert.deepEqual(HOSPITAL_REQUEST_PRIORITIES, ['Normal', 'Urgent', 'Emergency']);

  const hospitalId = '507f1f77bcf86cd799439011';
  const request = new HospitalRequest({
    hospitalId,
    hospitalName: 'City Hospital',
    hospitalEmail: 'admin@cityhospital.example',
    hospitalPhone: '+91 9000000000',
    contactPerson: 'Hospital Manager',
    hospitalLocation: '1 Health Avenue',
    services: [{ serviceName: 'Hospital Housekeeping', quantity: 3 }],
    requiredDate: '2026-12-01',
  });

  assert.equal(request.validateSync(), undefined);

  request.services[0].serviceName = 'Home Cleaning';
  assert.match(request.validateSync().errors['services.0.serviceName'].message, /is not a valid enum value/);
});

test('hospital service provider applications are stored separately and validate services and uploads', () => {
  assert.equal(HospitalServiceProvider.collection.collectionName, 'hospitalserviceproviders');
  assert.equal(HOSPITAL_PROVIDER_STATUSES[0], 'Pending');
  assert.equal(HospitalServiceProvider.schema.path('businessLogo.data').options.select, false);

  const image = {
    filename: 'logo.png',
    mimeType: 'image/png',
    size: 12,
    data: 'data:image/png;base64,AA==',
  };
  const registration = new HospitalServiceProvider({
    hospitalName: 'City Services Ltd',
    authorizedPersonName: 'Owner Name',
    contactPersonName: 'Contact Name',
    mobileNumber: '+919000000000',
    whatsappNumber: '+919000000000',
    email: 'service@example.com',
    businessAddress: '1 Health Avenue',
    city: 'Warangal',
    serviceCategory: 'Patient Care Services',
    specificServicesOffered: 'Patient support',
    serviceDescription: 'Care support',
    yearsOfExperience: 5,
    numberOfEmployees: 10,
    serviceAvailability: '24/7',
    serviceCoverageArea: 'Warangal',
    businessLogo: image,
    servicePhotos: [image],
  });
  assert.equal(registration.validateSync(), undefined);
  assert.equal(registration.status, 'Pending');
  assert.equal(registration.isActive, true);

  registration.serviceCategory = 'Ambulance Services';
  assert.match(registration.validateSync().errors.serviceCategory.message, /is not a valid enum value/);
});

test('hospital requests require a hospital owner and at least one requested service', () => {
  const request = new HospitalRequest({
    hospitalName: 'City Hospital',
    hospitalEmail: 'admin@cityhospital.example',
    hospitalPhone: '+91 9000000000',
    contactPerson: 'Hospital Manager',
    hospitalLocation: '1 Health Avenue',
    services: [],
    requiredDate: '2026-12-01',
  });
  const error = request.validateSync();
  assert.ok(error.errors.hospitalId);
  assert.ok(error.errors.services);
});
