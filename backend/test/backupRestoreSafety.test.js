import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ObjectId, EJSON } from 'bson';
import {
  sha256File,
  verifyMongoBackup,
} from '../scripts/verifyMongoBackup.js';
import {
  assertDisposableRestoreTarget,
} from '../scripts/restoreMongoCollections.js';
import {
  ensureProviderVerificationIndexes,
} from '../scripts/ensureProviderVerificationIndexes.js';

test('EJSON preserves ObjectId and Date values', () => {
  const original = {
    _id: new ObjectId('507f1f77bcf86cd799439011'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };
  const encoded = EJSON.stringify([original], { relaxed: false });
  const restored = EJSON.parse(encoded);
  assert.equal(restored[0]._id.toString(), original._id.toString());
  assert.equal(restored[0].createdAt.toISOString(), original.createdAt.toISOString());
});

test('backup verification detects checksum mismatch', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-call-backup-'));
  fs.writeFileSync(path.join(dir, 'users.json'), EJSON.stringify([], { relaxed: false }));
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({
    format: 'mongodb-json-ejson',
    collections: [{ name: 'users', documentCount: 0 }],
  }));
  const hash = sha256File(path.join(dir, 'users.json'));
  fs.writeFileSync(path.join(dir, 'SHA256SUMS'), `${'0'.repeat(64)}  users.json\n${hash}  metadata.json\n`);
  assert.throws(
    () => verifyMongoBackup(dir),
    /Checksum mismatch/
  );
});

test('backup verification rejects metadata count mismatch', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-call-backup-'));
  fs.writeFileSync(path.join(dir, 'users.json'), EJSON.stringify([{}], { relaxed: false }));
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({
    format: 'mongodb-json-ejson',
    collections: [{ name: 'users', documentCount: 0 }],
  }));
  const usersHash = sha256File(path.join(dir, 'users.json'));
  const metadataHash = sha256File(path.join(dir, 'metadata.json'));
  fs.writeFileSync(path.join(dir, 'SHA256SUMS'), `${usersHash}  users.json\n${metadataHash}  metadata.json\n`);
  assert.throws(
    () => verifyMongoBackup(dir),
    /Record count mismatch/
  );
});

test('production URI and database are rejected for restore', () => {
  assert.throws(
    () => assertDisposableRestoreTarget({
      targetUri: 'mongodb://production.example',
      targetDatabaseName: 'onecallservice=Cluster0',
      allowDisposableRestore: 'true',
      sourceUri: 'mongodb://source.example',
      sourceDatabaseName: 'onecallservice=Cluster0',
    }),
    /Production/
  );
});

test('disposable restore requires explicit confirmation and safe database name', () => {
  assert.throws(
    () => assertDisposableRestoreTarget({
      targetUri: 'mongodb://localhost:27017',
      targetDatabaseName: 'onecallservice=Cluster0',
      allowDisposableRestore: 'true',
      sourceUri: 'mongodb://source.example',
      sourceDatabaseName: 'onecallservice=Cluster0',
    }),
    /Production/
  );
  assert.throws(
    () => assertDisposableRestoreTarget({
      targetUri: 'mongodb://localhost:27017',
      targetDatabaseName: 'production-copy',
      allowDisposableRestore: 'true',
      sourceUri: 'mongodb://source.example',
      sourceDatabaseName: 'source',
    }),
    /disposable-|restore-test/
  );
  assert.throws(
    () => assertDisposableRestoreTarget({
      targetUri: 'mongodb://localhost:27017',
      targetDatabaseName: 'disposable-restore-test',
      allowDisposableRestore: 'false',
      sourceUri: 'mongodb://source.example',
      sourceDatabaseName: 'source',
    }),
    /ALLOW_DISPOSABLE_RESTORE/
  );
});

test('index migration helper rejects disconnected database', async () => {
  await assert.rejects(
    ensureProviderVerificationIndexes({ readyState: 0 }),
    /MongoDB connection/
  );
});
