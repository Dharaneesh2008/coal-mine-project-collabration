const AuditLog = require('../models/AuditLog');
const { emitEvent } = require('../sockets/socketManager');

function makeAuditId() {
  return `AUD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

function getClientIp(req) {
  if (!req) return '';
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || '';
}

async function logAudit(reqOrActor, { action, module, recordId = null, status = 'SUCCESS', details = '' }) {
  try {
    const req = reqOrActor?.headers ? reqOrActor : null;
    const actor = req ? req.user : reqOrActor;

    const entry = await AuditLog.create({
      auditId: makeAuditId(),
      userId: actor?._id?.toString() || actor?.id?.toString() || actor?.userId || 'ANONYMOUS',
      username: actor?.name || actor?.email || actor?.username || 'Anonymous',
      role: actor?.role || (req?.device ? 'ESP32 Device' : 'Unauthenticated'),
      action,
      module,
      recordId: recordId ? String(recordId) : null,
      status,
      details: String(details || '').slice(0, 500),
      ipAddress: getClientIp(req),
    });

    emitEvent('audit:new', entry);
    return entry;
  } catch (err) {
    console.error('[AuditLog] Failed to record audit entry:', err.message);
    return null;
  }
}

module.exports = { logAudit };
