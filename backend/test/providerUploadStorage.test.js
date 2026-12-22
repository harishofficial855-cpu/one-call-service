import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { Writable } from 'node:stream';
import {
  ProviderUploadValidationError,
  storeProviderRegistrationUploads,
} from '../services/providerUploadStorage.js';

const createFile = (name, mimetype, content) => ({
  originalname: name,
  mimetype,
  buffer: Buffer.from(content),
  size: Buffer.byteLength(content),
});

const fakeBucketFactory = (state) => () => ({
  openUploadStream(filename, options) {
    const stream = new Writable({
      write(chunk, encoding, callback) { callback(); },
    });
    stream.id = new mongoose.Types.ObjectId();
    state.files.push({ id: stream.id, filename, options });
    return stream;
  },
  async delete(id) {
    state.deleted.push(String(id));
  },
});

test('stores profile photo and required identity document in their intended formats', async (t) => {
  const previousDb = mongoose.connection.db;
  t.after(() => { mongoose.connection.db = previousDb; });
  mongoose.connection.db = {};
  const state = { files: [], deleted: [] };
  const identity = createFile('identity.pdf', 'application/pdf', '%PDF-identity');
  const references = await storeProviderRegistrationUploads({
    profilePhoto: [createFile('profile.png', 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
    identityDocument: [identity],
  }, 'provider-user', fakeBucketFactory(state));

  assert.match(references.profilePhoto, /^data:image\/png;base64,/);
  assert.equal(references.documents.identity, String(state.files[0].id));
  assert.equal(state.files.length, 1);
  assert.equal(state.files[0].options.metadata.ownerId, 'provider-user');
  assert.equal(state.files[0].options.metadata.kind, 'identity');
  assert.deepEqual(state.deleted, []);
});

test('rejects spoofed uploaded documents and cleans earlier stored files', async (t) => {
  const previousDb = mongoose.connection.db;
  t.after(() => { mongoose.connection.db = previousDb; });
  mongoose.connection.db = {};
  const state = { files: [], deleted: [] };
  await assert.rejects(
    storeProviderRegistrationUploads({
      profilePhoto: [createFile('profile.png', 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
      identityDocument: [createFile('identity.pdf', 'application/pdf', '%PDF-identity')],
      panDocument: [createFile('spoof.pdf', 'application/pdf', 'not a pdf')],
    }, 'provider-user', fakeBucketFactory(state)),
    ProviderUploadValidationError
  );
  assert.equal(state.files.length, 1);
  assert.deepEqual(state.deleted, [String(state.files[0].id)]);
});
