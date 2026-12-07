const express = require('express');
const { authenticateJWT, authorizePermission } = require('../middleware/auth');
const {
  startSimulator,
  stopSimulator,
  setScenario,
  setManualSensorValue,
  setSimulationSpeed,
  resetSimulator,
  getSimulatorStatus,
} = require('../simulator/sensorSimulator');
const { logAudit } = require('../services/auditService');

const router = express.Router();

// GET /api/simulation/status
router.get('/status', authenticateJWT, (req, res) => {
  res.json({ status: getSimulatorStatus() });
});

// POST /api/simulation/start (requires settings:manage)
router.post('/start', authenticateJWT, authorizePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const { intervalMs } = req.body || {};
    const status = await startSimulator(intervalMs);
    await logAudit(req, { action: 'SIMULATION_START', module: 'settings', status: 'SUCCESS', details: `Started simulator (${intervalMs || 'default'}ms)` });
    res.json({ message: 'Sensor simulator started.', status });
  } catch (err) {
    next(err);
  }
});

// POST /api/simulation/stop (requires settings:manage)
router.post('/stop', authenticateJWT, authorizePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const status = await stopSimulator();
    await logAudit(req, { action: 'SIMULATION_STOP', module: 'settings', status: 'SUCCESS', details: 'Paused sensor simulator' });
    res.json({ message: 'Sensor simulator paused.', status });
  } catch (err) {
    next(err);
  }
});

// POST /api/simulation/scenario (requires settings:manage)
router.post('/scenario', authenticateJWT, authorizePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const { scenario, sensorId, value, overrides } = req.body || {};
    if (sensorId && value !== undefined) {
      const outcome = await setManualSensorValue(sensorId, value);
      await logAudit(req, { action: 'SIMULATION_MANUAL_INJECT', module: 'settings', recordId: sensorId, status: 'SUCCESS', details: `Manual value ${value} -> ${sensorId}` });
      return res.json({ message: `Manual value applied to ${sensorId}.`, ...outcome });
    }
    if (!scenario) {
      return res.status(400).json({ error: 'Provide scenario (NORMAL, WARNING, CRITICAL, MANUAL) or sensorId + value.' });
    }
    const status = await setScenario(scenario, overrides);
    await logAudit(req, { action: 'SIMULATION_SCENARIO', module: 'settings', recordId: scenario, status: 'SUCCESS', details: `Changed simulator scenario to ${scenario}` });
    res.json({ message: `Simulation scenario switched to ${scenario}.`, status });
  } catch (err) {
    next(err);
  }
});

// POST /api/simulation/speed (requires settings:manage)
router.post('/speed', authenticateJWT, authorizePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const { intervalMs } = req.body || {};
    const status = await setSimulationSpeed(intervalMs);
    res.json({ message: `Simulation interval updated to ${status.intervalMs}ms.`, status });
  } catch (err) {
    next(err);
  }
});

// POST /api/simulation/reset (requires settings:manage)
router.post('/reset', authenticateJWT, authorizePermission('settings', 'manage'), async (req, res, next) => {
  try {
    const status = await resetSimulator();
    await logAudit(req, { action: 'SIMULATION_RESET', module: 'settings', status: 'SUCCESS', details: 'Reset simulation baseline' });
    res.json({ message: 'Simulation reset to NORMAL baseline.', status });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
