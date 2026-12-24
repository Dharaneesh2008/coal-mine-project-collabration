require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { connectDatabase, getDatabaseMode } = require('./config/db');
const { seedDatabaseIfEmpty, ensureDigitalTwinSync } = require('./config/seed');
const { initSocket } = require('./sockets/socketManager');
const { initSimulator } = require('./simulator/sensorSimulator');
const { startHeartbeatWatchdog } = require('./services/hazardEngine');

const authRoutes = require('./routes/authRoutes');
const sensorRoutes = require('./routes/sensorRoutes');
const workerRoutes = require('./routes/workerRoutes');
const rfidRoutes = require('./routes/rfidRoutes');
const alertRoutes = require('./routes/alertRoutes');
const mineRoutes = require('./routes/mineRoutes');
const controlRoutes = require('./routes/controlRoutes');
const simulationRoutes = require('./routes/simulationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const deviceRoutes = require('./routes/deviceRoutes');
const digitalTwinRoutes = require('./routes/digitalTwinRoutes');
const operationsRoutes = require('./routes/operationsRoutes');
const roleRoutes = require('./routes/roleRoutes');
const auditRoutes = require('./routes/auditRoutes');
const zoneRoutes = require('./routes/zoneRoutes');

const app = express();
const server = http.createServer(app);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: [
      process.env.CORS_ORIGIN || 'http://localhost:5173',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'https://wokwi.com',
    ],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-device-id', 'x-device-key'],
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

// Health endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    service: 'Mine Twin Backend API',
    databaseMode: getDatabaseMode(),
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/sensors', sensorRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/rfid', rfidRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/mine', mineRoutes);
app.use('/api/controls', controlRoutes);
app.use('/api/simulation', simulationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/digital-twin', digitalTwinRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/zones', zoneRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Error handler (map validation, cast, and JSON parse errors cleanly to HTTP 400)
app.use((err, req, res, _next) => {
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  if (err?.name === 'ValidationError' || err?.name === 'CastError') {
    return res.status(400).json({ error: err.message || 'Invalid input parameters.' });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ error: 'Duplicate record identifier.' });
  }
  const statusCode = err?.status || err?.statusCode || 500;
  if (statusCode >= 500) {
    console.error('[API Error]', err);
  }
  res.status(statusCode).json({
    error: err?.message || 'Internal server error',
  });
});

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDatabase();
    await seedDatabaseIfEmpty();
    await ensureDigitalTwinSync();
    initSocket(server);
    await initSimulator();
    startHeartbeatWatchdog();

    server.listen(PORT, () => {
      console.log(`[Server] Mine Twin Backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[Startup Error]', err);
    process.exit(1);
  }
}

startServer();
