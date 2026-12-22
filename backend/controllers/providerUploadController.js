import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/errorHandler.js';

const findUpload = async (id) => {
  if (!mongoose.isValidObjectId(id) || !mongoose.connection.db) return null;
  const bucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'providerUploads' });
  const [file] = await bucket.find({ _id: new mongoose.Types.ObjectId(id) }).toArray();
  return file ? { bucket, file } : null;
};

const streamUpload = (res, next, bucket, file) => {
  res.setHeader('Content-Type', file.contentType || 'application/octet-stream');
  res.setHeader('Content-Disposition', 'inline; filename=\"provider-upload\"');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  bucket.openDownloadStream(file._id).on('error', next).pipe(res);
};

export const getOwnProviderUpload = asyncHandler(async (req, res) => {
  const upload = await findUpload(req.params.id);
  if (!upload) return res.status(404).json({ success: false, message: 'Provider upload not found.' });
  if (upload.file.metadata?.ownerId !== String(req.user.id)) {
    return res.status(404).json({ success: false, message: 'Provider upload not found.' });
  }
  return streamUpload(res, (error) => {
    console.error('Provider upload stream failed.', error);
    if (!res.headersSent) res.status(500).end();
    else res.destroy(error);
  }, upload.bucket, upload.file);
});

export const getAdminProviderUpload = asyncHandler(async (req, res) => {
  const upload = await findUpload(req.params.id);
  if (!upload) return res.status(404).json({ success: false, message: 'Provider upload not found.' });
  return streamUpload(res, (error) => {
    console.error('Admin provider upload stream failed.', error);
    if (!res.headersSent) res.status(500).end();
    else res.destroy(error);
  }, upload.bucket, upload.file);
});
