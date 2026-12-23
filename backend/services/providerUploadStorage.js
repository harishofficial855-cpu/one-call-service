import mongoose from 'mongoose';
import { Readable } from 'node:stream';

const FILE_FIELDS = [
  ['identityDocument', 'identity'],
  ['panDocument', 'pan'],
  ['licenseDocument', 'license'],
];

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

const storeFile = (bucket, file, ownerId, kind) => new Promise((resolve, reject) => {
  const upload = bucket.openUploadStream(`provider-${kind}`, {
    contentType: file.mimetype,
    metadata: { ownerId: String(ownerId), kind },
  });
  upload.once('error', reject);
  upload.once('finish', () => resolve(String(upload.id)));
  Readable.from(file.buffer).pipe(upload);
});

export const storeProviderRegistrationUploads = async (files, ownerId, bucketFactory = createBucket) => {
  if (!mongoose.connection.db) throw new Error('MongoDB must be connected before storing provider uploads.');
  const bucket = bucketFactory(mongoose.connection.db);
  const storedIds = [];
  const profilePhoto = files?.profilePhoto?.[0];
  if (!profilePhoto || profilePhoto.size > 1024 * 1024 || !hasValidSignature(profilePhoto, 'profilePhoto')) {
    throw new ProviderUploadValidationError('Upload a valid profile image smaller than 1 MB.');
  }
  const references = {
    profilePhoto: `data:${profilePhoto.mimetype};base64,${profilePhoto.buffer.toString('base64')}`,
    documents: {},
  };

  try {
    for (const [field, kind] of FILE_FIELDS) {
      const file = files?.[field]?.[0];
      if (!file) continue;
      if (!hasValidSignature(file, kind)) {
        throw new ProviderUploadValidationError(`The uploaded ${kind === 'profilePhoto' ? 'profile image' : 'document'} is not a valid file.`);
      }
      const id = await storeFile(bucket, file, ownerId, kind);
      storedIds.push(new mongoose.Types.ObjectId(id));
      references.documents[kind] = id;
    }
    return references;
  } catch (error) {
    const cleanupResults = await Promise.allSettled(storedIds.map((id) => bucket.delete(id)));
    cleanupResults.forEach((result) => {
      if (result.status === 'rejected') {
        console.error('Provider upload cleanup failed after an incomplete registration.');
      }
    });
    throw error;
  }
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
