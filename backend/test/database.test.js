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
    return { connection: { name: DATABASE_NAME } };
  };
  console.log = (...args) => logMessages.push(args.join(' '));

  try {
    const connection = await connectDB();

    assert.equal(connection.connection.name, DATABASE_NAME);
    assert.deepEqual(connectionOptions, { dbName: DATABASE_NAME });
    assert.ok(logMessages.includes(`Database: ${DATABASE_NAME}`));
  } finally {
    mongoose.connect = originalConnect;
    console.log = originalLog;
    cache.conn = originalConnection;
    cache.promise = originalPromise;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
  }
});
