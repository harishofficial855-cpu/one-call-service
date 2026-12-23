import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import ContentMedia from '../models/ContentMedia.js';
import Service from '../models/Service.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';
import User from '../models/User.js';

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MANAGED_IMAGE_PATH = /^\/api\/media\/file\/([a-f\d]{24})$/i;

const createBucket = (db) => new mongoose.mongo.GridFSBucket(db, { bucketName: 'contentMedia' });
const IMAGE_REVIEW_FIELDS = ['image', 'approvalStatus', 'reviewedByAdminId', 'reviewedAt', 'rejectionReason', 'isActive'];

const serviceSnapshot = (service) => Object.fromEntries(
  ['name', 'category', 'description', 'basePrice', ...IMAGE_REVIEW_FIELDS]
    .filter((field) => service[field] !== undefined)
    .map((field) => [field, service[field]])
);

const saveImageChange = async ({ service, previousState, beforeSnapshot, adminId }) => {
  let saved = false;
  try {
    await service.save();
    saved = true;
    if (adminId) {
      await ServiceAdminAudit.create({
        eventId: crypto.randomUUID(),
        serviceId: service._id,
        adminId: String(adminId),
        action: 'updated',
        reason: 'Service image changed.',
        before: beforeSnapshot,
        after: serviceSnapshot(service),
      });
    }
  } catch (error) {
    if (saved) {
      Object.assign(service, previousState);
      try {
        await service.save();
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], 'Service image update failed and could not be rolled back.');
      }
    }
    throw error;
  }
};

export const isValidServiceImageFile = (file) => {
  if (!file || !IMAGE_TYPES.has(file.mimetype)) return false;
  const { buffer, mimetype } = file;
  if (mimetype === 'image/jpeg') {
    return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
};

const removeStoredImage = async ({ image, serviceId, bucket }) => {
  const mediaId = MANAGED_IMAGE_PATH.exec(image || '')?.[1];
  if (!mediaId) return;
  const media = await ContentMedia.findOne({
    gridFsId: mediaId,
    serviceId,
    kind: 'service-image',
  });
  if (!media) return;
  await bucket.delete(new mongoose.Types.ObjectId(mediaId));
  await media.deleteOne();
};

const cleanupPreviousImage = async ({ image, serviceId, bucket }) => {
  try {
    await removeStoredImage({ image, serviceId, bucket });
    return '';
  } catch (error) {
    console.error('Previous service image cleanup failed.', error);
    return 'The new image was saved, but the previous image could not be removed.';
  }
};

export const uploadServiceImage = async ({
  file,
  serviceId,
  userId,
  adminId,
  providerUpload,
  db = mongoose.connection.db,
  bucketFactory = createBucket,
}) => {
  if (!mongoose.isValidObjectId(serviceId)) {
    return { statusCode: 400, message: 'Invalid service id.' };
  }
  if (!file) return { statusCode: 400, message: 'Choose a service image to upload.' };
  if (file.size > 5 * 1024 * 1024) {
    return { statusCode: 413, message: 'Service images must be 5 MB or smaller.' };
  }
  if (!isValidServiceImageFile(file)) {
    return { statusCode: 400, message: 'Upload a valid JPG, PNG, or WebP service image.' };
  }
  if (!db) throw new Error('MongoDB must be connected before uploading service images.');

  const serviceFilter = {
    _id: serviceId,
    isDeleted: { $ne: true },
    archivedAt: null,
    deletedAt: null,
  };
  if (providerUpload) serviceFilter.createdBy = userId;
  const service = await Service.findOne(serviceFilter);
  if (!service) return { statusCode: 404, message: 'Service not found for this account.' };

  if (providerUpload) {
    const user = await User.findById(userId).select('role approvalStatus isActive');
    if (!user || user.role !== 'provider' || user.isActive === false || user.approvalStatus === 'Rejected') {
      return { statusCode: 403, message: 'An active provider account is required to manage service images.' };
    }
  }

  const bucket = bucketFactory(db);
  const uploadStream = bucket.openUploadStream(file.originalname, {
    contentType: file.mimetype,
    metadata: { kind: 'service-image', uploadedBy: userId },
  });
  await new Promise((resolve, reject) => {
    uploadStream.once('error', reject);
    uploadStream.once('finish', resolve);
    Readable.from(file.buffer).pipe(uploadStream);
  });

  const previousImage = service.image || '';
  const beforeSnapshot = serviceSnapshot(service);
  const previousState = Object.fromEntries(
    IMAGE_REVIEW_FIELDS.map((field) => [field, service[field]])
  );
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
    await saveImageChange({
      service,
      previousState,
      beforeSnapshot,
      adminId: providerUpload ? null : adminId,
    });
  } catch (error) {
    if (media) await media.deleteOne();
    await bucket.delete(uploadStream.id);
    throw error;
  }

  const cleanupWarning = previousImage
    ? await cleanupPreviousImage({ image: previousImage, serviceId: service._id, bucket })
    : '';
  return {
    statusCode: 201,
    media,
    service,
    url: service.image,
    cleanupWarning,
  };
};

export const removeServiceImage = async ({
  service,
  adminId,
  providerUpload,
  db = mongoose.connection.db,
  bucketFactory = createBucket,
}) => {
  const previousImage = service.image || '';
  const beforeSnapshot = serviceSnapshot(service);
  const previousState = Object.fromEntries(
    IMAGE_REVIEW_FIELDS.map((field) => [field, service[field]])
  );
  service.image = '';
  if (providerUpload) {
    service.approvalStatus = 'Pending';
    service.reviewedByAdminId = null;
    service.reviewedAt = null;
    service.rejectionReason = '';
    service.isActive = false;
  }
  await saveImageChange({
    service,
    previousState,
    beforeSnapshot,
    adminId: providerUpload ? null : adminId,
  });

  let cleanupWarning = '';
  if (previousImage && db) {
    cleanupWarning = await cleanupPreviousImage({
      image: previousImage,
      serviceId: service._id,
      bucket: bucketFactory(db),
    });
  }
  return { service, cleanupWarning };
};
