import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import connectDB from '../config/database.js';

const DATABASE_NAME = 'onecallservice=Cluster0';

test('connects using the intended database name and logs the connected database', async () => {
  const originalUri = process.env.MONGODB_URI;
  const cache = global.mongoose;
  const originalConnection = cache.conn;
  const originalPromise = cache.promise;
  const originalConnect = mongoose.connect;
  const originalLog = console.log;
  const uri = 'mongodb://localhost:27017/test';
  const logMessages = [];
  let connectionOptions;

  process.env.MONGODB_URI = uri;
  cache.conn = null;
  cache.promise = null;
  mongoose.connect = async (_uri, options) => {
    connectionOptions = options;
    return { connection: { name: DATABASE_NAME, host: 'cluster0-shard-00-00.mongodb.net' } };
  };
  console.log = (...args) => logMessages.push(args.join(' '));

  try {
    const connection = await connectDB();

    assert.equal(connection.connection.name, DATABASE_NAME);
    assert.deepEqual(connectionOptions, { dbName: DATABASE_NAME });
    assert.ok(logMessages.includes(`Database: ${DATABASE_NAME}`));
    assert.ok(logMessages.includes('MongoDB host/cluster: cluster0-shard-00-00.mongodb.net'));
  } finally {
    mongoose.connect = originalConnect;
    console.log = originalLog;
    cache.conn = originalConnection;
    cache.promise = originalPromise;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
  }
});

test('connection failure logs identifiers but never logs the MongoDB URI', async () => {
  const originalUri = process.env.MONGODB_URI;
  const cache = global.mongoose;
  const originalConnection = cache.conn;
  const originalPromise = cache.promise;
  const originalConnect = mongoose.connect;
  const originalError = console.error;
  const uri = 'mongodb://user:private-password@atlas.example.test/test';
  const logMessages = [];

  process.env.MONGODB_URI = uri;
  cache.conn = null;
  cache.promise = null;
  mongoose.connect = async () => {
    const error = new Error(uri);
    error.name = 'MongoServerSelectionError';
    error.code = 'ECONNREFUSED';
    throw error;
  };
  console.error = (...args) => logMessages.push(args.join(' '));

  try {
    await assert.rejects(connectDB());
    assert.ok(logMessages.some((message) => message.includes('MongoServerSelectionError')));
    assert.ok(logMessages.some((message) => message.includes('ECONNREFUSED')));
    assert.doesNotMatch(logMessages.join('\n'), /private-password|mongodb:\/\//);
  } finally {
    mongoose.connect = originalConnect;
    console.error = originalError;
    cache.conn = originalConnection;
    cache.promise = originalPromise;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
  }
});
