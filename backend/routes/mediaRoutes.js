import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { Readable } from 'node:stream';
import ContentMedia from '../models/ContentMedia.js';
import Service from '../models/Service.js';
import User from '../models/User.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { activeAdminMiddleware } from '../middleware/activeAdmin.js';

const router = express.Router();
const storage = multer.memoryStorage();
const SERVICE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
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
    if (SERVICE_IMAGE_TYPES.has(file.mimetype)) cb(null, true);
    else cb(new Error('Upload a JPG, PNG, WebP, GIF, or AVIF service image.'));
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

const hasValidImageSignature = ({ buffer, mimetype }) => {
  if (mimetype === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimetype === 'image/webp') return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  if (mimetype === 'image/gif') return ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6));
  if (mimetype === 'image/avif') return buffer.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(buffer.toString('ascii', 8, 16));
  return false;
};

const uploadServiceImage = async ({ file, serviceId, userId, providerUpload }) => {
  if (!mongoose.isValidObjectId(serviceId)) {
    return { statusCode: 400, message: 'Invalid service id' };
  }
  if (!file) return { statusCode: 400, message: 'Choose a service image to upload.' };
  if (file.size > 5 * 1024 * 1024) {
    return { statusCode: 413, message: 'Service images must be 5 MB or smaller.' };
  }
  if (!hasValidImageSignature(file)) {
    return { statusCode: 400, message: 'The uploaded file is not a valid supported image.' };
  }

  const serviceFilter = { _id: serviceId, deletedAt: null };
  if (providerUpload) serviceFilter.createdBy = userId;
  const service = await Service.findOne(serviceFilter);
  if (!service) return { statusCode: 404, message: 'Service not found for this account.' };

  if (providerUpload) {
    const user = await User.findById(userId).select('role approvalStatus isActive');
    if (!user || user.role !== 'provider' || user.isActive === false || user.approvalStatus === 'Rejected') {
      return { statusCode: 403, message: 'An active provider account is required to manage service images.' };
    }
  }

  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'contentMedia' });
  const uploadStream = bucket.openUploadStream(file.originalname, {
    contentType: file.mimetype,
    metadata: { kind: 'service-image', uploadedBy: userId },
  });
  await new Promise((resolve, reject) => {
    uploadStream.on('error', reject);
    uploadStream.on('finish', resolve);
    Readable.from(file.buffer).pipe(uploadStream);
  });

  let media;
  try {
    media = await ContentMedia.create({
      kind: 'service-image',
      gridFsId: uploadStream.id,
      title: service.name,
      serviceId: service._id,
      mimeType: file.mimetype,
      size: file.size,
      published: true,
    });
    service.image = `/api/media/file/${uploadStream.id}`;
    if (providerUpload) {
      service.approvalStatus = 'Pending';
      service.reviewedByAdminId = null;
      service.reviewedAt = null;
      service.rejectionReason = '';
      service.isActive = false;
    }
    await service.save();
  } catch (error) {
    if (media) await media.deleteOne();
    await bucket.delete(uploadStream.id);
    throw error;
  }

  return {
    statusCode: 201,
    media,
    service,
    url: `/api/media/file/${uploadStream.id}`,
  };
};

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
  const mediaId = /^\/api\/media\/file\/([a-f\d]{24})$/i.exec(service.image || '')?.[1];
  service.image = '';
  service.approvalStatus = 'Pending';
  service.reviewedByAdminId = null;
  service.reviewedAt = null;
  service.rejectionReason = '';
  service.isActive = false;
  await service.save();
  if (mediaId) {
    const media = await ContentMedia.findOne({ gridFsId: mediaId, serviceId: service._id, kind: 'service-image' });
    if (media) {
      const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'contentMedia' });
      await bucket.delete(media.gridFsId);
      await media.deleteOne();
    }
  }
  return res.status(200).json({ success: true, message: 'Service image removed and changes submitted for admin review.', service });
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
    if (!await Service.exists({ _id: req.body.serviceId, deletedAt: null })) {
      return res.status(404).json({ success: false, message: 'Service not found.' });
    }
    if (!hasValidImageSignature(req.file)) {
      return res.status(400).json({ success: false, message: 'The uploaded file is not a valid supported image.' });
    }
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
