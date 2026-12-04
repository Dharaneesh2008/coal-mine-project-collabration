const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  startSimulator,
  stopSimulator,
  setScenario,
  setManualSensorValue,
  setSimulationSpeed,
  resetSimulator,
  getSimulatorStatus,
} = require('../simulator/sensorSimulator');

const router = express.Router();

// GET /api/simulation/status
router.get('/status', authenticateJWT, (req, res) => {
  res.json({ status: getSimulatorStatus() });
});

// POST /api/simulation/start (Super Admin ONLY)
router.post(
  '/start',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const { intervalMs } = req.body || {};
      const status = await startSimulator(intervalMs);
      res.json({ message: 'Sensor simulator started.', status });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/simulation/stop (Super Admin ONLY)
router.post(
  '/stop',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const status = await stopSimulator();
      res.json({ message: 'Sensor simulator paused.', status });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/simulation/scenario (Super Admin ONLY)
router.post(
  '/scenario',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const { scenario, sensorId, value, overrides } = req.body || {};
      if (sensorId && value !== undefined) {
        const outcome = await setManualSensorValue(sensorId, value);
        return res.json({ message: `Manual value applied to ${sensorId}.`, ...outcome });
      }
      if (!scenario) {
        return res.status(400).json({ error: 'Provide scenario (NORMAL, WARNING, CRITICAL, MANUAL) or sensorId + value.' });
      }
      const status = await setScenario(scenario, overrides);
      res.json({ message: `Simulation scenario switched to ${scenario}.`, status });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/simulation/speed (Super Admin ONLY)
router.post(
  '/speed',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const { intervalMs } = req.body || {};
      const status = await setSimulationSpeed(intervalMs);
      res.json({ message: `Simulation interval updated to ${status.intervalMs}ms.`, status });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/simulation/reset (Super Admin ONLY)
router.post(
  '/reset',
  authenticateJWT,
  authorizeRoles('Super Admin'),
  async (req, res, next) => {
    try {
      const status = await resetSimulator();
      res.json({ message: 'Simulation reset to NORMAL baseline.', status });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
