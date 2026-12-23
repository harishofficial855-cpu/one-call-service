import multer from 'multer';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    if (file.fieldname === 'profilePhoto' && IMAGE_TYPES.has(file.mimetype)) return callback(null, true);
    return callback(new Error('Upload a JPG, PNG, or WebP profile image.'));
  },
});

export const providerRegistrationUploads = (req, res, next) => {
  upload.single('profilePhoto')(req, res, (error) => {
    if (!error) return next();
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'Profile image must be smaller than 1 MB.' : error.message;
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(statusCode).json({ success: false, message });
  });
};
