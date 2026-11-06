import jwt from 'jsonwebtoken';

export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || !secret.trim()) {
    throw new Error('JWT_SECRET must be configured to use authentication.');
  }
  return secret;
};

const getJwtConfiguration = () => {
  const secret = getJwtSecret();
  const configuredExpiration =
    process.env.JWT_EXPIRES_IN?.trim() || process.env.JWT_EXPIRE?.trim() || '7d';

  if (/^\d+$/.test(configuredExpiration)) {
    const seconds = Number(configuredExpiration);
    if (!Number.isSafeInteger(seconds) || seconds <= 0) {
      throw new Error('JWT_EXPIRES_IN must be a positive number of seconds or a timespan such as "7d".');
    }
    return { secret, expiresIn: seconds };
  }

  return { secret, expiresIn: configuredExpiration };
};

const signToken = (payload, secret, expiresIn) => {
  try {
    return jwt.sign(payload, secret, { expiresIn });
  } catch (error) {
    if (error instanceof Error && error.message.includes('expiresIn')) {
      throw new Error(
        'Invalid JWT_EXPIRES_IN value. Use a timespan such as "7d" or a positive number of seconds.',
        { cause: error }
      );
    }
    throw error;
  }
};

export const validateJwtConfiguration = () => {
  const { secret, expiresIn } = getJwtConfiguration();
  signToken({ configurationCheck: true }, secret, expiresIn);
};

export const signJwtToken = (payload) => {
  const { secret, expiresIn } = getJwtConfiguration();
  return signToken(payload, secret, expiresIn);
};
