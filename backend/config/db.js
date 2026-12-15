const dns = require('dns');
const mongoose = require('mongoose');

/**
 * Redacts credentials from any MongoDB connection URI found in strings or errors.
 */
function redactUriCredentials(text = '') {
  return String(text).replace(/(mongodb(?:\+srv)?:\/\/)([^@\s]+@)/gi, '$1***:***@');
}

/**
 * Validates that MONGODB_URI is configured with real Atlas details (no placeholders).
 */
function validateMongoEnv() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || 'roomsync';

  if (!uri || !uri.trim()) {
    throw new Error('MONGODB_URI is not set in environment variables.');
  }

  const trimmed = uri.trim();
  const hasPlaceholder =
    trimmed.includes('<username>') ||
    trimmed.includes('<password>') ||
    trimmed.includes('<existing-cluster-host>');

  if (hasPlaceholder) {
    throw new Error(
      'MONGODB_URI still contains placeholder values. Update backend/.env with your existing MongoDB Atlas cluster connection string.'
    );
  }

  if (!trimmed.startsWith('mongodb+srv://') && !trimmed.startsWith('mongodb://')) {
    throw new Error('MONGODB_URI must start with mongodb+srv:// or mongodb://.');
  }

  return { uri: trimmed, dbName };
}

/**
 * Connects to the existing MongoDB Atlas cluster using Mongoose and verifies database access.
 */
async function connectDB() {
  try {
    const { uri, dbName } = validateMongoEnv();

    if (mongoose.connection.readyState === 1) {
      return mongoose.connection;
    }

    mongoose.set('strictQuery', true);

    const connectOptions = {
      dbName,
      serverSelectionTimeoutMS: 12000,
      socketTimeoutMS: 45000,
      maxPoolSize: 10
    };

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        await mongoose.connect(uri, connectOptions);
        break;
      } catch (connectErr) {
        const msg = String(connectErr.message || '');
        const isSrvRefused =
          uri.startsWith('mongodb+srv://') &&
          (connectErr.code === 'ECONNREFUSED' || msg.includes('querySrv ECONNREFUSED'));
        const isTransientTls =
          msg.includes('tlsv1 alert internal error') ||
          msg.includes('SSL alert number 80') ||
          msg.includes('ECONNRESET');

        if (isSrvRefused) {
          dns.setServers(['8.8.8.8', '1.1.1.1']);
        }
        if ((isSrvRefused || isTransientTls) && attempt < maxAttempts) {
          await mongoose.disconnect().catch(() => {});
          await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
          continue;
        }
        throw connectErr;
      }
    }

    // Verify active database connectivity with ping
    await mongoose.connection.db.admin().ping();

    console.log('MongoDB Atlas connected successfully.');
    console.log(`Database: ${mongoose.connection.name}`);

    return mongoose.connection;
  } catch (error) {
    const safeMessage = redactUriCredentials(error.message);
    console.error(`MongoDB Atlas connection failed: ${safeMessage}`);
    throw new Error(safeMessage);
  }
}

async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

function getConnectionStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };
  return {
    readyState: mongoose.connection.readyState,
    status: states[mongoose.connection.readyState] || 'unknown',
    database: mongoose.connection.name || process.env.DB_NAME || 'roomsync'
  };
}

module.exports = {
  connectDB,
  disconnectDB,
  getConnectionStatus,
  redactUriCredentials
};
