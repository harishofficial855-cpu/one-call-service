import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { EJSON } from 'bson';

const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(backendDirectory, '..', '.env') });

export const createBackupName = (now = new Date()) =>
  `provider-backup-${now.toISOString().replace(/[:.]/g, '-')}`;

export const sha256File = (filePath) =>
  crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');

export const exportCollectionDocument = (document) =>
  EJSON.stringify(document, { relaxed: false });

export const buildMetadata = ({ databaseName, collections, providerUserCount, createdAt }) => ({
  format: 'mongodb-json-ejson',
  createdAt,
  databaseName,
  collectionCount: collections.length,
  providerUserCount,
  collections,
});

export const ensureBackupOutputDir = (parentDir, backupName) => {
  fs.mkdirSync(parentDir, { recursive: true });
  const finalDir = path.join(parentDir, backupName);
  if (fs.existsSync(finalDir)) throw new Error('Backup directory already exists.');
  fs.mkdirSync(finalDir);
  return finalDir;
};

export const backupMongoCollections = async ({
  sourceUri,
  databaseName,
  outputParentDir,
  now = new Date(),
}) => {
  if (!sourceUri?.trim()) throw new Error('BACKUP_SOURCE_MONGODB_URI is required.');
  if (!databaseName?.trim()) throw new Error('BACKUP_SOURCE_DATABASE_NAME is required.');
  if (!outputParentDir?.trim()) throw new Error('Backup output directory is required.');

  await mongoose.connect(sourceUri, { dbName: databaseName });
  try {
    const db = mongoose.connection.db;
    const names = await db.listCollections({}, { nameOnly: true }).toArray();
    const collections = [];

    const backupName = createBackupName(now);
    const backupDir = ensureBackupOutputDir(outputParentDir, backupName);

    for (const { name } of names) {
      if (name.startsWith('system.') || name.startsWith('fs.')) continue;
      const docs = await db.collection(name).find({}).toArray();
      fs.writeFileSync(
        path.join(backupDir, `${name}.json`),
        EJSON.stringify(docs, { relaxed: false, indent: 2 })
      );
      collections.push({ name, documentCount: docs.length });
    }

    const users = await db.collection('users').find({ role: 'provider' }).toArray();
    const providerUserCount = users.length;
    const metadata = buildMetadata({
      databaseName,
      collections,
      providerUserCount,
      createdAt: now.toISOString(),
    });
    fs.writeFileSync(path.join(backupDir, 'metadata.json'), JSON.stringify(metadata, null, 2));

    const checksumLines = fs.readdirSync(backupDir)
      .filter((name) => name.endsWith('.json'))
      .sort()
      .map((name) => `${sha256File(path.join(backupDir, name))}  ${name}`);
    fs.writeFileSync(path.join(backupDir, 'SHA256SUMS'), `${checksumLines.join('\n')}\n`);

    return { backupDir, backupName, metadata };
  } finally {
    await mongoose.disconnect();
  }
};

const run = async () => {
  const sourceUri = process.env.BACKUP_SOURCE_MONGODB_URI?.trim();
  const databaseName = process.env.BACKUP_SOURCE_DATABASE_NAME?.trim();
  if (!sourceUri) throw new Error('BACKUP_SOURCE_MONGODB_URI is required.');
  if (!databaseName) throw new Error('BACKUP_SOURCE_DATABASE_NAME is required.');

  const outputParentDir = process.env.BACKUP_OUTPUT_DIR?.trim()
    || path.resolve(backendDirectory, '..', '..', '..', 'one-call-service-backups');
  const result = await backupMongoCollections({
    sourceUri,
    databaseName,
    outputParentDir,
  });
  console.log(`Backup created: ${result.backupDir}`);
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch(async (error) => {
    await mongoose.disconnect().catch(() => {});
    console.error('Backup failed:', error?.name || 'BackupError');
    process.exit(1);
  });
}
