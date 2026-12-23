import { createHash, randomBytes } from 'node:crypto';
import ProviderPhoneVerification from '../models/ProviderPhoneVerification.js';

const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const TOKEN_LIFETIME_MS = 15 * 60 * 1000;

export const createProviderPhoneVerification = async (phone, now = new Date()) => {
  const token = randomBytes(32).toString('hex');
  await ProviderPhoneVerification.create({
    phone,
    tokenHash: hashToken(token),
    expiresAt: new Date(now.getTime() + TOKEN_LIFETIME_MS),
  });
  return token;
};

export const consumeProviderPhoneVerification = async (phone, token, now = new Date()) => {
  if (typeof token !== 'string' || !/^[a-f\d]{64}$/i.test(token)) return false;
  const verification = await ProviderPhoneVerification.findOneAndUpdate(
    {
      phone,
      tokenHash: hashToken(token),
      expiresAt: { $gt: now },
      consumedAt: null,
    },
    { $set: { consumedAt: now } },
    { returnDocument: 'after' }
  );
  return Boolean(verification);
};
