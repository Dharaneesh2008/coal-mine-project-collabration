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

async function request(baseUrl, path, { method = 'GET', token, body, rawBody, headers = {} } = {}) {
  const reqHeaders = { 'Content-Type': 'application/json', ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: rawBody !== undefined ? rawBody : body ? JSON.stringify(body) : undefined,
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

async function loginAs(baseUrl, email, password = 'MineTwin@2026') {
  const res = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  assert.strictEqual(res.status, 200, `Expected 200 login for ${email}, got ${res.status}`);
  return { token: res.data.token, user: res.data.user };
}

(async () => {
  const tempMongo = await MongoMemoryServer.create({
    instance: { dbName: 'mine_twin_modules_test', launchTimeout: 30000 },
  });
  process.env.MONGODB_URI = tempMongo.getUri('mine_twin_modules_test');

  const app = express();
  const server = http.createServer(app);
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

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

  let passedChecks = 0;
  const check = (label, fnResult) => {
    passedChecks += 1;
    if (fnResult === false) throw new Error(`Failed check: ${label}`);
  };

  try {
    console.log('[TEST 1/5] Authenticating all 7 RBAC roles...');
    const superAdmin = await loginAs(baseUrl, 'superadmin@minetwin.local');
    const manager = await loginAs(baseUrl, 'admin@minetwin.local');
    const safety = await loginAs(baseUrl, 'safety@minetwin.local');
    const supervisor = await loginAs(baseUrl, 'supervisor@minetwin.local');
    const iot = await loginAs(baseUrl, 'iot@minetwin.local');
    const workerUser = await loginAs(baseUrl, 'worker@minetwin.local');
    const auditor = await loginAs(baseUrl, 'auditor@minetwin.local');
    check('All 7 role accounts authenticated', true);

    console.log('[TEST 2/5] Enforcing 7-role RBAC permission & zone-scoping matrix...');
    // Super Admin unrestricted access
    const rolesRes = await request(baseUrl, '/roles', { token: superAdmin.token });
    assert.strictEqual(rolesRes.status, 200);
    assert.strictEqual(rolesRes.data.roles.length, 7, 'Should have 7 seeded RBAC roles');
    const auditRes = await request(baseUrl, '/audit-logs', { token: superAdmin.token });
    assert.strictEqual(auditRes.status, 200);

    // Super Admin can create/suspend/reactivate/reset password of a test user, nobody else can
    const createUserBlocked = await request(baseUrl, '/auth/users', {
      method: 'POST',
      token: manager.token,
      body: { name: 'Bad', email: 'bad@minetwin.local', password: 'Password123', role: 'Worker' },
    });
    assert.strictEqual(createUserBlocked.status, 403);

    const createdUserRes = await request(baseUrl, '/auth/users', {
      method: 'POST',
      token: superAdmin.token,
      body: {
        name: 'Test Operator',
        email: 'test.operator@minetwin.local',
        password: 'Password123',
        role: 'Worker',
        assignedZones: ['ZONE-A'],
      },
    });
    assert.strictEqual(createdUserRes.status, 201);
    const createdUserId = createdUserRes.data.user._id || createdUserRes.data.user.id;

    // Suspend -> login rejected -> Reactivate -> Password Reset -> Delete
    const suspendRes = await request(baseUrl, `/auth/users/${createdUserId}/status`, {
      method: 'PATCH',
      token: superAdmin.token,
      body: { status: 'SUSPENDED' },
    });
    assert.strictEqual(suspendRes.status, 200);

    const suspendedLogin = await request(baseUrl, '/auth/login', {
      method: 'POST',
      body: { email: 'test.operator@minetwin.local', password: 'Password123' },
    });
    assert.strictEqual(suspendedLogin.status, 403, 'Suspended user login must fail with 403');

    const reactivateRes = await request(baseUrl, `/auth/users/${createdUserId}/status`, {
      method: 'PATCH',
      token: superAdmin.token,
      body: { status: 'ACTIVE' },
    });
    assert.strictEqual(reactivateRes.status, 200);

    const resetPwRes = await request(baseUrl, `/auth/users/${createdUserId}/reset-password`, {
      method: 'POST',
      token: superAdmin.token,
      body: { newPassword: 'NewPassword@2026' },
    });
    assert.strictEqual(resetPwRes.status, 200);
    await loginAs(baseUrl, 'test.operator@minetwin.local', 'NewPassword@2026');

    const delUserRes = await request(baseUrl, `/auth/users/${createdUserId}`, {
      method: 'DELETE',
      token: superAdmin.token,
    });
    assert.strictEqual(delUserRes.status, 200);
    check('Super Admin user lifecycle & suspension passed', true);

    // Protect Super Admin account from being disabled
    const saList = await request(baseUrl, '/auth/users', { token: superAdmin.token });
    const saRecord = saList.data.users.find((u) => u.role === 'Super Admin');
    const blockSelfSuspend = await request(baseUrl, `/auth/users/${saRecord._id || saRecord.id}/status`, {
      method: 'PATCH',
      token: superAdmin.token,
      body: { status: 'SUSPENDED' },
    });
    assert.strictEqual(blockSelfSuspend.status, 403, 'Super Admin account must stay protected from suspension');

    // Mine Manager: operational controls allowed, global security/audit blocked
    const mgrFan = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: manager.token,
      body: { zoneId: 'ZONE-A', targetType: 'VENTILATION_FAN', action: 'SET_SPEED', value: 65 },
    });
    assert.strictEqual(mgrFan.status, 201);
    const mgrAuditBlocked = await request(baseUrl, '/audit-logs', { token: manager.token });
    assert.strictEqual(mgrAuditBlocked.status, 403);
    const mgrSettingsBlocked = await request(baseUrl, '/controls/settings', {
      method: 'POST',
      token: manager.token,
      body: { dataMode: 'HARDWARE' },
    });
    assert.strictEqual(mgrSettingsBlocked.status, 403);

    // Safety Officer: report, acknowledge, resolve & siren allowed; sensor calibration & user admin blocked
    const safReport = await request(baseUrl, '/alerts/report', {
      method: 'POST',
      token: safety.token,
      body: { title: 'Gas pocket check', zoneId: 'ZONE-B', severity: 'WARNING', category: 'METHANE_WARNING' },
    });
    assert.strictEqual(safReport.status, 201);
    const createdAlertId = safReport.data.alert.alertId;
    const safAck = await request(baseUrl, `/alerts/${createdAlertId}/acknowledge`, { method: 'POST', token: safety.token });
    assert.strictEqual(safAck.status, 200);
    const safRes = await request(baseUrl, `/alerts/${createdAlertId}/resolve`, { method: 'POST', token: safety.token });
    assert.strictEqual(safRes.status, 200);
    const safSiren = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: safety.token,
      body: { zoneId: 'ZONE-B', targetType: 'ALARM_BUZZER', action: 'DEACTIVATE' },
    });
    assert.strictEqual(safSiren.status, 201);
    const safSensorBlocked = await request(baseUrl, '/sensors/SENSOR-001', {
      method: 'PUT',
      token: safety.token,
      body: { warningThreshold: 750 },
    });
    assert.strictEqual(safSensorBlocked.status, 403);

    // Mine Supervisor (assigned ZONE-A, ZONE-B): allowed in ZONE-B, blocked in ZONE-C, blocked on resolve
    const supZones = await request(baseUrl, '/zones', { token: supervisor.token });
    assert.strictEqual(supZones.status, 200);
    assert(supZones.data.zones.every((z) => ['ZONE-A', 'ZONE-B'].includes(z.zoneId)), 'Supervisor zones must be scoped');
    const supBlockedZoneC = await request(baseUrl, '/zones?zoneId=ZONE-C', { token: supervisor.token });
    assert.strictEqual(supBlockedZoneC.status, 403);
    const supBlockedCtrlC = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: supervisor.token,
      body: { zoneId: 'ZONE-C', targetType: 'VENTILATION_FAN', action: 'ACTIVATE', value: 80 },
    });
    assert.strictEqual(supBlockedCtrlC.status, 403);
    const supResolveBlocked = await request(baseUrl, `/alerts/${createdAlertId}/resolve`, {
      method: 'POST',
      token: supervisor.token,
    });
    assert.strictEqual(supResolveBlocked.status, 403);

    // Sensor / IoT Engineer: calibrate sensor & manage ESP32 devices; blocked on workers & actuators
    const iotCal = await request(baseUrl, '/sensors/SENSOR-001', {
      method: 'PUT',
      token: iot.token,
      body: { warningThreshold: 800, criticalThreshold: 1500, calibration: { slope: 0.5 } },
    });
    assert.strictEqual(iotCal.status, 200);
    const iotDevState = await request(baseUrl, '/sensors/device-state', { token: iot.token });
    assert.strictEqual(iotDevState.status, 200);
    const iotWorkersBlocked = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token: iot.token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-A', action: 'ENTRY' },
    });
    assert.strictEqual(iotWorkersBlocked.status, 403);
    const iotCtrlBlocked = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: iot.token,
      body: { zoneId: 'ZONE-A', targetType: 'VENTILATION_FAN', action: 'ACTIVATE', value: 90 },
    });
    assert.strictEqual(iotCtrlBlocked.status, 403);

    // Worker: personal portal allowed; listing other workers / settings / controls blocked
    const wrkMe = await request(baseUrl, '/workers/me', { token: workerUser.token });
    assert.strictEqual(wrkMe.status, 200);
    assert.strictEqual(wrkMe.data.profile.workerId, 'WRK-101');
    assert(Array.isArray(wrkMe.data.zoneSensors), 'Personal portal should include sector-scoped sensors');
    assert.strictEqual(typeof wrkMe.data.sectorHeadcount, 'number', 'Personal portal should include anonymized sectorHeadcount');
    assert(wrkMe.data.evacuationRoute && wrkMe.data.evacuationRoute.primaryExit, 'Personal portal should include evacuationRoute');
    const wrkAllBlocked = await request(baseUrl, '/workers', { token: workerUser.token });
    assert.strictEqual(wrkAllBlocked.status, 403);
    const wrkCtrlBlocked = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: workerUser.token,
      body: { zoneId: 'ZONE-B', targetType: 'VENTILATION_FAN', action: 'ACTIVATE' },
    });
    assert.strictEqual(wrkCtrlBlocked.status, 403);

    // Auditor / Viewer: read & export allowed, all mutations blocked
    const audReports = await request(baseUrl, '/reports/summary?period=weekly', { token: auditor.token });
    assert.strictEqual(audReports.status, 200);
    const audExport = await request(baseUrl, '/reports/export?type=alerts', { token: auditor.token });
    assert.strictEqual(audExport.status, 200);
    const audMutateBlocked = await request(baseUrl, '/alerts/report', {
      method: 'POST',
      token: auditor.token,
      body: { title: 'Test', zoneId: 'ZONE-A', severity: 'WARNING' },
    });
    assert.strictEqual(audMutateBlocked.status, 403);
    check('All 7 role permissions verified', true);

    console.log('[TEST 3/5] Verifying Worker currentZoneId vs assignedZoneId RFID separation...');
    const beforeZones = await request(baseUrl, '/zones', { token: superAdmin.token });
    const beforeZoneA = beforeZones.data.zones.find((z) => z.zoneId === 'ZONE-A').activeWorkersCount;
    const beforeZoneC = beforeZones.data.zones.find((z) => z.zoneId === 'ZONE-C').activeWorkersCount;

    const scanEntryC = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token: superAdmin.token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-C', action: 'ENTRY' },
    });
    assert.strictEqual(scanEntryC.status, 201);
    assert.strictEqual(scanEntryC.data.worker.assignedZoneId, 'ZONE-A', 'HR assignedZoneId must NOT be overwritten');
    assert.strictEqual(scanEntryC.data.worker.currentZoneId, 'ZONE-C', 'currentZoneId must reflect ZONE-C scan');
    assert.strictEqual(scanEntryC.data.worker.isInsideMine, true);

    const midZones = await request(baseUrl, '/zones', { token: superAdmin.token });
    assert.strictEqual(midZones.data.zones.find((z) => z.zoneId === 'ZONE-A').activeWorkersCount, beforeZoneA);
    assert.strictEqual(midZones.data.zones.find((z) => z.zoneId === 'ZONE-C').activeWorkersCount, beforeZoneC + 1);

    const dtZoneCWorkers = await request(baseUrl, '/digital-twin/workers?zoneId=ZONE-C', { token: superAdmin.token });
    assert(dtZoneCWorkers.data.workers.some((w) => w.workerId === 'WRK-115' && w.currentZoneId === 'ZONE-C'));

    // Zone-A supervisor cannot scan WRK-115 while in ZONE-C without access to ZONE-C
    const supBlockedRfidC = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token: supervisor.token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-C', action: 'EXIT' },
    });
    assert.strictEqual(supBlockedRfidC.status, 403);

    const scanExit = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token: superAdmin.token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-C', action: 'EXIT' },
    });
    assert.strictEqual(scanExit.status, 201);
    assert.strictEqual(scanExit.data.worker.currentZoneId, null);
    assert.strictEqual(scanExit.data.worker.assignedZoneId, 'ZONE-A');
    assert.strictEqual(scanExit.data.worker.isInsideMine, false);
    check('Worker currentZoneId separation verified', true);

    console.log('[TEST 4/5] Verifying ESP32 Hardware Command Lock (423 Locked & Hazard Engine)...');
    // Reset ZONE-A actuators to known baseline first while in SIMULATION
    await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-A', targetType: 'VENTILATION_FAN', action: 'DEACTIVATE' },
    });
    await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-A', targetType: 'ALARM_BUZZER', action: 'DEACTIVATE' },
    });

    // Enable HARDWARE mode with lock active
    const hwModeRes = await request(baseUrl, '/controls/settings', {
      method: 'POST',
      token: superAdmin.token,
      body: { dataMode: 'HARDWARE', hardwareCommandLock: true },
    });
    assert.strictEqual(hwModeRes.status, 200);
    assert.strictEqual(hwModeRes.data.settings.hardwareCommandLock, true);

    // Manual actuator command must return 423 Locked
    const lockedCmdRes = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-A', targetType: 'VENTILATION_FAN', action: 'ACTIVATE', value: 100 },
    });
    assert.strictEqual(lockedCmdRes.status, 423, `Expected 423 Locked when hardwareCommandLock=true, got ${lockedCmdRes.status}`);
    assert.strictEqual(lockedCmdRes.data.hardwareLocked, true);
    assert.strictEqual(lockedCmdRes.data.zone.ventilationActive, false, 'Locked command must not activate fan');

    // Critical ESP32 ingestion while locked must raise CRITICAL alert & KEEP fail-safe fan/buzzer ON
    const hwCriticalIngest = await request(baseUrl, '/sensors/data', {
      method: 'POST',
      token: superAdmin.token,
      body: { sensorId: 'SENSOR-001', value: 2100, sourceType: 'HARDWARE' },
    });
    assert.strictEqual(hwCriticalIngest.status, 201);
    assert.strictEqual(hwCriticalIngest.data.controls.hardwareLocked, true);
    assert.strictEqual(hwCriticalIngest.data.controls.fanActive, true, 'Fail-safe must keep ventilation fan ON during CRITICAL hazard');
    assert.strictEqual(hwCriticalIngest.data.controls.fanSpeedPercent, 100);
    assert.strictEqual(hwCriticalIngest.data.controls.buzzerActive, true, 'Fail-safe must keep alarm buzzer ON during CRITICAL hazard');

    const activeAlertsRes = await request(baseUrl, '/alerts?zoneId=ZONE-A&severity=CRITICAL', { token: superAdmin.token });
    const critAlert = activeAlertsRes.data.alerts.find((a) => a.sensorId === 'SENSOR-001' && a.status !== 'RESOLVED');
    assert(critAlert, 'Critical alert should be generated even under hardware lock');
    assert(
      critAlert.autoActionTaken.toLowerCase().includes('locked'),
      `autoActionTaken should explain manual shutdown is locked, got: ${critAlert.autoActionTaken}`
    );

    // Hysteresis: slight drop just below 1500 (e.g. 1470, inside 5% deadband) must stay CRITICAL
    const hystRes = await request(baseUrl, '/sensors/data', {
      method: 'POST',
      token: superAdmin.token,
      body: { sensorId: 'SENSOR-001', value: 1470, sourceType: 'HARDWARE' },
    });
    assert.strictEqual(hystRes.status, 201);
    assert.strictEqual(hystRes.data.controls.zoneStatus, 'CRITICAL', 'Hysteresis must hold CRITICAL inside deadband');

    // Sensor going OFFLINE must NEVER auto-resolve the active gas alert & must raise COMMUNICATION_FAILURE
    const SensorModel = require('../models/Sensor');
    const { evaluateZoneAndSafety } = require('../services/hazardEngine');
    const s1 = await SensorModel.findOne({ sensorId: 'SENSOR-001' });
    s1.connectionStatus = 'OFFLINE';
    s1.status = 'OFFLINE';
    await s1.save();
    await evaluateZoneAndSafety('ZONE-A', 'HARDWARE', s1);

    const afterOfflineAlerts = await request(baseUrl, '/alerts?zoneId=ZONE-A', { token: superAdmin.token });
    const gasStillOpen = afterOfflineAlerts.data.alerts.find((a) => a.sensorId === 'SENSOR-001' && a.status !== 'RESOLVED');
    const commLostOpen = afterOfflineAlerts.data.alerts.find((a) => a.sensorId === 'SENSOR-001-LINK' && a.category === 'COMMUNICATION_FAILURE' && a.status !== 'RESOLVED');
    assert(gasStillOpen, 'OFFLINE sensor must NEVER auto-resolve an active gas alert');
    assert(commLostOpen, 'OFFLINE sensor must raise a separate COMMUNICATION_FAILURE alert');

    // Restore SENSOR-001 to normal before remaining checks
    await request(baseUrl, '/sensors/data', {
      method: 'POST',
      token: superAdmin.token,
      body: { sensorId: 'SENSOR-001', value: 250, sourceType: 'HARDWARE' },
    });

    // Verify immutable auditLogs permissions even for Super Admin
    assert.strictEqual(superAdmin.user.effectivePermissions.auditLogs.edit, false, 'auditLogs:edit must be immutable');
    assert.strictEqual(superAdmin.user.effectivePermissions.auditLogs.delete, false, 'auditLogs:delete must be immutable');

    // Simulation endpoints must reject with 400 during HARDWARE mode
    const simBlockedInHw = await request(baseUrl, '/simulation/scenario', {
      method: 'POST',
      token: superAdmin.token,
      body: { scenario: 'CRITICAL' },
    });
    assert.strictEqual(simBlockedInHw.status, 400, 'Synthetic scenario during HARDWARE mode should return 400');

    // Explicit unlock allows command dispatch
    const unlockRes = await request(baseUrl, '/controls/settings', {
      method: 'POST',
      token: superAdmin.token,
      body: { hardwareCommandLock: false },
    });
    assert.strictEqual(unlockRes.status, 200);
    const unlockedCmdRes = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-A', targetType: 'VENTILATION_FAN', action: 'ACTIVATE', value: 95 },
    });
    assert.strictEqual(unlockedCmdRes.status, 201);
    assert.strictEqual(unlockedCmdRes.data.event.hardwareDispatched, true);
    check('Hardware Command Lock (423) & Hazard Engine verified', true);

    console.log('[TEST 5/5] Verifying strict HTTP 400 input validation (no 500s)...');
    // Return to SIMULATION mode for simulation speed/manual checks
    await request(baseUrl, '/controls/settings', {
      method: 'POST',
      token: superAdmin.token,
      body: { dataMode: 'SIMULATION' },
    });

    const malformedJson = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      rawBody: '{"brokenJson": ',
    });
    assert.strictEqual(malformedJson.status, 400);

    const badSimSpeed = await request(baseUrl, '/simulation/speed', {
      method: 'POST',
      token: superAdmin.token,
      body: { intervalMs: 100 },
    });
    assert.strictEqual(badSimSpeed.status, 400);

    const badScenario = await request(baseUrl, '/simulation/scenario', {
      method: 'POST',
      token: superAdmin.token,
      body: { scenario: 'DOES_NOT_EXIST' },
    });
    assert.strictEqual(badScenario.status, 400);

    const badControlVal = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-A', targetType: 'VENTILATION_FAN', action: 'SET_SPEED', value: 180 },
    });
    assert.strictEqual(badControlVal.status, 400);

    const badControlTarget = await request(baseUrl, '/controls/simulate', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-A', targetType: 'LASER', action: 'ACTIVATE' },
    });
    assert.strictEqual(badControlTarget.status, 400);

    const badIngestNaN = await request(baseUrl, '/sensors/data', {
      method: 'POST',
      token: superAdmin.token,
      body: { sensorId: 'SENSOR-001', value: 'not-a-number' },
    });
    assert.strictEqual(badIngestNaN.status, 400);

    const badSensorThresholds = await request(baseUrl, '/sensors/SENSOR-001', {
      method: 'PUT',
      token: superAdmin.token,
      body: { warningThreshold: 2000, criticalThreshold: 500 },
    });
    assert.strictEqual(badSensorThresholds.status, 400);

    const badRfidAction = await request(baseUrl, '/rfid/scan', {
      method: 'POST',
      token: superAdmin.token,
      body: { workerId: 'WRK-115', zoneId: 'ZONE-A', action: 'TELEPORT' },
    });
    assert.strictEqual(badRfidAction.status, 400);

    const badReportDate = await request(baseUrl, '/reports/summary?from=invalid-date', {
      token: superAdmin.token,
    });
    assert.strictEqual(badReportDate.status, 400);

    const badExportType = await request(baseUrl, '/reports/export?type=secrets', {
      token: superAdmin.token,
    });
    assert.strictEqual(badExportType.status, 400);

    const badZonePayload = await request(baseUrl, '/zones', {
      method: 'POST',
      token: superAdmin.token,
      body: { zoneId: 'ZONE-X', name: 'Bad', sector: 'Bad', depthMeters: -25, fanSpeedPercent: 120 },
    });
    assert.strictEqual(badZonePayload.status, 400);

    const badAlertSeverity = await request(baseUrl, '/alerts/report', {
      method: 'POST',
      token: safety.token,
      body: { title: 'Test', zoneId: 'ZONE-A', severity: 'EXTREME' },
    });
    assert.strictEqual(badAlertSeverity.status, 400);

    const badWorkerStatus = await request(baseUrl, '/workers/WRK-115', {
      method: 'PUT',
      token: superAdmin.token,
      body: { status: 'INVALID_STATUS' },
    });
    assert.strictEqual(badWorkerStatus.status, 400);

    const onBreakRes = await request(baseUrl, '/workers/WRK-115', {
      method: 'PUT',
      token: superAdmin.token,
      body: { status: 'ON_BREAK', emergencyContact: 'Emergency Helpline' },
    });
    assert.strictEqual(onBreakRes.status, 200);
    assert.strictEqual(onBreakRes.data.worker.status, 'ON_BREAK');
    assert.strictEqual(onBreakRes.data.worker.isInsideMine, false);
    await request(baseUrl, '/workers/WRK-115', {
      method: 'PUT',
      token: superAdmin.token,
      body: { status: 'OUTSIDE' },
    });

    check('Strict 400 validation across all routes verified', true);
    console.log(`[VERIFY_MODULES] PASSED (${passedChecks} checks across 5 test suites verified cleanly with zero 500 errors).`);
  } finally {
    await request(baseUrl, '/simulation/stop', { method: 'POST' }).catch(() => {});
    server.close();
    await disconnectDatabase();
    await tempMongo.stop();
  }
})();
