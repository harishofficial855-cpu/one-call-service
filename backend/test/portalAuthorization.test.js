import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { signJwtToken } from '../utils/jwt.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import authRoutes from '../routes/authRoutes.js';
import doctorRoutes from '../routes/doctorRoutes.js';
import adminRoutes from '../routes/adminRoutes.js';

test('doctor accounts are independent and are not publicly verified by default', () => {
  assert.equal(Doctor.collection.collectionName, 'doctors');
  assert.equal(Doctor.schema.path('password').options.select, false);
  const doctor = new Doctor({
    firstName: 'Asha',
    lastName: 'Rao',
    phone: '+919000000000',
    email: 'asha@example.test',
    password: 'secure-password',
    hospitalName: 'City Hospital',
    specialization: 'Cardiology',
    qualification: 'MD',
    yearsOfExperience: 5,
    medicalRegistrationNumber: 'REG-123',
    location: 'Warangal',
  });
  assert.equal(doctor.validateSync(), undefined);
  assert.equal(doctor.approvalStatus, 'Pending');
  assert.equal(doctor.verificationStatus, 'Pending');
  assert.equal(doctor.isAvailable, false);
  assert.equal(User.schema.path('role').enumValues.includes('doctor'), false);
});

test('doctor and lead-management endpoints reject unrelated portal roles', async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'portal-role-authorization-test';
  const app = express();
  app.use('/api/doctors', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });

    test('customer registration rejects mismatched passwords and Google sign-in rejects fake credentials', async () => {
      const previousGoogleClientId = process.env.GOOGLE_CLIENT_ID;
      process.env.GOOGLE_CLIENT_ID = 'configured-google-client';
      const app = express();
      app.use(express.json());
      app.use('/api/auth', authRoutes);
      const server = app.listen(0, '127.0.0.1');

      try {
        await new Promise((resolve, reject) => {
          server.once('listening', resolve);
          server.once('error', reject);
        });
        const base = `http://127.0.0.1:${server.address().port}/api/auth`;
        const mismatchedPassword = await fetch(`${base}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Customer Example',
            email: 'customer@example.com',
            phone: '+919000000000',
            password: 'secure-password',
            confirmPassword: 'different-password',
          }),
        });
        const fakeGoogleCredential = await fetch(`${base}/google`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ credential: 'not-a-google-id-token' }),
        });
        assert.equal(mismatchedPassword.status, 400);
        assert.equal(fakeGoogleCredential.status, 401);
      } finally {
        await new Promise((resolve) => server.close(resolve));
        if (previousGoogleClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
        else process.env.GOOGLE_CLIENT_ID = previousGoogleClientId;
      }
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const providerToken = signJwtToken({ id: 'provider-1', role: 'provider' });
    const hospitalToken = signJwtToken({ id: 'hospital-1', role: 'hospital' });
    const missingDoctorAuth = await fetch(`${base}/api/doctors/me`);
    const providerDoctorAccess = await fetch(`${base}/api/doctors/me`, {
      headers: { Authorization: `Bearer ${providerToken}` },
    });
    const hospitalAdminAccess = await fetch(`${base}/api/admin/leads`, {
      headers: { Authorization: `Bearer ${hospitalToken}` },
    });
    assert.equal(missingDoctorAuth.status, 401);
    assert.equal(providerDoctorAccess.status, 403);
    assert.equal(hospitalAdminAccess.status, 403);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
