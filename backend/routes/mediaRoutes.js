import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { Readable } from 'node:stream';
import ContentMedia from '../models/ContentMedia.js';
import Service from '../models/Service.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { activeAdminMiddleware } from '../middleware/activeAdmin.js';
import { removeServiceImage, uploadServiceImage } from '../services/serviceImageStorage.js';

const router = express.Router();
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'video/mp4') cb(null, true);
    else cb(new Error('Only MP4 videos are allowed'));
  },
});
const serviceImageUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Upload a JPG, PNG, or WebP service image.'));
  },
});
const handleUpload = (middleware) => (req, res, next) => {
  middleware(req, res, (error) => {
    if (!error) return next();
    const statusCode = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(statusCode).json({
      success: false,
      message: error.code === 'LIMIT_FILE_SIZE' ? 'Uploaded media is too large.' : error.message,
    });
  });
};
const adminMediaUpload = (req, res, next) => {
  const middleware = req.params.kind === 'service-image'
    ? serviceImageUpload.single('file')
    : upload.single('file');
  handleUpload(middleware)(req, res, next);
};

const kindFor = (kind) => ({
  promo: 'promotional-video',
  'customer-review': 'customer-review-video',
  'service-image': 'service-image',
}[kind]);

const publicMedia = asyncHandler(async (req, res) => {
  const kind = kindFor(req.params.kind);
  if (!kind) return res.status(400).json({ success: false, message: 'Invalid media type' });
  const items = await ContentMedia.find({ kind, published: true }).sort({ order: 1, createdAt: -1 }).lean();
  res.status(200).json({
    success: true,
    media: items.map((item) => ({
      ...item,
      url: `/api/media/file/${item.gridFsId}`,
    })),
  });
});

router.get('/public/:kind', publicMedia);

router.post('/provider/services/:serviceId/image', authMiddleware, roleMiddleware('provider'), handleUpload(serviceImageUpload.single('file')), asyncHandler(async (req, res) => {
  const result = await uploadServiceImage({
    file: req.file,
    serviceId: req.params.serviceId,
    userId: req.user.id,
    providerUpload: true,
  });
  if (result.message) return res.status(result.statusCode).json({ success: false, message: result.message });
  return res.status(201).json({ success: true, image: result.url, service: result.service });
}));

router.delete('/provider/services/:serviceId/image', authMiddleware, roleMiddleware('provider'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) {
    return res.status(400).json({ success: false, message: 'Invalid service id' });
  }
  const service = await Service.findOne({ _id: req.params.serviceId, createdBy: req.user.id, deletedAt: null });
  if (!service) return res.status(404).json({ success: false, message: 'Service not found for this provider.' });
  const result = await removeServiceImage({ service, providerUpload: true });
  return res.status(200).json({
    success: true,
    message: result.cleanupWarning || 'Service image removed and changes submitted for admin review.',
    cleanupWarning: result.cleanupWarning,
    service: result.service,
  });
}));

