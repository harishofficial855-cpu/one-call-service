import express from 'express';
import multer from 'multer';
import {
  getHospitalServiceProvider,
  listHospitalServiceProviders,
  registerHospitalServiceProvider,
  updateHospitalServiceProviderStatus,
} from '../controllers/hospitalServiceProviderController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';

const router = express.Router();
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOCUMENT_TYPES = [...IMAGE_TYPES, 'application/pdf'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 1024 * 1024,
    files: 11,
    fields: 30,
    fieldSize: 10000,
  },
  fileFilter: (req, file, callback) => {
    const acceptedTypes = file.fieldname === 'documents' ? DOCUMENT_TYPES : IMAGE_TYPES;
    if (!['businessLogo', 'servicePhotos', 'documents'].includes(file.fieldname)
      || !acceptedTypes.includes(file.mimetype)) {
      return callback(new multer.MulterError('LIMIT_UNEXPECTED_FILE', file.fieldname));
    }
    callback(null, true);
  },
});

const parseRegistrationFiles = (req, res, next) => {
  upload.fields([
    { name: 'businessLogo', maxCount: 1 },
    { name: 'servicePhotos', maxCount: 5 },
    { name: 'documents', maxCount: 5 },
  ])(req, res, (error) => {
    if (!error) return next();
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Each uploaded file must be no larger than 1 MB.'
      : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE'
        ? 'Too many files or an unsupported file type was uploaded.'
        : 'Unable to process the uploaded files.';
    res.status(400).json({ message });
  });
};

router.post('/register', parseRegistrationFiles, registerHospitalServiceProvider);
router.get('/admin', authMiddleware, roleMiddleware('admin'), listHospitalServiceProviders);
router.get('/admin/:id', authMiddleware, roleMiddleware('admin'), getHospitalServiceProvider);
router.put('/admin/:id/status', authMiddleware, roleMiddleware('admin'), updateHospitalServiceProviderStatus);

export default router;
