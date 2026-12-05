import express from 'express';
import dotenv from 'dotenv';
import connectDB from './config/database.js';
import { errorMiddleware } from './middleware/errorHandler.js';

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
import hospitalRoutes from './routes/hospitalRoutes.js';
import hospitalServiceProviderRoutes from './routes/hospitalServiceProviderRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import { validateJwtConfiguration } from './utils/jwt.js';

dotenv.config();

try {
  validateJwtConfiguration();
} catch (error) {
  console.error('✗ JWT configuration failed:', error.message);
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1);

// CORS — set headers before anything else
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowed = [
    process.env.FRONTEND_URL,
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:3000',
    'https://one-call-service-d3r2.vercel.app',
  ].filter(Boolean);

  if (!origin || allowed.includes(origin) || origin.endsWith('.vercel.app')) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
  }
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json());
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
app.use('/api/upload', uploadRoutes);
app.use('/api/hospitals', hospitalRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/hospital-service-providers', hospitalServiceProviderRoutes);

app.get('/api/health', (req, res) => {
  res.status(200).json({ success: true, message: 'Server is running' });
});

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use(errorMiddleware);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(async () => {
    await ensureConfiguredServiceLocations();
    app.listen(PORT, () => console.log(`✓ Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('✗ Backend startup failed:', err.message);
    process.exit(1);
  });

export default app;
