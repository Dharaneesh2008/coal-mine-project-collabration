require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const assert = require('assert');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { connectDatabase, disconnectDatabase } = require('../config/db');
const { seedDatabaseIfEmpty, ensureDigitalTwinSync } = require('../config/seed');
const { initSocket } = require('../sockets/socketManager');

const authRoutes = require('../routes/authRoutes');
const sensorRoutes = require('../routes/sensorRoutes');
const workerRoutes = require('../routes/workerRoutes');
const rfidRoutes = require('../routes/rfidRoutes');
const alertRoutes = require('../routes/alertRoutes');
const mineRoutes = require('../routes/mineRoutes');
const controlRoutes = require('../routes/controlRoutes');
const simulationRoutes = require('../routes/simulationRoutes');
const reportRoutes = require('../routes/reportRoutes');
const deviceRoutes = require('../routes/deviceRoutes');
const digitalTwinRoutes = require('../routes/digitalTwinRoutes');
const operationsRoutes = require('../routes/operationsRoutes');
const roleRoutes = require('../routes/roleRoutes');
const auditRoutes = require('../routes/auditRoutes');
const zoneRoutes = require('../routes/zoneRoutes');

async function request(baseUrl, path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

(async () => {
  const tempMongo = await MongoMemoryServer.create({
    instance: { dbName: 'mine_twin_verify_api' },
  });
  process.env.MONGODB_URI = tempMongo.getUri('mine_twin_verify_api');

  const app = express();
  const server = http.createServer(app);
  app.use(cors());
  app.use(express.json());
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
    return res.status(statusCode).json({ error: err?.message || 'Internal server error' });
  });

  await connectDatabase();
  await seedDatabaseIfEmpty();
  await ensureDigitalTwinSync();
  initSocket(server);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Auth login + /me
    const loginRes = await request(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'superadmin@minetwin.local', password: 'MineTwin@2026' },
    });
    assert.strictEqual(loginRes.status, 200, 'Login should succeed');
    const token = loginRes.data.token;
    assert(token, 'JWT token expected');

    const meRes = await request(baseUrl, '/auth/me', { token });
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.data.user.role, 'Super Admin');

    // Ensure SIMULATION mode active for simulator scenario verification
    const modeRes = await request(baseUrl, '/controls/settings', {
      method: 'POST',
      token,
      body: { dataMode: 'SIMULATION' },
    });
    assert.strictEqual(modeRes.status, 200);

    // 2. Mine status & digital-twin endpoints
    const statusRes = await request(baseUrl, '/mine/status', { token });
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(statusRes.data.zones.length, 5, 'Should have 5 mine zones');
    assert(statusRes.data.sensors.length >= 12, 'Should have at least 12 sensors');
    assert.strictEqual(statusRes.data.kpis.totalWorkers, 20, 'Should have 20 demo workers');

    const dtSensors = await request(baseUrl, '/digital-twin/sensors', { token });
    assert.strictEqual(dtSensors.status, 200);
    assert(dtSensors.data.sensors[0].type && dtSensors.data.sensors[0].timestamp, 'Normalized sensor fields required');

    const dtEquip = await request(baseUrl, '/digital-twin/equipment', { token });
    assert.strictEqual(dtEquip.status, 200);
    assert.strictEqual(dtEquip.data.fans.length, 5, 'Should return 5 zone fans');

    // 3. Simulator CRITICAL scenario triggers alert & fan control
    const critRes = await request(baseUrl, '/simulation/scenario', {
      method: 'POST',
      token,
      body: { scenario: 'CRITICAL' },
    });
    assert.strictEqual(critRes.status, 200);

    const afterCritStatus = await request(baseUrl, '/mine/status', { token });
    assert.strictEqual(afterCritStatus.data.mineOperationalStatus, 'CRITICAL');

    // Reset back to NORMAL
    const resetRes = await request(baseUrl, '/simulation/reset', { method: 'POST', token });
    assert.strictEqual(resetRes.status, 200);
    await request(baseUrl, '/simulation/stop', { method: 'POST', token });

    // 4. Worker CRUD + RFID scan persistence
    const rfidRes = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-C', action: 'ENTRY' },
    });
    assert.strictEqual(rfidRes.status, 201);
    assert.strictEqual(rfidRes.data.worker.isInsideMine, true);
    assert.strictEqual(rfidRes.data.worker.assignedZoneId, 'ZONE-A', 'HR assignedZoneId must stay intact');
    assert.strictEqual(rfidRes.data.worker.currentZoneId, 'ZONE-C', 'RFID currentZoneId must update to ZONE-C');

    // Toggle back to EXIT to preserve clean seed state
    const exitRes = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-C', action: 'EXIT' },
    });
    assert.strictEqual(exitRes.status, 201);
    assert.strictEqual(exitRes.data.worker.currentZoneId, null);

    // 5. ESP32 unified ingestion endpoint
    const espRes = await request(baseUrl, '/sensors/data', {
      method: 'POST',
      token,
      body: {
        deviceId: 'ESP32-WOKWI-01',
        zoneId: 'ZONE-A',
        temperature: 27.5,
        humidity: 60,
        methaneRaw: 550,
        sourceType: 'SIMULATION',
      },
    });
    assert.strictEqual(espRes.status, 201);

    // 6. Reports summary & operational metrics
    const repRes = await request(baseUrl, '/reports/summary?period=daily', { token });
    assert.strictEqual(repRes.status, 200);
    assert(repRes.data.sampleCount > 0, 'Reports should contain backend readings');
    assert(typeof repRes.data.operationalMetrics?.sensorAvailabilityPct === 'number', 'Should include operational metrics');

    console.log('[VERIFY_API] All isolated backend API, simulator, hazard engine, RFID, and MongoDB checks PASSED.');
  } finally {
    await request(baseUrl, '/simulation/stop', { method: 'POST' }).catch(() => {});
    server.close();
    await disconnectDatabase();
    await tempMongo.stop();
  }
})();
