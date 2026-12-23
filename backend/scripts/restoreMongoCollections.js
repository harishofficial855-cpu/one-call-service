import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { EJSON } from 'bson';
import { verifyMongoBackup } from './verifyMongoBackup.js';

const PRODUCTION_DATABASE_NAME = 'onecallservice=Cluster0';

export const assertDisposableRestoreTarget = ({
  targetUri,
  targetDatabaseName,
  allowDisposableRestore,
  sourceUri,
  sourceDatabaseName,
}) => {
  if (allowDisposableRestore !== 'true') {
    throw new Error('Set ALLOW_DISPOSABLE_RESTORE=true to restore into a disposable database.');
  }
  if (!targetUri?.trim()) throw new Error('DISPOSABLE_RESTORE_MONGODB_URI is required.');
  if (!targetDatabaseName?.trim()) throw new Error('DISPOSABLE_RESTORE_DATABASE_NAME is required.');
  if (targetDatabaseName === PRODUCTION_DATABASE_NAME ||
      targetDatabaseName === sourceDatabaseName ||
      targetUri === sourceUri ||
      targetUri === process.env.MONGODB_URI ||
      /cluster0|bjx68of|mongodb\.net/i.test(targetUri)) {
    throw new Error('Production URI or production database name cannot be used for restore.');
  }
  if (!/^(disposable-|restore-test-)/.test(targetDatabaseName)) {
    throw new Error('Disposable database name must start with disposable- or restore-test-.');
  }
};

export const restoreMongoBackup = async ({
  backupDir,
  targetUri,
  targetDatabaseName,
  allowDisposableRestore,
  sourceUri,
  sourceDatabaseName,
}) => {
  const verification = verifyMongoBackup(backupDir);
  assertDisposableRestoreTarget({
    targetUri,
    targetDatabaseName,
    allowDisposableRestore,
    sourceUri,
    sourceDatabaseName,
  });

  await mongoose.connect(targetUri, { dbName: targetDatabaseName });
  try {
    const db = mongoose.connection.db;
    const existingCollections = await db.listCollections({}, { nameOnly: true }).toArray();
    if (existingCollections.length > 0) {
      throw new Error('Disposable target database is not empty.');
    }

    const restored = [];
    for (const entry of verification.metadata.collections) {
      const filePath = path.join(backupDir, `${entry.name}.json`);
      const docs = EJSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (!Array.isArray(docs)) throw new Error(`Invalid restore data: ${entry.name}`);
      if (docs.length > 0) {
        await db.collection(entry.name).insertMany(docs, { ordered: true });
      }
      restored.push({ name: entry.name, documentCount: docs.length });
    }
    return { restored };
  } finally {
    await mongoose.disconnect();
  }
};

const runRestore = async () => {
  const backupDir = process.argv[2];
  const result = await restoreMongoBackup({
    backupDir,
    targetUri: process.env.DISPOSABLE_RESTORE_MONGODB_URI,
    targetDatabaseName: process.env.DISPOSABLE_RESTORE_DATABASE_NAME,
    allowDisposableRestore: process.env.ALLOW_DISPOSABLE_RESTORE,
    sourceUri: process.env.MONGODB_URI,
    sourceDatabaseName: 'onecallservice=Cluster0',
  });
  console.log(`Restored ${result.restored.length} collections.`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runRestore().catch(async (error) => {
    await mongoose.disconnect().catch(() => {});
    console.error('Restore blocked:', error?.message || 'Unknown error');
    process.exit(1);
  });
}
