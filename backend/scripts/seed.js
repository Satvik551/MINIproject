const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectDB, disconnectDB } = require('../config/db');
const { seedDatabase } = require('../services/seedService');

async function main() {
  try {
    await connectDB();
    const summary = await seedDatabase();
    console.log('Seed completed successfully (idempotent upsert):');
    console.log(JSON.stringify(summary, null, 2));
    await disconnectDB();
    process.exit(0);
  } catch (error) {
    console.error(`Seed failed: ${error.message}`);
    await disconnectDB().catch(() => {});
    process.exit(1);
  }
}

main();
