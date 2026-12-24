const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Device = require('../models/Device');
const MineZone = require('../models/MineZone');
const { authenticateJWT, authorizePermission } = require('../middleware/auth');
const { logAudit } = require('../services/auditService');

const router = express.Router();

// GET /api/devices - list registered ESP32 devices
router.get('/', authenticateJWT, authorizePermission('integrations', 'view'), async (req, res, next) => {
  try {
    const devices = await Device.find().select('-apiKeyHash').sort({ deviceId: 1 });
    res.json({ devices });
  } catch (err) {
    next(err);
  }
});

// POST /api/devices - register a new ESP32 hardware node
router.post('/', authenticateJWT, authorizePermission('integrations', 'create'), async (req, res, next) => {
  try {
    const { deviceId, name, zoneId, hardwareType, supportedSensors, apiKey } = req.body;
    if (!deviceId || !name || !zoneId) {
      return res.status(400).json({ error: 'deviceId, name, and zoneId are required.' });
    }

    const normalizedZone = String(zoneId).toUpperCase().trim();
    if (normalizedZone !== 'ALL') {
      const zoneExists = await MineZone.exists({ zoneId: normalizedZone });
      if (!zoneExists) {
        return res.status(400).json({ error: `Invalid zoneId: ${normalizedZone}.` });
      }
    }

    const rawKey = apiKey ? String(apiKey).trim() : `mk_${crypto.randomBytes(18).toString('hex')}`;
    if (rawKey.length < 12) {
      return res.status(400).json({ error: 'Device API key must be at least 12 characters.' });
    }
    const apiKeyHash = await bcrypt.hash(rawKey, 10);

    const device = await Device.create({
      deviceId: String(deviceId).trim().toUpperCase(),
      name: String(name).trim(),
      zoneId: normalizedZone,
      hardwareType: hardwareType || 'ESP32-WROOM-32',
      supportedSensors: supportedSensors || ['MQ-4', 'MQ-7', 'DHT22', 'PMS5003'],
      apiKeyHash,
      registeredBy: req.user.name,
    });

    await logAudit(req, {
      action: 'DEVICE_CREATE',
      module: 'integrations',
      recordId: device.deviceId,
      status: 'SUCCESS',
      details: `Provisioned ESP32 hardware gateway ${device.deviceId} (${device.zoneId})`,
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
});

// PUT /api/devices/:deviceId - update authorized device configuration
router.put('/:deviceId', authenticateJWT, authorizePermission('integrations', 'edit'), async (req, res, next) => {
  try {
    const id = String(req.params.deviceId).toUpperCase().trim();
    const { name, zoneId, hardwareType, status, firmwareVersion } = req.body || {};
    const updates = {};
    if (name !== undefined) updates.name = String(name).trim();
    if (zoneId !== undefined) {
      const normalizedZone = String(zoneId).toUpperCase().trim();
      if (normalizedZone !== 'ALL') {
        const zoneExists = await MineZone.exists({ zoneId: normalizedZone });
        if (!zoneExists) return res.status(400).json({ error: `Invalid zoneId: ${normalizedZone}.` });
      }
      updates.zoneId = normalizedZone;
    }
    if (hardwareType !== undefined) updates.hardwareType = hardwareType;
    if (status !== undefined) {
      if (!['ONLINE', 'OFFLINE', 'PROVISIONED'].includes(status)) {
        return res.status(400).json({ error: `Invalid device status: ${status}.` });
      }
      updates.status = status;
    }
    if (firmwareVersion !== undefined) updates.firmwareVersion = firmwareVersion;

    const device = await Device.findOneAndUpdate({ deviceId: id }, updates, { new: true }).select('-apiKeyHash');
    if (!device) return res.status(404).json({ error: `Device ${id} not found.` });

    await logAudit(req, {
      action: 'DEVICE_UPDATE',
      module: 'integrations',
      recordId: id,
      status: 'SUCCESS',
      details: `Updated ESP32 gateway ${id}`,
    });

    res.json({ device });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/devices/:deviceId - remove custom ESP32 hardware node
router.delete('/:deviceId', authenticateJWT, authorizePermission('integrations', 'delete'), async (req, res, next) => {
  try {
    const id = String(req.params.deviceId).toUpperCase().trim();
    if (id === 'ESP32-WOKWI-01') {
      return res.status(403).json({ error: 'Primary Wokwi gateway ESP32-WOKWI-01 cannot be removed.' });
    }
    const deleted = await Device.findOneAndDelete({ deviceId: id });
    if (!deleted) {
      return res.status(404).json({ error: `Device ${id} not found.` });
    }

    await logAudit(req, {
      action: 'DEVICE_DELETE',
      module: 'integrations',
      recordId: id,
      status: 'SUCCESS',
      details: `Removed ESP32 hardware node ${id}`,
    });

    res.json({ message: `Removed ESP32 hardware node ${id}.`, deviceId: id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
