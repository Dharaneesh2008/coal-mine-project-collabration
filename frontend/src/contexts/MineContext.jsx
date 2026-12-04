import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from './AuthContext';
import { ROLES } from '../utils/roleConfig';

const MineContext = createContext(null);

function sanitizeWorkerForSupervisor(w) {
  return {
    _id: w._id,
    workerId: w.workerId,
    name: w.name,
    rfidUid: w.rfidUid,
    designation: w.designation,
    assignedZoneId: w.assignedZoneId,
    isInsideMine: w.isInsideMine,
    status: w.status,
    lastCheckpoint: w.lastCheckpoint,
    lastScanTime: w.lastScanTime,
  };
}

export function MineProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const role = user?.role;

  const [mineStatus, setMineStatus] = useState(null);
  const [sensors, setSensors] = useState([]);
  const [zones, setZones] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [operations, setOperations] = useState([]);
  const [simStatus, setSimStatus] = useState({ running: true, scenario: 'NORMAL', intervalMs: 3000 });
  const [socketConnected, setSocketConnected] = useState(false);
  const [loading, setLoading] = useState(false);

  const refreshAll = useCallback(async () => {
    if (!isAuthenticated || !role) {
      setMineStatus(null);
      setSensors([]);
      setZones([]);
      setWorkers([]);
      setAlerts([]);
      setOperations([]);
      return;
    }

    setLoading(true);
    try {
      const canSeeWorkers = role === ROLES.SUPER_ADMIN || role === ROLES.MINE_ADMIN || role === ROLES.MINE_SUPERVISOR;
      const canSeeAlerts = role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER || role === ROLES.MINE_SUPERVISOR;
      const canSeeSensors = role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER;

      const [statusRes, workersRes, alertsRes, opsRes] = await Promise.all([
        api.get('/mine/status'),
        canSeeWorkers ? api.get('/workers').catch(() => ({ data: { workers: [] } })) : Promise.resolve({ data: { workers: [] } }),
        canSeeAlerts ? api.get('/alerts?limit=50').catch(() => ({ data: { alerts: [] } })) : Promise.resolve({ data: { alerts: [] } }),
        api.get('/operations').catch(() => ({ data: { tasks: [] } })),
      ]);

      setMineStatus(statusRes.data);
      setZones(statusRes.data.zones || []);
      setSensors(canSeeSensors ? statusRes.data.sensors || [] : []);
      if (statusRes.data.simulator) setSimStatus(statusRes.data.simulator);
      setWorkers(workersRes.data.workers || []);
      setAlerts(alertsRes.data.alerts || []);
      setOperations(opsRes.data.tasks || []);
    } catch (err) {
      console.error('Failed to load mine state:', err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, role]);

  useEffect(() => {
    if (!isAuthenticated || !role) {
      setMineStatus(null);
      setSensors([]);
      setZones([]);
      setWorkers([]);
      setAlerts([]);
      setOperations([]);
      return;
    }

    refreshAll();

    const canSeeWorkers = role === ROLES.SUPER_ADMIN || role === ROLES.MINE_ADMIN || role === ROLES.MINE_SUPERVISOR;
    const canSeeAlerts = role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER || role === ROLES.MINE_SUPERVISOR;
    const canSeeSensors = role === ROLES.SUPER_ADMIN || role === ROLES.SAFETY_OFFICER;

    const socket = getSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onSensorUpdate = ({ sensor }) => {
      if (!sensor || !canSeeSensors) return;
      setSensors((prev) => {
        const exists = prev.some((s) => s.sensorId === sensor.sensorId);
        return exists ? prev.map((s) => (s.sensorId === sensor.sensorId ? sensor : s)) : [...prev, sensor];
      });
    };

    const onZoneUpdate = (zone) => {
      if (!zone) return;
      setZones((prev) => prev.map((z) => (z.zoneId === zone.zoneId ? zone : z)));
    };

    const onWorkerUpdate = (worker) => {
      if (!worker || !canSeeWorkers) return;
      const safeWorker = role === ROLES.MINE_SUPERVISOR ? sanitizeWorkerForSupervisor(worker) : worker;
      setWorkers((prev) => {
        const exists = prev.some((w) => w.workerId === safeWorker.workerId);
        return exists ? prev.map((w) => (w.workerId === safeWorker.workerId ? safeWorker : w)) : [...prev, safeWorker];
      });
    };

    const onWorkerDeleted = ({ workerId }) => {
      if (!canSeeWorkers) return;
      setWorkers((prev) => prev.filter((w) => w.workerId !== workerId));
    };

    const onAlertNew = (alert) => {
      if (!alert || !canSeeAlerts) return;
      setAlerts((prev) => [alert, ...prev.filter((a) => a.alertId !== alert.alertId)].slice(0, 100));
    };

    const onAlertUpdate = (alert) => {
      if (!alert || !canSeeAlerts) return;
      if (role === ROLES.MINE_SUPERVISOR && alert.status === 'RESOLVED') {
        setAlerts((prev) => prev.filter((a) => a.alertId !== alert.alertId));
        return;
      }
      setAlerts((prev) => {
        const exists = prev.some((a) => a.alertId === alert.alertId);
        return exists
          ? prev.map((a) => (a.alertId === alert.alertId ? alert : a))
          : [alert, ...prev].slice(0, 100);
      });
    };

    const onAlertDeleted = ({ alertId }) => {
      if (!canSeeAlerts) return;
      setAlerts((prev) => prev.filter((a) => a.alertId !== alertId));
    };

    const onSimStatus = (status) => {
      if (status) setSimStatus(status);
    };

    const onSettingsUpdate = (settings) => {
      if (settings?.dataMode) {
        setMineStatus((prev) => (prev ? { ...prev, dataMode: settings.dataMode } : prev));
      }
      refreshAll();
    };
    const onMineReset = () => {
      refreshAll();
    };

    const roleOpsMap = {
      [ROLES.MINE_ADMIN]: ['MAINTENANCE', 'ESCALATION'],
      [ROLES.SAFETY_OFFICER]: ['INSPECTION', 'ESCALATION'],
      [ROLES.MINE_SUPERVISOR]: ['SHIFT_HANDOVER', 'ESCALATION'],
    };

    const onOperationsUpdate = ({ action, task, taskId }) => {
      if (action === 'deleted' && taskId) {
        setOperations((prev) => prev.filter((t) => t.taskId !== taskId));
      } else if (task) {
        const allowedTypes = roleOpsMap[role];
        if (allowedTypes && !allowedTypes.includes(task.type)) return;
        setOperations((prev) => {
          const exists = prev.some((t) => t.taskId === task.taskId);
          return exists ? prev.map((t) => (t.taskId === task.taskId ? task : t)) : [task, ...prev];
        });
      }
    };

    setSocketConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('sensor:update', onSensorUpdate);
    socket.on('zone:update', onZoneUpdate);
    socket.on('worker:update', onWorkerUpdate);
    socket.on('worker:deleted', onWorkerDeleted);
    socket.on('alert:new', onAlertNew);
    socket.on('alert:update', onAlertUpdate);
    socket.on('alert:deleted', onAlertDeleted);
    socket.on('simulation:status', onSimStatus);
    socket.on('simulation:tick', onSimStatus);
    socket.on('settings:update', onSettingsUpdate);
    socket.on('mine:reset', onMineReset);
    socket.on('operations:update', onOperationsUpdate);

    const interval = setInterval(() => {
      api.get('/mine/status').then((res) => setMineStatus(res.data)).catch(() => {});
      if (canSeeAlerts) {
        api.get('/alerts?limit=50').then((res) => setAlerts(res.data.alerts || [])).catch(() => {});
      }
    }, 6000);

    return () => {
      clearInterval(interval);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('sensor:update', onSensorUpdate);
      socket.off('zone:update', onZoneUpdate);
      socket.off('worker:update', onWorkerUpdate);
      socket.off('worker:deleted', onWorkerDeleted);
      socket.off('alert:new', onAlertNew);
      socket.off('alert:update', onAlertUpdate);
      socket.off('alert:deleted', onAlertDeleted);
      socket.off('simulation:status', onSimStatus);
      socket.off('simulation:tick', onSimStatus);
      socket.off('settings:update', onSettingsUpdate);
      socket.off('mine:reset', onMineReset);
      socket.off('operations:update', onOperationsUpdate);
    };
  }, [isAuthenticated, role, refreshAll]);

  return (
    <MineContext.Provider
      value={{
        mineStatus,
        sensors,
        zones,
        workers,
        alerts,
        operations,
        simStatus,
        socketConnected,
        loading,
        refreshAll,
      }}
    >
      {children}
    </MineContext.Provider>
  );
}

export function useMine() {
  const ctx = useContext(MineContext);
  if (!ctx) throw new Error('useMine must be used inside MineProvider');
  return ctx;
}
