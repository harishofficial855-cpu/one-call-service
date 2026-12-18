import bcrypt from 'bcryptjs';
import AdminCredential from '../models/AdminCredential.js';

export const PASSWORD_HASH_PATTERN = /^\$2[aby]\$(?:0[4-9]|[12]\d|3[01])\$[./A-Za-z0-9]{53}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const getAdminEmail = (value = process.env.ADMIN_EMAIL) => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return EMAIL_PATTERN.test(email) ? email : null;
};

export const getAdminBootstrapPasswordHash = async ({
  adminPasswordHash = process.env.ADMIN_PASSWORD_HASH,
  adminPassword = process.env.ADMIN_PASSWORD,
} = {}) => {
  if (typeof adminPasswordHash === 'string' && adminPasswordHash.trim()) {
    const hash = adminPasswordHash.trim();
    if (!PASSWORD_HASH_PATTERN.test(hash)) {
      return { hash: null, error: 'invalid-password-hash' };
    }
    return { hash, error: null };
  }

  if (typeof adminPassword === 'string' && adminPassword.length > 0) {
    if (adminPassword.length < 12 || adminPassword.length > 128) {
      return { hash: null, error: 'invalid-bootstrap-password' };
    }
    return { hash: await bcrypt.hash(adminPassword, 12), error: null };
  }

  return { hash: null, error: 'missing-bootstrap-password' };
};

export const ensureAdminCredential = async ({
  adminPasswordHash,
  adminPassword,
} = {}) => {
  const existing = await AdminCredential.findById('admin');
  if (existing) {
    if (!existing.passwordHash || !PASSWORD_HASH_PATTERN.test(existing.passwordHash)) {
      return { credential: null, status: 'invalid-stored-credential' };
    }
    return { credential: existing, status: 'existing' };
  }

  const bootstrap = await getAdminBootstrapPasswordHash({
    adminPasswordHash,
    adminPassword,
  });
  if (!bootstrap.hash) {
    return { credential: null, status: bootstrap.error };
  }

  try {
    const credential = await AdminCredential.findByIdAndUpdate(
      'admin',
      { $setOnInsert: { passwordHash: bootstrap.hash } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );
    if (!credential?.passwordHash || !PASSWORD_HASH_PATTERN.test(credential.passwordHash)) {
      return { credential: null, status: 'invalid-stored-credential' };
    }
    return { credential, status: 'created' };
  } catch (error) {
    if (error.code === 11000) {
      const credential = await AdminCredential.findById('admin');
      if (credential?.passwordHash && PASSWORD_HASH_PATTERN.test(credential.passwordHash)) {
        return { credential, status: 'existing' };
      }
    }
    throw error;
  }
};
