const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 6;
const requestsByIp = new Map();

export const providerRegistrationRateLimit = (req, res, next) => {
  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  for (const [address, entry] of requestsByIp) {
    if (entry.resetAt <= now) requestsByIp.delete(address);
  }
  const current = requestsByIp.get(ip);
  const entry = current && current.resetAt > now
    ? current
    : { count: 0, resetAt: now + WINDOW_MS };

  entry.count += 1;
  requestsByIp.set(ip, entry);
  if (entry.count > MAX_REQUESTS) {
    res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
    return res.status(429).json({ success: false, message: 'Too many registration requests. Please try again shortly.' });
  }

  return next();
};
