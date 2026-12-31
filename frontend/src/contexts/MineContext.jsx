import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from './AuthContext';
import { getAllowedZones, hasPerm, isWorkerRole, isZoneRestricted } from '../utils/roleConfig';

const MineContext = createContext(null);

export function MineProvider({ children }) {
  const { isAuthenticated, user } = useAuth();

  const [mineStatus, setMineStatus] = useState(null);
  const [sensors, setSensors] = useState([]);
  const [zones, setZones] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [operations, setOperations] = useState([]);
  const [simStatus, setSimStatus] = useState({ running: true, scenario: 'NORMAL', intervalMs: 3000 });
  const [socketConnected, setSocketConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const refreshSequence = useRef(0);

  const canSeeWorkers = Boolean(user && !isWorkerRole(user) && (hasPerm(user, 'workers', 'view') || hasPerm(user, 'digitalTwin', 'view')));
  const canSeeAlerts = Boolean(user && (hasPerm(user, 'alerts', 'view') || hasPerm(user, 'dashboard', 'view')));
  const canSeeSensors = Boolean(user && !isWorkerRole(user) && (hasPerm(user, 'sensors', 'view') || hasPerm(user, 'digitalTwin', 'view')));
  const canSeeOps = Boolean(user && !isWorkerRole(user) && (hasPerm(user, 'alerts', 'view') || hasPerm(user, 'dashboard', 'view') || hasPerm(user, 'mineZones', 'view')));

  const refreshAll = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    if (!isAuthenticated || !user) {
      setMineStatus(null);
      setSensors([]);
      setZones([]);
      setWorkers([]);
      setAlerts([]);
      setOperations([]);
      setLoadError('');
      setLoading(false);
      setInitialLoading(false);
      return;
    }

    setLoading(true);
    try {
      const requests = [
        {
          label: 'mine status',
          request: api.get('/mine/status'),
          apply: ({ data }) => {
            setMineStatus(data);
            setZones(data.zones || []);
            setSensors(canSeeSensors ? data.sensors || [] : []);
            if (data.simulator) setSimStatus(data.simulator);
          },
        },
        ...(canSeeWorkers
          ? [{ label: 'workers', request: api.get('/workers'), apply: ({ data }) => setWorkers(data.workers || []) }]
          : []),
        ...(canSeeAlerts
          ? [{ label: 'alerts', request: api.get('/alerts?limit=50'), apply: ({ data }) => setAlerts(data.alerts || []) }]
          : []),
        ...(canSeeOps
          ? [{ label: 'operations', request: api.get('/operations'), apply: ({ data }) => setOperations(data.tasks || []) }]
          : []),
      ];
      const results = await Promise.allSettled(requests.map(({ request }) => request));
      if (sequence !== refreshSequence.current) return;

      const failedRequests = [];
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          requests[index].apply(result.value);
        } else {
          failedRequests.push(requests[index].label);
          console.error(`Failed to load ${requests[index].label}:`, result.reason);
        }
      });
      setLoadError(
        failedRequests.length
          ? `Unable to load ${failedRequests.join(', ')}. Check the backend connection and retry.`
          : ''
      );
    } catch (err) {
      if (sequence === refreshSequence.current) {
        console.error('Failed to load mine state:', err);
        setLoadError('Unable to load mine data. Check the backend connection and retry.');
      }
    } finally {
      if (sequence === refreshSequence.current) {
        setLoading(false);
        setInitialLoading(false);
      }
    }
  }, [isAuthenticated, user, canSeeWorkers, canSeeAlerts, canSeeSensors, canSeeOps]);

  useEffect(() => {
    if (!isAuthenticated || !user) {
      refreshAll();
      return;
    }

    refreshAll();

    const zoneAllowed = (zId) => {
      if (!isZoneRestricted(user)) return true;
      return getAllowedZones(user).includes(zId);
    };

    const socket = getSocket();
    const onConnect = () => setSocketConnected(true);
    const onDisconnect = () => setSocketConnected(false);

    const onSensorUpdate = ({ sensor }) => {
      if (!sensor || !canSeeSensors || !zoneAllowed(sensor.zoneId)) return;
      setSensors((prev) => {
        const exists = prev.some((s) => s.sensorId === sensor.sensorId);
        return exists ? prev.map((s) => (s.sensorId === sensor.sensorId ? sensor : s)) : [...prev, sensor];
      });
    };

    const onZoneUpdate = (zone) => {
      if (!zone || !zoneAllowed(zone.zoneId)) return;
      setZones((prev) => prev.map((z) => (z.zoneId === zone.zoneId ? zone : z)));
    };

    const onWorkerUpdate = (worker) => {
      if (!worker || !canSeeWorkers || (!zoneAllowed(worker.currentZoneId || worker.assignedZoneId) && !zoneAllowed(worker.assignedZoneId))) return;
      setWorkers((prev) => {
        const exists = prev.some((w) => w.workerId === worker.workerId);
        return exists ? prev.map((w) => (w.workerId === worker.workerId ? worker : w)) : [...prev, worker];
      });
    };

    const onWorkerDeleted = ({ workerId }) => {
      if (!canSeeWorkers) return;
      setWorkers((prev) => prev.filter((w) => w.workerId !== workerId));
    };

    const onAlertNew = (alert) => {
      if (!alert || !canSeeAlerts || !zoneAllowed(alert.zoneId)) return;
      setAlerts((prev) => [alert, ...prev.filter((a) => a.alertId !== alert.alertId)].slice(0, 100));
    };

    const onAlertUpdate = (alert) => {
      if (!alert || !canSeeAlerts || !zoneAllowed(alert.zoneId)) return;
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
    const onMineReset = () => refreshAll();

    const onOperationsUpdate = ({ action, task, taskId }) => {
      if (!canSeeOps) return;
      if (action === 'deleted' && taskId) {
        setOperations((prev) => prev.filter((t) => t.taskId !== taskId));
      } else if (task && zoneAllowed(task.zoneId)) {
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
      if (socket.connected) return; // Socket.IO is delivering live deltas; avoid redundant HTTP polling
      refreshAll();
    }, 15000);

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
  }, [isAuthenticated, user, refreshAll, canSeeWorkers, canSeeAlerts, canSeeSensors, canSeeOps]);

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
        initialLoading,
        loadError,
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
