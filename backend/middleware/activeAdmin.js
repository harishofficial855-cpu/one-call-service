import AdminCredential from '../models/AdminCredential.js';

export const activeAdminMiddleware = async (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Admin access required.' });
  }
  try {
    const credential = await AdminCredential.findById('admin').select('_id passwordHash').lean();
    if (!credential?.passwordHash) {
      return res.status(403).json({ success: false, message: 'Active admin credential is unavailable.' });
    }
    return next();
  } catch {
    return res.status(503).json({ success: false, message: 'Unable to verify active admin configuration.' });
  }
};
