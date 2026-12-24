const express = require('express');
const AuditLog = require('../models/AuditLog');
const { authenticateJWT, authorizePermission } = require('../middleware/auth');

const router = express.Router();

// GET /api/audit-logs - searchable/filterable security & activity logs (Super Admin / auditLogs:view)
router.get('/', authenticateJWT, authorizePermission('auditLogs', 'view'), async (req, res, next) => {
  try {
    const { module: modFilter, action, status, role, search, from, to, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (modFilter && modFilter !== 'ALL') filter.module = modFilter;
    if (action && action !== 'ALL') filter.action = action;
    if (status && status !== 'ALL') filter.status = status;
    if (role && role !== 'ALL') filter.role = role;

    if (from || to) {
      filter.createdAt = {};
      if (from) {
        const fromDate = new Date(from);
        if (Number.isNaN(fromDate.getTime())) return res.status(400).json({ error: 'Invalid "from" date filter.' });
        filter.createdAt.$gte = fromDate;
      }
      if (to) {
        const toDate = new Date(to);
        if (Number.isNaN(toDate.getTime())) return res.status(400).json({ error: 'Invalid "to" date filter.' });
        filter.createdAt.$lte = toDate;
      }
    }

    if (search) {
      const regex = new RegExp(String(search).trim(), 'i');
      filter.$or = [
        { auditId: regex },
        { username: regex },
        { role: regex },
        { action: regex },
        { module: regex },
        { details: regex },
        { recordId: regex },
      ];
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(200, Math.max(1, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
      AuditLog.countDocuments(filter),
    ]);

    res.json({
      logs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/audit-logs/export - CSV export of audit logs
router.get('/export', authenticateJWT, authorizePermission('auditLogs', 'export'), async (req, res, next) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(1000);
    let csv = 'auditId,timestamp,userId,username,role,action,module,recordId,status,details\n';
    for (const l of logs) {
      csv += `"${l.auditId}","${l.createdAt.toISOString()}","${l.userId}","${String(l.username).replace(/"/g, '""')}","${l.role}","${l.action}","${l.module}","${l.recordId || ''}","${l.status}","${String(l.details || '').replace(/"/g, '""')}"\n`;
    }
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="minetwin-audit-logs.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
