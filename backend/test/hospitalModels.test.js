import test from 'node:test';
import assert from 'node:assert/strict';
import Hospital from '../models/Hospital.js';
import HospitalRequest, {
  HOSPITAL_REQUEST_PRIORITIES,
  HOSPITAL_REQUEST_STATUSES,
} from '../models/HospitalRequest.js';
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
  assert.equal(HOSPITAL_SERVICE_NAMES.length, 18);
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
    services: [{ serviceName: 'Housekeeping', quantity: 3 }],
    requiredDate: '2026-12-01',
  });
  assert.equal(request.validateSync(), undefined);

  request.services[0].serviceName = 'Home Cleaning';
  assert.match(request.validateSync().errors['services.0.serviceName'].message, /is not a valid enum value/);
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
