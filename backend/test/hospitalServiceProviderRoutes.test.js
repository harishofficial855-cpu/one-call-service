import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { signJwtToken } from '../utils/jwt.js';
import HospitalServiceProvider from '../models/HospitalServiceProvider.js';
import hospitalServiceProviderRoutes from '../routes/hospitalServiceProviderRoutes.js';

test('hospital provider registrations are public but application review is admin-only', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFind = HospitalServiceProvider.find;
  const originalCreate = HospitalServiceProvider.create;
  let savedApplication;
  HospitalServiceProvider.find = () => ({
    select() { return this; },
    sort() { return this; },
    lean: async () => [],
  });
  HospitalServiceProvider.create = async (application) => {
    savedApplication = application;
    return { _id: '507f1f77bcf86cd799439011', status: 'Pending' };
  };
  process.env.JWT_SECRET = 'hospital-provider-route-test-secret';
  const app = express();
  app.use(express.json());
  app.use('/api/hospital-service-providers', hospitalServiceProviderRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const baseUrl = `http://127.0.0.1:${address.port}/api/hospital-service-providers`;
    const adminToken = signJwtToken({ id: 'admin-1', role: 'admin' });
    const hospitalToken = signJwtToken({ id: 'hospital-1', role: 'hospital' });

    const publicSubmission = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      body: new FormData(),
    });
    assert.equal(publicSubmission.status, 400);
    assert.equal((await publicSubmission.json()).message, 'Please complete all required registration fields.');

    const formData = new FormData();
    const fields = {
      hospitalName: 'City Services Ltd',
      authorizedPersonName: 'Owner Name',
      contactPersonName: 'Contact Name',
      mobileNumber: '+91 9000000000',
      whatsappNumber: '+91 9000000000',
      email: 'service@example.com',
      businessAddress: '1 Health Avenue',
      city: 'Warangal',
      serviceCategory: 'Medical Oxygen Cylinder Supply',
      specificServicesOffered: 'Medical oxygen cylinder delivery and refill support',
      serviceDescription: 'Medical oxygen cylinder supply for hospitals.',
      yearsOfExperience: '5',
      numberOfEmployees: '10',
      serviceAvailability: '24/7',
      serviceCoverageArea: 'Warangal and Hanamkonda',
    };
    Object.entries(fields).forEach(([name, value]) => formData.append(name, value));
    const pngSignature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    formData.append('businessLogo', new Blob([pngSignature], { type: 'image/png' }), 'logo.png');
    formData.append('servicePhotos', new Blob([pngSignature], { type: 'image/png' }), 'service.png');

    const submission = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      body: formData,
    });
    assert.equal(submission.status, 201);
    assert.equal(savedApplication.serviceCategory, 'Medical Oxygen Cylinder Supply');
    assert.equal(savedApplication.mobileNumber, '+919000000000');
    assert.equal(savedApplication.whatsappNumber, '+919000000000');
    assert.equal(savedApplication.serviceCoverageArea, 'Warangal and Hanamkonda');
    assert.equal(savedApplication.businessLogo.data, `data:image/png;base64,${Buffer.from(pngSignature).toString('base64')}`);
    assert.deepEqual((await submission.json()).registration, {
      id: '507f1f77bcf86cd799439011',
      status: 'Pending',
    });

    const withoutToken = await fetch(`${baseUrl}/admin`);
    assert.equal(withoutToken.status, 401);

    const nonAdmin = await fetch(`${baseUrl}/admin`, {
      headers: { Authorization: `Bearer ${hospitalToken}` },
    });
    assert.equal(nonAdmin.status, 403);

    const adminAccess = await fetch(`${baseUrl}/admin`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(adminAccess.status, 200);
    assert.deepEqual((await adminAccess.json()).registrations, []);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    HospitalServiceProvider.find = originalFind;
    HospitalServiceProvider.create = originalCreate;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
