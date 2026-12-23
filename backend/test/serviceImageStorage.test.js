import test from 'node:test';
import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import mongoose from 'mongoose';
import ContentMedia from '../models/ContentMedia.js';
import Service from '../models/Service.js';
import ServiceAdminAudit from '../models/ServiceAdminAudit.js';
import User from '../models/User.js';
import { isValidServiceImageFile, removeServiceImage, uploadServiceImage } from '../services/serviceImageStorage.js';

const pngBuffer = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const imageFile = (buffer = pngBuffer, mimetype = 'image/png') => ({
  buffer,
  mimetype,
  originalname: 'service.png',
  size: buffer.length,
});

test('service image signatures accept supported images and reject spoofed content', () => {
  assert.equal(isValidServiceImageFile(imageFile()), true);
  assert.equal(isValidServiceImageFile(imageFile(Buffer.from('not an image'))), false);
  assert.equal(isValidServiceImageFile(imageFile(pngBuffer, 'image/gif')), false);
});

test('service image replacement updates the matching service and removes only its previous image', async (t) => {
  const originals = [
    [Service, 'findOne', Service.findOne],
    [User, 'findById', User.findById],
    [ContentMedia, 'create', ContentMedia.create],
    [ContentMedia, 'findOne', ContentMedia.findOne],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const userId = new mongoose.Types.ObjectId();
  const serviceId = new mongoose.Types.ObjectId();
  const previousMediaId = new mongoose.Types.ObjectId();
  const oldMedia = { deleted: false, async deleteOne() { this.deleted = true; } };
  const service = {
    _id: serviceId,
    createdBy: userId,
    image: `/api/media/file/${previousMediaId}`,
    approvalStatus: 'Approved',
    isActive: true,
    async save() {},
  };
  const deletedFiles = [];
  const savedMedia = [];
  let uploadedId;
  const bucket = {
    openUploadStream() {
      uploadedId = new mongoose.Types.ObjectId();
      return Object.assign(new Writable({ write(_chunk, _encoding, callback) { callback(); } }), { id: uploadedId });
    },
    async delete(id) { deletedFiles.push(String(id)); },
  };
  Service.findOne = async (filter) => {
    assert.equal(String(filter._id), String(serviceId));
    assert.equal(String(filter.createdBy), String(userId));
    return service;
  };
  User.findById = () => ({
    select: async () => ({ role: 'provider', isActive: true, approvalStatus: 'Approved' }),
  });
  ContentMedia.create = async (document) => {
    savedMedia.push(document);
    return { ...document, _id: new mongoose.Types.ObjectId() };
  };
  ContentMedia.findOne = async (filter) => {
    assert.equal(String(filter.gridFsId), String(previousMediaId));
    assert.equal(String(filter.serviceId), String(serviceId));
    return oldMedia;
  };

  const result = await uploadServiceImage({
    file: imageFile(),
    serviceId: String(serviceId),
    userId: String(userId),
    providerUpload: true,
    db: {},
    bucketFactory: () => bucket,
  });

  assert.equal(result.statusCode, 201);
  assert.equal(service.image, `/api/media/file/${uploadedId}`);
  assert.equal(result.url, service.image);
  assert.equal(service.approvalStatus, 'Pending');
  assert.equal(service.isActive, false);
  assert.equal(savedMedia[0].serviceId, serviceId);
  assert.equal(savedMedia[0].mimeType, 'image/png');
  assert.equal(oldMedia.deleted, true);
  assert.deepEqual(deletedFiles, [String(previousMediaId)]);
});

test('admin service image uploads record the image change in the service audit', async (t) => {
  const originals = [
    [Service, 'findOne', Service.findOne],
    [ContentMedia, 'create', ContentMedia.create],
    [ServiceAdminAudit, 'create', ServiceAdminAudit.create],
  ];
  t.after(() => originals.forEach(([model, name, original]) => { model[name] = original; }));

  const serviceId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId().toString();
  const service = {
    _id: serviceId,
    name: 'Electrical repair',
    category: 'Electrical Services',
    basePrice: 500,
    image: '',
    approvalStatus: 'Approved',
    isActive: true,
    async save() {},
  };
  let audit;
  Service.findOne = async () => service;
  ContentMedia.create = async (document) => ({ ...document });
  ServiceAdminAudit.create = async (document) => { audit = document; };
  const bucket = {
    openUploadStream() {
      const uploadStream = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
      uploadStream.id = new mongoose.Types.ObjectId();
      return uploadStream;
    },
    async delete() {},
  };

  await uploadServiceImage({
    file: imageFile(),
    serviceId: String(serviceId),
    userId: adminId,
    adminId,
    providerUpload: false,
    db: {},
    bucketFactory: () => bucket,
  });

  assert.equal(audit.adminId, adminId);
  assert.equal(audit.action, 'updated');
  assert.equal(audit.before.image, '');
  assert.equal(audit.after.image, service.image);
  assert.equal(audit.after.name, service.name);
});

test('service image removal clears only its URL and preserves admin approval state', async (t) => {
  const originalFindOne = ContentMedia.findOne;
  t.after(() => { ContentMedia.findOne = originalFindOne; });
  const serviceId = new mongoose.Types.ObjectId();
  const mediaId = new mongoose.Types.ObjectId();
  const service = {
    _id: serviceId,
    image: `/api/media/file/${mediaId}`,
    approvalStatus: 'Approved',
    isActive: true,
    async save() {},
  };
  const deletedFiles = [];
  const media = { deleted: false, async deleteOne() { this.deleted = true; } };
  ContentMedia.findOne = async () => media;
  const result = await removeServiceImage({
    service,
    providerUpload: false,
    db: {},
    bucketFactory: () => ({ async delete(id) { deletedFiles.push(String(id)); } }),
  });
  assert.equal(result.service.image, '');
  assert.equal(result.service.approvalStatus, 'Approved');
  assert.equal(result.service.isActive, true);
  assert.equal(media.deleted, true);
  assert.deepEqual(deletedFiles, [String(mediaId)]);
});

test('oversized images are rejected before storage writes', async () => {
  const originalFindOne = Service.findOne;
  let serviceLookupCount = 0;
  Service.findOne = async () => { serviceLookupCount += 1; return null; };
  try {
    const result = await uploadServiceImage({
      file: { ...imageFile(), size: 5 * 1024 * 1024 + 1 },
      serviceId: new mongoose.Types.ObjectId().toString(),
      userId: new mongoose.Types.ObjectId().toString(),
      providerUpload: false,
      db: {},
      bucketFactory: () => { throw new Error('Storage must not be used.'); },
    });
    assert.equal(result.statusCode, 413);
    assert.equal(serviceLookupCount, 0);
  } finally {
    Service.findOne = originalFindOne;
  }
});
