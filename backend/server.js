import express from 'express';
import { createServer } from 'node:http';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import connectDB from './config/database.js';
import { errorMiddleware } from './middleware/errorHandler.js';
import { createCorsMiddleware } from './middleware/cors.js';

import authRoutes from './routes/authRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import locationRoutes from './routes/locationRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import offerRoutes from './routes/offerRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import complaintRoutes from './routes/complaintRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import adminLeadRoutes from './routes/adminLeadRoutes.js';
import { ensureConfiguredServiceLocations } from './services/locationBootstrap.js';
import uploadRoutes from './routes/uploadRoutes.js';
import trackingRoutes from './routes/trackingRoutes.js';
import mediaRoutes from './routes/mediaRoutes.js';
import hospitalRoutes from './routes/hospitalRoutes.js';
import hospitalServiceProviderRoutes from './routes/hospitalServiceProviderRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import categoryLandingRoutes from './routes/categoryLandingRoutes.js';
import membershipRoutes from './routes/membershipRoutes.js';
import { validateJwtConfiguration } from './utils/jwt.js';
import { initializeRealtime } from './services/realtime.js';
import { ensureAdminCredential, getAdminEmail } from './services/adminBootstrap.js';
import { startBookingJobs } from './services/bookingJobs.js';

const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(backendDirectory, '.env') });

try {
  validateJwtConfiguration();
} catch (error) {
  console.error('✗ JWT configuration failed:', error.message);
  process.exit(1);
}

const app = express();
const httpServer = createServer(app);
app.set('trust proxy', 1);
initializeRealtime(httpServer);

app.use(createCorsMiddleware());
app.use(express.json({
  verify(req, res, buffer) {
    if (req.path.startsWith('/api/payments/cashfree/')) {
      req.rawBody = Buffer.from(buffer);
    }
  },
}));
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/providers', providerRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/offers', offerRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin', adminLeadRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/hospitals', hospitalRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/hospital-service-providers', hospitalServiceProviderRoutes);
app.use('/api/category-landings', categoryLandingRoutes);
app.use('/api/memberships', membershipRoutes);

app.get('/api/health', (req, res) => {
  res.status(200).json({ success: true, message: 'Server is running' });
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use(errorMiddleware);

const PORT = process.env.PORT || 5000;

const safeLogIdentifier = (value) => (
  typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(value)
    ? value
    : 'Error'
);

connectDB()
  .then(async () => {
    startBookingJobs();
    await ensureConfiguredServiceLocations();
    if (!getAdminEmail()) {
      console.error('✗ Admin bootstrap: ADMIN_EMAIL is missing or invalid.');
    } else if (!process.env.JWT_SECRET?.trim()) {
      console.error('✗ Admin bootstrap: JWT_SECRET is missing.');
    } else {
      const adminCredential = await ensureAdminCredential({
        adminPasswordHash: process.env.ADMIN_PASSWORD_HASH,
        adminPassword: process.env.ADMIN_PASSWORD,
      });
      if (adminCredential.status === 'created') {
        console.log('✓ Admin bootstrap credential created.');
      } else if (adminCredential.status === 'existing') {
        console.log('✓ Existing admin credential preserved.');
      } else if (adminCredential.status !== 'missing-bootstrap-password') {
        console.error(`✗ Admin bootstrap: ${adminCredential.status}.`);
      } else {
        console.error('✗ Admin bootstrap: no ADMIN_PASSWORD or valid ADMIN_PASSWORD_HASH is configured.');
      }
    }
    httpServer.listen(PORT, () => console.log(`✓ Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error(
      '✗ Backend startup failed:',
      safeLogIdentifier(err?.name),
      safeLogIdentifier(err?.code)
    );
    process.exit(1);
  });

export default app;
