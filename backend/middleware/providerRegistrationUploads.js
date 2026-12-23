import multer from 'multer';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOCUMENT_TYPES = new Set(['application/pdf', ...IMAGE_TYPES]);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 4 },
  fileFilter(req, file, callback) {
    const allowed = file.fieldname === 'profilePhoto' ? IMAGE_TYPES : DOCUMENT_TYPES;
    if (allowed.has(file.mimetype)) return callback(null, true);
    return callback(new Error('Upload a JPG, PNG, WebP image, or PDF document.'));
  },
});

export const providerRegistrationUploads = (req, res, next) => {
  upload.fields([
    { name: 'profilePhoto', maxCount: 1 },
    { name: 'identityDocument', maxCount: 1 },
    { name: 'panDocument', maxCount: 1 },
    { name: 'licenseDocument', maxCount: 1 },
  ])(req, res, (error) => {
    if (!error) return next();
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(statusCode).json({ success: false, message: error.message });
  });
};
