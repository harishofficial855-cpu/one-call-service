import dns from 'node:dns';
import mongoose from 'mongoose';

const DATABASE_NAME = 'onecallservice=Cluster0';

let cached = global.mongoose || { conn: null, promise: null };
global.mongoose = cached;

const connectDB = async () => {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    const dnsServers = process.env.MONGODB_DNS_SERVERS
      ?.split(',')
      .map((server) => server.trim())
      .filter(Boolean);
    if (dnsServers?.length) dns.setServers(dnsServers);

    cached.promise = mongoose.connect(process.env.MONGODB_URI, { dbName: DATABASE_NAME }).then((m) => {
      console.log(`✓ MongoDB connected successfully`);
      console.log(`Database: ${m.connection.name}`);
      return m;
    });
  }

  try {
    cached.conn = await cached.promise;
  } catch (error) {
    cached.promise = null;
    console.error('✗ MongoDB connection failed:', error.message);
    throw error;
  }

  return cached.conn;
};

export default connectDB;
