const LOCAL_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:3000',
];

const APPROVED_ORIGINS = [
  'https://one-call-service-d3r2.vercel.app',
  'https://one-call-service-d3r2-8mgaz0y2n-one-call-service.vercel.app',
];

const normalizeOrigin = (value) => {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
};

const configuredOrigins = (frontendUrl, frontendUrls) => {
  const configured = [
    ...(frontendUrl ? [frontendUrl] : []),
    ...(frontendUrls || '').split(',').map((origin) => origin.trim()).filter(Boolean),
  ];

  return configured.map((origin) => {
    const normalized = normalizeOrigin(origin);
    if (!normalized) throw new Error('FRONTEND_URL and FRONTEND_URLS must contain valid HTTP(S) origins.');
    return normalized;
  });
};

export const getAllowedOrigins = ({
  frontendUrl = process.env.FRONTEND_URL,
  frontendUrls = process.env.FRONTEND_URLS,
} = {}) => {
  return new Set([
    ...APPROVED_ORIGINS,
    ...LOCAL_ORIGINS,
    ...configuredOrigins(frontendUrl, frontendUrls),
  ]);
};

export const createCorsMiddleware = (options = {}) => {
  const allowedOrigins = getAllowedOrigins(options);
  return (req, res, next) => {
    const requestOrigin = req.headers.origin;
    res.vary('Origin');

    if (requestOrigin && allowedOrigins.has(normalizeOrigin(requestOrigin))) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }

    if (req.method === 'OPTIONS') return res.sendStatus(204);
    return next();
  };
};
