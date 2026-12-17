const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 10;
const requestsByIp = new Map();

export const passwordResetRateLimit = (req, res, next) => {
  const now = Date.now();
  const ip = req.ip;
  const entry = requestsByIp.get(ip);
  if (!entry || now - entry.startedAt >= WINDOW_MS) {
    requestsByIp.set(ip, { startedAt: now, count: 1 });
    return next();
  }
  if (entry.count >= MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((WINDOW_MS - (now - entry.startedAt)) / 1000)));
    return res.status(429).json({ success: false, message: 'Too many password reset attempts. Try again later.' });
  }
  entry.count += 1;
  return next();
};
