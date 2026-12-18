import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ProviderServiceVerification from '../models/ProviderServiceVerification.js';
import ProviderServiceVerificationAudit from '../models/ProviderServiceVerificationAudit.js';

const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(backendDirectory, '..', '.env') });

export const ensureProviderVerificationIndexes = async (connection = mongoose.connection) => {
  if (connection.readyState !== 1) {
    throw new Error('MongoDB connection is required before creating verification indexes.');
  }
  await ProviderServiceVerification.createIndexes();
  await ProviderServiceVerificationAudit.createIndexes();
};

const run = async () => {
  if (!process.env.MONGODB_URI) {
    console.error('MONGODB_URI is required.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGODB_URI, {
    dbName: 'onecallservice=Cluster0',
  });
  await ensureProviderVerificationIndexes();
  console.log('Provider verification indexes are ready.');
  await mongoose.disconnect();
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch(async (error) => {
    console.error('Verification index migration failed.', error?.name || 'MigrationError');
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
}
