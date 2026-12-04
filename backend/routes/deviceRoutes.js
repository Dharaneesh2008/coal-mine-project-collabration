const express = require('express');
const bcrypt = require('bcryptjs');
const Device = require('../models/Device');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');

const router = express.Router();

// GET /api/devices - list registered ESP32 devices (Super Admin & Mine Administrator)
router.get(
  '/',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const devices = await Device.find().select('-apiKeyHash').sort({ deviceId: 1 });
      res.json({ devices });
    } catch (err) {
      next(err);
    }
  }
);

// POST /api/devices - register a new ESP32 hardware node (Super Admin & Mine Administrator)
router.post(
  '/',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const { deviceId, name, zoneId, hardwareType, supportedSensors, apiKey } = req.body;
      if (!deviceId || !name || !zoneId) {
        return res.status(400).json({ error: 'deviceId, name, and zoneId are required.' });
      }

      const rawKey = apiKey || `key-${Math.random().toString(36).slice(2, 12)}`;
      const apiKeyHash = await bcrypt.hash(rawKey, 10);

      const device = await Device.create({
        deviceId: String(deviceId).trim().toUpperCase(),
        name: String(name).trim(),
        zoneId,
        hardwareType: hardwareType || 'ESP32-WROOM-32',
        supportedSensors: supportedSensors || ['MQ-4', 'MQ-7', 'DHT22', 'PMS5003'],
        apiKeyHash,
        registeredBy: req.user.name,
      });

      const safe = device.toObject();
      delete safe.apiKeyHash;
      res.status(201).json({ device: safe, plainApiKey: rawKey });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ error: 'Device ID already registered.' });
      }
      next(err);
    }
  }
);

// DELETE /api/devices/:deviceId - remove custom ESP32 hardware node (Super Admin & Mine Administrator)
router.delete(
  '/:deviceId',
  authenticateJWT,
  authorizeRoles('Super Admin', 'Mine Administrator'),
  async (req, res, next) => {
    try {
      const id = String(req.params.deviceId).toUpperCase().trim();
      if (id === 'ESP32-WOKWI-01') {
        return res.status(403).json({ error: 'Primary Wokwi gateway ESP32-WOKWI-01 cannot be removed.' });
      }
      const deleted = await Device.findOneAndDelete({ deviceId: id });
      if (!deleted) {
        return res.status(404).json({ error: `Device ${id} not found.` });
      }
      res.json({ message: `Removed ESP32 hardware node ${id}.`, deviceId: id });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
