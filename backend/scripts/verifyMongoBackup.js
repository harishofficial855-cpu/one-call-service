import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { EJSON } from 'bson';

export const sha256File = (filePath) =>
  crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');

export const verifyMongoBackup = (backupDir) => {
  if (!backupDir?.trim() || !fs.existsSync(backupDir)) {
    throw new Error('Backup directory not found.');
  }

  const checksumPath = path.join(backupDir, 'SHA256SUMS');
  const metadataPath = path.join(backupDir, 'metadata.json');
  if (!fs.existsSync(checksumPath)) throw new Error('SHA256SUMS manifest is missing.');
  if (!fs.existsSync(metadataPath)) throw new Error('metadata.json is missing.');

  const manifest = fs.readFileSync(checksumPath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
      if (!match) throw new Error('SHA256SUMS contains an invalid entry.');
      return { hash: match[1], name: match[2] };
    });

  const listedNames = new Set(manifest.map((entry) => entry.name));
  for (const entry of manifest) {
    const filePath = path.join(backupDir, entry.name);
    if (!fs.existsSync(filePath)) throw new Error(`Missing backup file: ${entry.name}`);
    if (sha256File(filePath) !== entry.hash) {
      throw new Error(`Checksum mismatch: ${entry.name}`);
    }
  }

  const jsonFiles = fs.readdirSync(backupDir)
    .filter((name) => name.endsWith('.json'))
    .sort();
  for (const name of jsonFiles) {
    if (!listedNames.has(name)) throw new Error(`Unmanifested backup file: ${name}`);
  }

  const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  const collectionCounts = [];
  for (const entry of metadata.collections || []) {
    const filePath = path.join(backupDir, `${entry.name}.json`);
    if (!fs.existsSync(filePath)) throw new Error(`Missing collection: ${entry.name}`);
    const parsed = EJSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error(`Collection is not a JSON array: ${entry.name}`);
    if (parsed.length !== entry.documentCount) {
      throw new Error(`Record count mismatch: ${entry.name}`);
    }
    collectionCounts.push({ name: entry.name, documentCount: parsed.length });
  }

  return {
    valid: true,
    metadata,
    collectionCounts,
  };
};

const backupDir = process.argv[2];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const result = verifyMongoBackup(backupDir);
    console.log(`Backup valid: ${result.collectionCounts.length} collections`);
  } catch (error) {
    console.error('Backup verification failed:', error?.message || 'Unknown error');
    process.exit(1);
  }
}
