import mongoose from 'mongoose';

export class ProviderUploadValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProviderUploadValidationError';
    this.statusCode = 400;
  }
}

const createBucket = (db) => new mongoose.mongo.GridFSBucket(db, { bucketName: 'providerUploads' });

const hasValidSignature = (file, kind) => {
  const { buffer, mimetype } = file;
  if (mimetype === 'image/jpeg') return buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mimetype === 'image/png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (mimetype === 'image/webp') return buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return kind !== 'profilePhoto' && mimetype === 'application/pdf' && buffer.toString('ascii', 0, 5) === '%PDF-';
};

export const storeProviderRegistrationUploads = async (files) => {
  const uploadedPhoto = files?.profilePhoto;
  const profilePhoto = Array.isArray(uploadedPhoto) ? uploadedPhoto[0] : uploadedPhoto;
  if (!profilePhoto) return { profilePhoto: '', documents: {} };
  if (profilePhoto.size > 1024 * 1024 || !hasValidSignature(profilePhoto, 'profilePhoto')) {
    throw new ProviderUploadValidationError('Upload a valid profile image smaller than 1 MB.');
  }
  return {
    profilePhoto: `data:${profilePhoto.mimetype};base64,${profilePhoto.buffer.toString('base64')}`,
    documents: {},
  };
};

export const deleteProviderRegistrationUploads = async (references, bucketFactory = createBucket) => {
  if (!mongoose.connection.db) throw new Error('MongoDB must be connected before deleting provider uploads.');
  const bucket = bucketFactory(mongoose.connection.db);
  const ids = [
    ...Object.values(references?.documents || {}),
  ].filter((id) => mongoose.isValidObjectId(id)).map((id) => new mongoose.Types.ObjectId(id));
  const results = await Promise.allSettled(ids.map((id) => bucket.delete(id)));
  const failures = results.filter((result) => result.status === 'rejected');
  if (failures.length) throw new AggregateError(failures.map((result) => result.reason), 'Provider uploads could not all be removed.');
};
