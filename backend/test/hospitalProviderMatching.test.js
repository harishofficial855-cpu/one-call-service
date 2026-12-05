import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { signJwtToken } from '../utils/jwt.js';
import HospitalRequest from '../models/HospitalRequest.js';
import HospitalServiceProvider from '../models/HospitalServiceProvider.js';
import hospitalRoutes from '../routes/hospitalRoutes.js';

test('hospitals can retrieve approved active providers matching their request category and coverage', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFindOne = HospitalRequest.findOne;
  const originalFind = HospitalServiceProvider.find;
  const requestId = '507f1f77bcf86cd799439011';
  const hospitalId = '507f1f77bcf86cd799439012';
  const provider = {
    _id: '507f1f77bcf86cd799439013',
    hospitalName: 'Registered Oxygen Supply',
    serviceCategory: 'Medical Oxygen Cylinder Supply',
    businessLogo: { data: 'data:image/png;base64,AA==' },
    servicePhotos: [{ filename: 'service.png', data: 'data:image/png;base64,AA==' }],
  };
  let requestFilter;
  let providerFilter;
  const selections = [];
  HospitalRequest.findOne = (filter) => {
    requestFilter = filter;
    return {
      lean: async () => ({
        hospitalLocation: 'Regional Hospital, Hanamkonda, Telangana',
        services: [{ serviceName: 'Medical Oxygen Cylinder Supply' }],
      }),
    };
  };
  HospitalServiceProvider.find = (filter) => {
    providerFilter = filter;
    return {
      select(fields) {
        selections.push(fields);
        return this;
      },
      sort() { return this; },
      lean: async () => [provider],
    };
  };
  process.env.JWT_SECRET = 'hospital-provider-match-test-secret';
  const app = express();
  app.use('/api/hospitals', hospitalRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const token = signJwtToken({ id: hospitalId, role: 'hospital' });
    const response = await fetch(`http://127.0.0.1:${address.port}/api/hospitals/requests/${requestId}/providers`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(requestFilter, { _id: requestId, hospitalId });
    assert.deepEqual(providerFilter.serviceCategory, { $in: ['Medical Oxygen Cylinder Supply'] });
    assert.equal(providerFilter.status, 'Approved');
    assert.deepEqual(providerFilter.isActive, { $ne: false });
    assert.deepEqual(providerFilter.$or, [{
      serviceCoverageArea: { $regex: 'Hanamkonda', $options: 'i' },
    }]);
    assert.ok(selections.some((fields) => fields.includes('mobileNumber whatsappNumber')));
    assert.ok(selections.some((fields) => fields.includes('+businessLogo.data +servicePhotos.data')));
    assert.deepEqual((await response.json()).providersByService, {
      'Medical Oxygen Cylinder Supply': [provider],
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    HospitalRequest.findOne = originalFindOne;
    HospitalServiceProvider.find = originalFind;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test('public provider directory filters by exact service and coverage without hospital login', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'hospital-public-route-test-secret';
  const originalFind = HospitalServiceProvider.find;
  const provider = {
    _id: '507f1f77bcf86cd799439013',
    hospitalName: 'Registered Oxygen Supply',
    mobileNumber: '+919000000000',
    whatsappNumber: '+919000000001',
    serviceCategory: 'Medical Oxygen Cylinder Supply',
  };
  let providerFilter;
  let selectedFields = '';
  HospitalServiceProvider.find = (filter) => {
    providerFilter = filter;
    return {
      select(fields) {
        selectedFields += `${fields} `;
        return this;
      },
      sort() { return this; },
      lean: async () => [provider],
    };
  };
  const app = express();
  app.use('/api/hospitals', hospitalRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const query = new URLSearchParams({
      serviceCategory: 'Medical Oxygen Cylinder Supply',
      city: 'Hanamkonda',
    });
    const response = await fetch(`http://127.0.0.1:${address.port}/api/hospitals/providers?${query}`);

    assert.equal(response.status, 200);
    assert.deepEqual(providerFilter, {
      serviceCategory: 'Medical Oxygen Cylinder Supply',
      status: 'Approved',
      isActive: { $ne: false },
      serviceCoverageArea: { $regex: '\\bHanamkonda\\b', $options: 'i' },
    });
    assert.match(selectedFields, /mobileNumber whatsappNumber/);
    assert.match(selectedFields, /serviceCategory serviceDescription serviceAvailability serviceCoverageArea/);
    assert.doesNotMatch(selectedFields, /email|businessLogo|servicePhotos/);
    assert.deepEqual((await response.json()).providers, [provider]);

    const invalidCategory = await fetch(
      `http://127.0.0.1:${address.port}/api/hospitals/providers?serviceCategory=Not%20a%20service&city=Hanamkonda`
    );
    assert.equal(invalidCategory.status, 400);

    const unauthenticatedRequestSubmission = await fetch(`http://127.0.0.1:${address.port}/api/hospitals/requests`, {
      method: 'POST',
    });
    assert.equal(unauthenticatedRequestSubmission.status, 401);

    const authenticatedInvalidSubmission = await fetch(`http://127.0.0.1:${address.port}/api/hospitals/requests`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${signJwtToken({ id: '507f1f77bcf86cd799439012', role: 'hospital' })}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
    });
    assert.equal(authenticatedInvalidSubmission.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    HospitalServiceProvider.find = originalFind;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
