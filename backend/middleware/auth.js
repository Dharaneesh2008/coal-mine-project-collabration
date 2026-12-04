const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Device = require('../models/Device');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'mine_twin_dev_jwt_secret_change_in_production_2026';
}

async function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
  }

  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User account inactive or not found.' });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    next();
  };
}

async function authenticateDeviceOrAdmin(req, res, next) {
  const deviceKey = req.headers['x-device-key'] || req.body?.apiKey || req.query?.apiKey;
  const deviceId = req.body?.deviceId || req.headers['x-device-id'] || req.query?.deviceId;

  if (deviceKey && deviceId) {
    const device = await Device.findOne({ deviceId });
    if (!device) {
      return res.status(401).json({ error: `Unknown ESP32 device: ${deviceId}` });
    }
    const valid = await bcrypt.compare(deviceKey, device.apiKeyHash);
    if (!valid && deviceKey !== (process.env.ESP32_INGEST_KEY || 'esp32-dev-ingest-key-2026')) {
      return res.status(401).json({ error: 'Invalid device API key.' });
    }
    req.device = device;
    return next();
  }

  // Fallback to admin JWT for manual/simulator testing via REST
  return authenticateJWT(req, res, next);
}

module.exports = {
  getJwtSecret,
  authenticateJWT,
  authorizeRoles,
  authenticateDeviceOrAdmin,
};
