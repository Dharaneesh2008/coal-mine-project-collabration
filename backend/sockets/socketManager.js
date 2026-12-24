const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { can } = require('../utils/rbacConfig');

let io = null;

function isZoneAllowedForSocket(ctx, zoneId) {
  if (!ctx) return false;
  if (ctx.isSuperAdmin || !ctx.zoneScoped || !ctx.allowedZones || ctx.allowedZones.includes('ALL')) {
    return true;
  }
  if (!zoneId || zoneId === 'ALL') return false;
  return ctx.allowedZones.includes(zoneId);
}

function redactWorkerForSocket(worker, ctx) {
  if (!worker) return worker;
  if (can(ctx, 'workers', 'edit')) return worker;
  const plain = typeof worker.toObject === 'function' ? worker.toObject() : { ...worker };
  delete plain.contactPhone;
  delete plain.emergencyContact;
  return plain;
}

function initSocket(httpServer) {
  const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
  io = new Server(httpServer, {
    cors: {
      origin: [allowedOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      credentials: true,
    },
  });

  // Authenticate every Socket.IO connection with JWT & resolve live RBAC/zone context
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (typeof socket.handshake.headers?.authorization === 'string' && socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7)
          : null);

      if (!token) {
        return next(new Error('Unauthorized: missing Socket.IO JWT token'));
      }

      const { getJwtSecret, resolveUserAuthContext } = require('../middleware/auth');
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive || user.status === 'INACTIVE' || user.status === 'SUSPENDED') {
        return next(new Error('Unauthorized: inactive or missing user'));
      }

      const authCtx = await resolveUserAuthContext(user);
      if (!authCtx.roleActive) {
        return next(new Error('Forbidden: role deactivated'));
      }

      socket.data.authCtx = {
        userId: user._id.toString(),
        role: user.role,
        linkedWorkerId: user.linkedWorkerId || user.badgeId || null,
        ...authCtx,
      };
      return next();
    } catch {
      return next(new Error('Unauthorized: invalid or expired Socket.IO token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id} (${socket.data.authCtx?.role || 'unknown'})`);
    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`);
    });
  });

  return io;
}

function getIO() {
  return io;
}

function emitEvent(eventName, payload) {
  if (!io) return;

  for (const socket of io.sockets.sockets.values()) {
    const ctx = socket.data?.authCtx;
    if (!ctx) continue;

    // Broadcast RBAC / system resets to authenticated users so UI refreshes live permissions
    if (eventName === 'rbac:updated' || eventName === 'settings:update' || eventName === 'mine:reset' || eventName === 'simulation:status' || eventName === 'simulation:tick') {
      socket.emit(eventName, payload);
      continue;
    }

    if (eventName === 'sensor:update' || eventName === 'sensor:telemetry') {
      const zoneId = payload?.sensor?.zoneId || payload?.zoneId;
      if ((can(ctx, 'sensors', 'view') || can(ctx, 'digitalTwin', 'view')) && isZoneAllowedForSocket(ctx, zoneId)) {
        socket.emit(eventName, payload);
      } else if (ctx.role === 'Worker' && isZoneAllowedForSocket(ctx, zoneId)) {
        // Workers receive live signal to refresh only their own sector summary
        socket.emit(eventName, { zoneId });
      }
      continue;
    }

    if (eventName === 'zone:update') {
      if (isZoneAllowedForSocket(ctx, payload?.zoneId)) {
        socket.emit(eventName, payload);
      }
      continue;
    }

    if (eventName === 'worker:update') {
      const wZone = payload?.currentZoneId || payload?.assignedZoneId;
      const isOwnWorker = Boolean(ctx.linkedWorkerId && payload?.workerId === ctx.linkedWorkerId);
      if (isOwnWorker) {
        socket.emit(eventName, payload);
      } else if ((can(ctx, 'workers', 'view') || can(ctx, 'digitalTwin', 'view')) && (isZoneAllowedForSocket(ctx, wZone) || isZoneAllowedForSocket(ctx, payload?.assignedZoneId))) {
        socket.emit(eventName, redactWorkerForSocket(payload, ctx));
      }
      continue;
    }

    if (eventName === 'worker:deleted') {
      if (can(ctx, 'workers', 'view') || can(ctx, 'digitalTwin', 'view')) {
        socket.emit(eventName, payload);
      }
      continue;
    }

    if (eventName === 'rfid:scan') {
      const wZone = payload?.event?.zoneId || payload?.worker?.currentZoneId || payload?.worker?.assignedZoneId;
      const isOwnWorker = Boolean(ctx.linkedWorkerId && payload?.worker?.workerId === ctx.linkedWorkerId);
      if (isOwnWorker) {
        socket.emit(eventName, payload);
      } else if (can(ctx, 'workers', 'view') && isZoneAllowedForSocket(ctx, wZone)) {
        socket.emit(eventName, {
          ...payload,
          worker: redactWorkerForSocket(payload?.worker, ctx),
        });
      }
      continue;
    }

    if (eventName === 'alert:new' || eventName === 'alert:update') {
      if ((can(ctx, 'alerts', 'view') || can(ctx, 'dashboard', 'view')) && isZoneAllowedForSocket(ctx, payload?.zoneId)) {
        socket.emit(eventName, payload);
      }
      continue;
    }

    if (eventName === 'alert:deleted') {
      if (can(ctx, 'alerts', 'view')) {
        socket.emit(eventName, payload);
      }
      continue;
    }

    if (eventName === 'control:update') {
      const zId = payload?.event?.zoneId || payload?.zone?.zoneId;
      if ((can(ctx, 'equipment', 'view') || can(ctx, 'alerts', 'view')) && isZoneAllowedForSocket(ctx, zId)) {
        socket.emit(eventName, payload);
      }
      continue;
    }

    if (eventName === 'operations:update') {
      const zId = payload?.task?.zoneId;
      if ((can(ctx, 'alerts', 'view') || can(ctx, 'dashboard', 'view') || can(ctx, 'mineZones', 'view')) && (!zId || isZoneAllowedForSocket(ctx, zId))) {
        socket.emit(eventName, payload);
      }
      continue;
    }

    socket.emit(eventName, payload);
  }
}

module.exports = { initSocket, getIO, emitEvent };
