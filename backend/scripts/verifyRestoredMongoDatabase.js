import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { verifyMongoBackup } from './verifyMongoBackup.js';

export const verifyRestoredMongoDatabase = async ({
  backupDir,
  targetUri,
  targetDatabaseName,
  allowDisposableRestore,
  sourceUri,
  sourceDatabaseName,
}) => {
  const verification = verifyMongoBackup(backupDir);
  if (allowDisposableRestore !== 'true') {
    throw new Error('Set ALLOW_DISPOSABLE_RESTORE=true for restore verification.');
  }
  if (!targetUri?.trim() || !targetDatabaseName?.trim()) {
    throw new Error('Disposable URI and database name are required.');
  }
  if (targetDatabaseName === 'onecallservice=Cluster0' ||
      targetDatabaseName === sourceDatabaseName ||
      targetUri === sourceUri ||
      targetUri === process.env.MONGODB_URI ||
      !/^(disposable-|restore-test-)/.test(targetDatabaseName)) {
    throw new Error('Production or non-disposable restore target rejected.');
  }

  await mongoose.connect(targetUri, { dbName: targetDatabaseName });
  try {
    const db = mongoose.connection.db;
    const counts = [];
    for (const entry of verification.metadata.collections) {
      const count = await db.collection(entry.name).countDocuments({});
      if (count !== entry.documentCount) {
        throw new Error(`Restored count mismatch: ${entry.name}`);
      }
      counts.push({ name: entry.name, documentCount: count });
    }
    return { valid: true, counts };
  } finally {
    await mongoose.disconnect();
  }
};

const runVerification = async () => {
  const backupDir = process.argv[2];
  const result = await verifyRestoredMongoDatabase({
    backupDir,
    targetUri: process.env.DISPOSABLE_RESTORE_MONGODB_URI,
    targetDatabaseName: process.env.DISPOSABLE_RESTORE_DATABASE_NAME,
    allowDisposableRestore: process.env.ALLOW_DISPOSABLE_RESTORE,
    sourceUri: process.env.MONGODB_URI,
    sourceDatabaseName: 'onecallservice=Cluster0',
  });
  console.log(`Restored database valid: ${result.counts.length} collections`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runVerification().catch(async (error) => {
    await mongoose.disconnect().catch(() => {});
    console.error('Restore verification failed:', error?.message || 'Unknown error');
    process.exit(1);
  });
}