router.get('/file/:id', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid media file' });
  }
  const item = await ContentMedia.findOne({ gridFsId: req.params.id });
  if (!item || !item.published) {
    return res.status(404).json({ success: false, message: 'Media not found' });
  }
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'contentMedia' });
  const files = await bucket.find({ _id: new mongoose.Types.ObjectId(req.params.id) }).toArray();
  if (!files.length) return res.status(404).json({ success: false, message: 'Media file not found' });

  const file = files[0];
  res.setHeader('Content-Type', item.mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');

  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : Math.min(start + 1024 * 1024 - 1, file.length - 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${file.length}`);
      res.setHeader('Content-Length', end - start + 1);
      bucket.openDownloadStream(file._id, { start, end: end + 1 }).pipe(res);
      return;
    }
  }
  res.setHeader('Content-Length', file.length);
  bucket.openDownloadStream(file._id).pipe(res);
}));

router.use(authMiddleware, roleMiddleware('admin'), activeAdminMiddleware);

router.post('/admin/services/:serviceId/image', handleUpload(serviceImageUpload.single('file')), asyncHandler(async (req, res) => {
  const result = await uploadServiceImage({
    file: req.file,
    serviceId: req.params.serviceId,
    userId: req.user.id,
    adminId: req.user.id,
    providerUpload: false,
  });
  if (result.message) return res.status(result.statusCode).json({ success: false, message: result.message });
  return res.status(201).json({
    success: true,
    image: result.url,
    cleanupWarning: result.cleanupWarning,
    service: result.service,
  });
}));

router.delete('/admin/services/:serviceId/image', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) {
    return res.status(400).json({ success: false, message: 'Invalid service id.' });
  }
  const service = await Service.findOne({
    _id: req.params.serviceId,
    isDeleted: { $ne: true },
    archivedAt: null,
    deletedAt: null,
  });
  if (!service) return res.status(404).json({ success: false, message: 'Service not found.' });
  const result = await removeServiceImage({ service, adminId: req.user.id, providerUpload: false });
  return res.status(200).json({
    success: true,
    message: result.cleanupWarning || 'Service image removed.',
    cleanupWarning: result.cleanupWarning,
    service: result.service,
  });
}));

router.get('/admin', asyncHandler(async (req, res) => {
  const items = await ContentMedia.find().sort({ kind: 1, order: 1, createdAt: -1 }).lean();
  res.status(200).json({
    success: true,
    media: items.map((item) => ({ ...item, url: `/api/media/file/${item.gridFsId}` })),
  });
}));

router.post('/admin/upload/:kind', adminMediaUpload, asyncHandler(async (req, res) => {
  const kind = kindFor(req.params.kind);
  if (!kind) return res.status(400).json({ success: false, message: 'Invalid media type' });
  if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
  if (kind === 'customer-review-video' && req.body.consentConfirmed !== 'true') {
    return res.status(400).json({ success: false, message: 'Customer consent confirmation is required' });
  }
  if (kind === 'service-image') {
    if (!mongoose.isValidObjectId(req.body.serviceId)) {
      return res.status(400).json({ success: false, message: 'Select a service for this image.' });
    }
    const result = await uploadServiceImage({
      file: req.file,
      serviceId: req.body.serviceId,
      userId: req.user.id,
      adminId: req.user.id,
      providerUpload: false,
    });
    if (result.message) return res.status(result.statusCode).json({ success: false, message: result.message });
    return res.status(201).json({
      success: true,
      media: result.media,
      service: result.service,
      cleanupWarning: result.cleanupWarning,
    });
  }

  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'contentMedia' });
  const uploadStream = bucket.openUploadStream(req.file.originalname, {
    contentType: req.file.mimetype,
    metadata: { kind, uploadedBy: req.user.id },
  });
  await new Promise((resolve, reject) => {
    uploadStream.on('error', reject);
    uploadStream.on('finish', resolve);
    Readable.from(req.file.buffer).pipe(uploadStream);
  });

  let item;
  try {
    item = await ContentMedia.create({
      kind,
      gridFsId: uploadStream.id,
      title: req.body.title || '',
      customerName: req.body.customerName || '',
      consentConfirmed: kind === 'customer-review-video' ? req.body.consentConfirmed === 'true' : false,
      serviceId: kind === 'service-image' && req.body.serviceId ? req.body.serviceId : null,
      mimeType: req.file.mimetype,
      size: req.file.size,
      published: req.body.published === 'false' ? false : true,
      order: Number.isFinite(Number(req.body.order)) ? Number(req.body.order) : 0,
    });
  } catch (error) {
    await bucket.delete(uploadStream.id);
    throw error;
  }
  res.status(201).json({ success: true, media: { ...item.toObject(), url: `/api/media/file/${item.gridFsId}` } });
}));

router.patch('/admin/:id', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid media id' });
  const existing = await ContentMedia.findById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Media not found' });
  if (existing.kind === 'service-image' && Object.prototype.hasOwnProperty.call(req.body, 'published')) {
    return res.status(400).json({ success: false, message: 'Service images must be replaced or deleted through the service image controls.' });
  }
  const allowed = ['title', 'customerName', 'published', 'order', 'serviceId'];
  const updates = {};
  for (const key of allowed) {
    if (Object.prototype.hasOwnProperty.call(req.body, key)) updates[key] = req.body[key];
  }
  if (updates.order !== undefined) updates.order = Number(updates.order);
  if (updates.serviceId === '') updates.serviceId = null;
  const item = await ContentMedia.findByIdAndUpdate(req.params.id, updates, { returnDocument: 'after', runValidators: true });
  if (!item) return res.status(404).json({ success: false, message: 'Media not found' });
  res.status(200).json({ success: true, media: { ...item.toObject(), url: `/api/media/file/${item.gridFsId}` } });
}));

router.delete('/admin/:id', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid media id' });
  const item = await ContentMedia.findById(req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Media not found' });
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'contentMedia' });
  if (item.kind === 'service-image') {
    await Service.updateMany(
      { image: `/api/media/file/${item.gridFsId}` },
      { $set: { image: '' } }
    );
  }
  await bucket.delete(item.gridFsId);
  await item.deleteOne();
  res.status(200).json({ success: true, message: 'Media deleted' });
}));

export default router;
