/**
 * Bidirectional JavaScript <-> Unity WebGL Communication Bridge
 *
 * React -> Unity commands (SendMessage('MineTwinBridge', method, payload)):
 *   - UpdateSensorData
 *   - UpdateWorkerData
 *   - UpdateFanStatus
 *   - FocusZone
 *   - FocusSensor
 *   - SetVisualizationLayers
 *   - ResetCamera
 *   - SetViewMode
 *   - OnFullStateSync
 *
 * Unity -> React events (window.MineTwinUnityBridge):
 *   - OnSensorSelected
 *   - OnWorkerSelected
 *   - OnFanSelected
 *   - OnZoneSelected
 *   - OnUnityReady
 *   - OnUnityError
 */

class MineTwinBridge {
  constructor() {
    this.unityInstance = null;
    this.listeners = new Set();
    this.ready = false;
    this.installGlobalReceiver();
  }

  installGlobalReceiver() {
    if (typeof window === 'undefined') return;
    const emitReady = () => {
      this.ready = true;
      this.notify({ type: 'UNITY_READY' });
    };
    const emitError = (data) => {
      this.notify({ type: 'UNITY_ERROR', payload: this.safeParse(data) });
    };
    const emitSensor = (data) => {
      this.notify({ type: 'SENSOR_SELECTED', payload: this.safeParse(data) });
    };
    const emitWorker = (data) => {
      this.notify({ type: 'WORKER_SELECTED', payload: this.safeParse(data) });
    };
    const emitFan = (data) => {
      this.notify({ type: 'FAN_SELECTED', payload: this.safeParse(data) });
    };
    const emitZone = (data) => {
      this.notify({ type: 'ZONE_SELECTED', payload: this.safeParse(data) });
    };

    window.MineTwinUnityBridge = {
      OnUnityReady: emitReady,
      onUnityReady: emitReady,
      OnUnityError: emitError,
      OnSensorSelected: emitSensor,
      onSensorSelected: emitSensor,
      OnWorkerSelected: emitWorker,
      onWorkerSelected: emitWorker,
      OnFanSelected: emitFan,
      OnZoneSelected: emitZone,
      onZoneSelected: emitZone,
      onUnityEvent: (data) => this.notify({ type: 'UNITY_EVENT', payload: this.safeParse(data) }),
    };
  }

  safeParse(data) {
    if (typeof data === 'string') {
      try {
        return JSON.parse(data);
      } catch {
        return { raw: data };
      }
    }
    return data || {};
  }

  setUnityInstance(instance) {
    this.unityInstance = instance;
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify(event) {
    for (const cb of this.listeners) {
      try {
        cb(event);
      } catch (err) {
        console.error('[UnityBridge] Listener error:', err);
      }
    }
  }

  send(method, payload = '') {
    if (!this.unityInstance) return false;
    try {
      const arg = typeof payload === 'string' ? payload : JSON.stringify(payload);
      this.unityInstance.SendMessage('MineTwinBridge', method, arg);
      return true;
    } catch (err) {
      console.warn(`[UnityBridge] SendMessage(${method}) skipped:`, err.message);
      return false;
    }
  }

  syncState(state) {
    return this.send('OnFullStateSync', state);
  }

  updateSensorData(sensorOrList) {
    return this.send('UpdateSensorData', Array.isArray(sensorOrList) ? { sensors: sensorOrList } : sensorOrList);
  }

  updateWorkerData(workerOrList) {
    return this.send('UpdateWorkerData', Array.isArray(workerOrList) ? { workers: workerOrList } : workerOrList);
  }

  updateFanStatus(zoneOrFan) {
    return this.send('UpdateFanStatus', zoneOrFan);
  }

  focusZone(zoneId) {
    return this.send('FocusZone', zoneId);
  }

  focusSensor(sensorId) {
    return this.send('FocusSensor', sensorId);
  }

  setVisualizationLayers(layers) {
    return this.send('SetVisualizationLayers', layers);
  }

  resetCamera() {
    return this.send('ResetCamera', '');
  }

  setViewMode(mode) {
    return this.send('SetViewMode', mode);
  }

  focusTarget(type, id) {
    return this.send('FocusTarget', { type, id });
  }
}

export const unityBridge = new MineTwinBridge();
