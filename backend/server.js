const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const { connectDB, getConnectionStatus, redactUriCredentials } = require('./config/db');
const { ensureCollectionsAndIndexes } = require('./models');

const authRoutes = require('./routes/authRoutes');
const resourceRoutes = require('./routes/resourceRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const academicRoutes = require('./routes/academicRoutes');
const engineRoutes = require('./routes/engineRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { deliverPendingBookingEmails } = require('./services/bookingService');

const app = express();

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  const dbStatus = getConnectionStatus();
  res.json({
    service: 'RoomSync Backend',
    status: dbStatus.readyState === 1 ? 'OK' : 'DEGRADED',
    database: dbStatus
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/resources', resourceRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/engines', engineRoutes);
app.use('/api/admin', adminRoutes);

// Serve built frontend bundle when available (never exposes backend .env or credentials)
const frontendDistDir = path.resolve(__dirname, '../frontend/dist');
if (fs.existsSync(path.join(frontendDistDir, 'index.html'))) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    return res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((err, _req, res, _next) => {
  const statusCode = err.statusCode || 500;
  const safeMessage = redactUriCredentials(err.message || 'Internal server error');
  res.status(statusCode).json({
    error: safeMessage,
    ...(err.details ? { details: err.details } : {})
  });
});

async function startServer() {
  const port = Number(process.env.PORT) || 5000;
  try {
    await connectDB();
    await ensureCollectionsAndIndexes();
    deliverPendingBookingEmails().catch((error) => {
      console.error(`RoomSync pending email delivery failed: ${error.message}`);
    });

    const server = app.listen(port, () => {
      console.log(`Backend running on port ${port}.`);
    });
    return server;
  } catch (error) {
    console.error(`Backend startup aborted: ${redactUriCredentials(error.message)}`);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
