import express from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { Readable } from 'node:stream';
import CategoryLandingPage from '../models/CategoryLandingPage.js';
import ShowcaseMedia from '../models/ShowcaseMedia.js';
import ShowcaseService from '../models/ShowcaseService.js';
import {
  createCategoryLandingPage,
  createShowcaseService,
  deleteShowcaseService,
  getPublishedCategoryLandingPage,
  getPublishedCategoryServices,
  getPublishedShowcaseService,
  listAdminCategoryLandingPages,
  listPublishedCategoryLandingPages,
  updateCategoryLandingPage,
  updateShowcaseService,
} from '../controllers/categoryLandingController.js';
import { authMiddleware, roleMiddleware } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const router = express.Router();
const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, callback) {
    if (allowedImageTypes.has(file.mimetype)) callback(null, true);
    else callback(new Error('Upload a JPEG, PNG, WebP, GIF, or AVIF image.'));
  },
});

router.get('/', listPublishedCategoryLandingPages);
router.get('/media/:mediaId', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.mediaId)) {
    return res.status(400).json({ success: false, message: 'Invalid category image id.' });
  }
  const media = await ShowcaseMedia.findOne({ gridFsId: req.params.mediaId }).lean();
  if (!media) return res.status(404).json({ success: false, message: 'Category image not found.' });
  const mediaUrl = `/api/category-landings/media/${req.params.mediaId}`;
  let published = await CategoryLandingPage.exists({ published: true, bannerImage: mediaUrl });
  if (!published && media.purpose === 'service') {
    const publishedCategories = await CategoryLandingPage.find({ published: true }).distinct('_id');
    published = Boolean(await ShowcaseService.exists({
      image: mediaUrl,
      isActive: true,
      categoryPage: { $in: publishedCategories },
    }));
  }
  if (!published) return res.status(404).json({ success: false, message: 'Category image is not published.' });
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'showcaseMedia' });
  const files = await bucket.find({ _id: new mongoose.Types.ObjectId(req.params.mediaId) }).toArray();
  if (!files.length) return res.status(404).json({ success: false, message: 'Category image file not found.' });
  res.setHeader('Content-Type', media.mimeType);
  res.setHeader('Content-Length', files[0].length);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  bucket.openDownloadStream(files[0]._id).on('error', () => res.destroy()).pipe(res);
}));

router.get('/service/:serviceId', getPublishedShowcaseService);
router.get('/:slug/services', getPublishedCategoryServices);
router.get('/:slug', getPublishedCategoryLandingPage);

router.use('/admin', authMiddleware, roleMiddleware('admin'));
router.get('/admin/all', listAdminCategoryLandingPages);
router.post('/admin', createCategoryLandingPage);
router.put('/admin/:categoryId', updateCategoryLandingPage);
router.post('/admin/:categoryId/services', createShowcaseService);
router.put('/admin/services/:serviceId', updateShowcaseService);
router.delete('/admin/services/:serviceId', deleteShowcaseService);

router.get('/admin/media/:mediaId', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.mediaId)) {
    return res.status(400).json({ success: false, message: 'Invalid category image id.' });
  }
  const media = await ShowcaseMedia.findOne({ gridFsId: req.params.mediaId }).lean();
  if (!media) return res.status(404).json({ success: false, message: 'Category image not found.' });
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'showcaseMedia' });
  const stream = bucket.openDownloadStream(new mongoose.Types.ObjectId(req.params.mediaId));
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  res.status(200).json({
    success: true,
    url: `data:${media.mimeType};base64,${Buffer.concat(chunks).toString('base64')}`,
  });
}));

router.post('/admin/media', upload.single('image'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'Choose an image to upload.' });
  if (!['hero', 'service'].includes(req.body.purpose)) {
    return res.status(400).json({ success: false, message: 'Image purpose must be hero or service.' });
  }
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'showcaseMedia' });
  const stream = bucket.openUploadStream(req.file.originalname, {
    contentType: req.file.mimetype,
    metadata: { purpose: req.body.purpose, uploadedBy: req.user.id },
  });
  await new Promise((resolve, reject) => {
    stream.once('error', reject);
    stream.once('finish', resolve);
    Readable.from(req.file.buffer).pipe(stream);
  });
  try {
    await ShowcaseMedia.create({
      gridFsId: stream.id,
      purpose: req.body.purpose,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });
  } catch (error) {
    await bucket.delete(stream.id).catch(() => {});
    throw error;
  }
  res.status(201).json({
    success: true,
    url: `/api/category-landings/media/${stream.id}`,
  });
}));

export default router;
