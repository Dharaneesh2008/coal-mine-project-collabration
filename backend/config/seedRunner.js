require('dotenv').config();
const { connectDatabase, disconnectDatabase } = require('./db');
const { seedDatabaseIfEmpty } = require('./seed');

(async () => {
  try {
    await connectDatabase();
    await seedDatabaseIfEmpty();
    await disconnectDatabase();
    process.exit(0);
  } catch (err) {
    console.error('Seed failed:', err);
    process.exit(1);
  }
})();
