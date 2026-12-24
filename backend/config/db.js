const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let memoryServer = null;
let dbMode = 'external';

async function connectDatabase() {
  const isProd = process.env.NODE_ENV === 'production';
  const uri = process.env.MONGODB_URI || (isProd ? '' : 'mongodb://127.0.0.1:27017/mine_twin_db');

  if (isProd && !uri) {
    throw new Error('MONGODB_URI must be configured when NODE_ENV=production. Embedded fallback is disabled.');
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 2500,
    });
    dbMode = 'external';
    console.log(`[DB] Connected to external MongoDB at ${uri}`);
    return { mode: dbMode, uri };
  } catch (err) {
    if (isProd || process.env.ALLOW_EMBEDDED_MONGO === 'false') {
      throw err;
    }

    console.warn(`[DB] External MongoDB unreachable (${err.message}). Starting persistent embedded MongoDB...`);
    const dbPath = path.join(__dirname, '..', 'data', 'mongodb');
    fs.mkdirSync(dbPath, { recursive: true });

    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'mine_twin_db',
        dbPath,
        storageEngine: 'wiredTiger',
      },
    });

    const memUri = memoryServer.getUri('mine_twin_db');
    await mongoose.connect(memUri);
    dbMode = 'embedded-persistent';
    console.log(`[DB] Connected to persistent embedded MongoDB (WiredTiger at ${dbPath})`);
    return { mode: dbMode, uri: memUri };
  }
}

async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

function getDatabaseMode() {
  return dbMode;
}

module.exports = { connectDatabase, disconnectDatabase, getDatabaseMode };
