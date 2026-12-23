import test from 'node:test';
import assert from 'node:assert/strict';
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

test('profile photo upload is optional for provider registration', async () => {
  const references = await storeProviderRegistrationUploads({});
  assert.deepEqual(references, { profilePhoto: '', documents: {} });
});

test('stores an optional valid profile photo without retaining identity documents', async () => {
  const photo = createFile('profile.png', 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const references = await storeProviderRegistrationUploads({
    profilePhoto: photo,
  });

  assert.match(references.profilePhoto, /^data:image\/png;base64,/);
  assert.deepEqual(references.documents, {});
});

test('rejects a spoofed profile image', async () => {
  await assert.rejects(
    storeProviderRegistrationUploads({
      profilePhoto: createFile('profile.png', 'image/png', 'not a png'),
    }),
    ProviderUploadValidationError
  );
});
