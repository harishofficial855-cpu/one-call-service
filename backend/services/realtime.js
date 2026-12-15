import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { getAllowedOrigins } from '../middleware/cors.js';
import { getJwtSecret } from '../utils/jwt.js';
import User from '../models/User.js';
import Provider from '../models/Provider.js';
import { isProviderRegistrationPaymentSatisfied } from './providerPaymentEligibility.js';

let io;

export const initializeRealtime = (httpServer) => {
  const allowedOrigins = getAllowedOrigins();
  io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed'));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string' || !token) {
      return next(new Error('Authentication required'));
    }

    try {
      const user = jwt.verify(token, getJwtSecret());
      if (!user.id || !['customer', 'provider', 'admin'].includes(user.role)) {
        return next(new Error('Invalid authentication token'));
      }
      const account = await User.findById(user.id).select('role isActive approvalStatus');
      if (!account || !account.isActive || account.role !== user.role) {
        return next(new Error('Account is not authorized for live notifications'));
      }
      if (user.role === 'provider') {
        const provider = await Provider.findOne({ userId: account._id }).select('isActive isVerified registrationPaymentStatus');
        if (
          !provider || !provider.isActive || !provider.isVerified ||
          !isProviderRegistrationPaymentSatisfied(provider) ||
          account.approvalStatus !== 'Approved'
        ) {
          return next(new Error('Provider account is not approved for live requests'));
        }
      }
      socket.data.user = { id: String(user.id), role: user.role };
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user.id}`);
  });

  return io;
};

export const emitToUser = (userId, event, payload) => {
  if (!io || !userId) return;
  io.to(`user:${userId}`).emit(event, payload);
};
