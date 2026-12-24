const Sensor = require('../models/Sensor');
const MineZone = require('../models/MineZone');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const SystemSetting = require('../models/SystemSetting');
const { emitEvent } = require('../sockets/socketManager');

const CATEGORY_TO_ALERT = {
  METHANE: {
    category: 'METHANE_WARNING',
    title: 'Elevated Methane (CH4) Concentration',
    response: 'Activate zone exhaust ventilation at 100%, suspend cutting operations, and verify personnel evacuation status.',
  },
  CO: {
    category: 'CO_WARNING',
    title: 'Elevated Carbon Monoxide (CO) Level',
    response: 'Engage emergency ventilation scrubbers, alert safety officer, and dispatch self-rescuer inspection.',
  },
  TEMPERATURE: {
    category: 'HIGH_TEMPERATURE',
    title: 'Abnormal Underground Temperature Rise',
    response: 'Increase airflow cooling, inspect electrical switchgear/machinery for overheating, and monitor strata heat.',
  },
  HUMIDITY: {
    category: 'SENSOR_MALFUNCTION',
    title: 'High Moisture / Condensation Risk',
    response: 'Inspect tunnel dewatering pumps and check electronics enclosure seals for condensation.',
  },
  DUST: {
    category: 'HIGH_DUST',
    title: 'High Airborne Coal Dust Concentration',
    response: 'Activate water-spray suppression and increase local ventilation fan speed.',
  },
  AIR_QUALITY: {
    category: 'SENSOR_MALFUNCTION',
    title: 'Degraded Underground Air Quality Index',
    response: 'Increase fresh-air intake flow and check diesel/dust particulate scrubbers.',
  },
};

function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

const HYSTERESIS_RATIO = Number(process.env.ALERT_HYSTERESIS_RATIO ?? 0.05);
const STALE_TIMEOUT_MS = Number(process.env.SENSOR_STALE_TIMEOUT_MS ?? 45000);
let watchdogHandle = null;

function evaluateReadingSeverity(sensor, value, globalThresholds) {
  if (sensor.connectionStatus === 'OFFLINE') return 'OFFLINE';
  if (sensor.status === 'MALFUNCTION') return 'MALFUNCTION';

  const catThresh = globalThresholds?.[sensor.category];
  const warning = sensor.thresholds?.warning ?? catThresh?.warning ?? 999999;
  const critical = sensor.thresholds?.critical ?? catThresh?.critical ?? 999999;

  const prevStatus = sensor.status || 'NORMAL';
  const critClear = critical * (1 - HYSTERESIS_RATIO);
  const warnClear = warning * (1 - HYSTERESIS_RATIO);

  if (value >= critical) return 'CRITICAL';
  if (prevStatus === 'CRITICAL' && value >= critClear) return 'CRITICAL';
  if (value >= warning) return 'WARNING';
  if ((prevStatus === 'WARNING' || prevStatus === 'CRITICAL') && value >= warnClear) return 'WARNING';
  return 'NORMAL';
}

async function evaluateZoneAndSafety(zoneId, sourceType = 'SIMULATION', triggeringSensor = null) {
  const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
  const zoneSensors = await Sensor.find({ zoneId });
  const zone = await MineZone.findOne({ zoneId });
  if (!zone) return null;

  let worstStatus = 'NORMAL';
  for (const s of zoneSensors) {
    if (s.status === 'CRITICAL') {
      worstStatus = 'CRITICAL';
      break;
    }
    if (s.status === 'WARNING' || s.status === 'MALFUNCTION' || (s.status === 'OFFLINE' && s.deviceId !== 'AWAITING-WOKWI')) {
      worstStatus = 'WARNING';
    }
  }

  const prevZoneStatus = zone.status;
  zone.status = worstStatus;

  // Real-time alert lifecycle: keep at most ONE active alert per hazard sensor and auto-resolve when NORMAL/OFFLINE
  let createdAlert = null;
  if (triggeringSensor) {
    if (triggeringSensor.status === 'WARNING' || triggeringSensor.status === 'CRITICAL') {
      const meta = CATEGORY_TO_ALERT[triggeringSensor.category] || {
        category: 'SENSOR_MALFUNCTION',
        title: 'Sensor Anomaly Detected',
        response: 'Inspect sensor node and local mine atmosphere immediately.',
      };

      const thresholdUsed =
        triggeringSensor.status === 'CRITICAL'
          ? triggeringSensor.thresholds.critical
          : triggeringSensor.thresholds.warning;

      let autoActionTaken = 'Monitoring & Dashboard Alert';
      if (settings?.autoSafetyEnabled) {
        const lockedInHardware = (settings?.dataMode || 'SIMULATION') === 'HARDWARE' && settings?.hardwareCommandLock !== false;
        if (lockedInHardware) {
          autoActionTaken =
            triggeringSensor.status === 'CRITICAL'
              ? `Fail-safe active (${zoneId}): fan 100% & alarm held ON; manual shutdown locked`
              : `Fail-safe active (${zoneId}): fan boost 75% held ON; manual shutdown locked`;
        } else if (triggeringSensor.status === 'CRITICAL') {
          autoActionTaken = `Auto-activated ${zoneId} ventilation fan (100%) & simulated alarm buzzer`;
        } else {
          autoActionTaken = `Boosted ${zoneId} ventilation fan (75%)`;
        }
      }

      const openAlerts = await Alert.find({
        sensorId: triggeringSensor.sensorId,
        status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
      }).sort({ createdAt: -1 });

      const newMessage = `${triggeringSensor.name} [${triggeringSensor.sensorId}] reported ${triggeringSensor.latestValue} ${triggeringSensor.unit} (raw ADC: ${triggeringSensor.latestRawAdc}) — ${triggeringSensor.status} threshold (${thresholdUsed} ${triggeringSensor.unit}).`;

      if (openAlerts.length === 0) {
        createdAlert = await Alert.create({
          alertId: makeId('ALT'),
          category: meta.category,
          severity: triggeringSensor.status,
          sensorId: triggeringSensor.sensorId,
          zoneId,
          title: `${meta.title} (${zoneId})`,
          message: newMessage,
          triggerValue: triggeringSensor.latestValue,
          unit: triggeringSensor.unit,
          thresholdUsed,
          recommendedResponse: meta.response,
          status: 'ACTIVE',
          autoActionTaken,
          sourceType,
        });

        emitEvent('alert:new', createdAlert);
      } else {
        const primary = openAlerts[0];
        // Clean up any duplicate open alerts for this same sensor
        for (let i = 1; i < openAlerts.length; i++) {
          const dup = openAlerts[i];
          dup.status = 'RESOLVED';
          dup.resolvedBy = 'AUTO_SYSTEM_DEDUP';
          dup.resolvedAt = new Date();
          await dup.save();
          emitEvent('alert:update', dup);
        }

        const escalated = primary.severity === 'WARNING' && triggeringSensor.status === 'CRITICAL';
        const valChanged = Math.abs((primary.triggerValue ?? 0) - triggeringSensor.latestValue) >= 0.01;
        if (primary.severity !== triggeringSensor.status || valChanged || primary.sourceType !== sourceType) {
          primary.severity = triggeringSensor.status;
          primary.title = `${meta.title} (${zoneId})`;
          primary.message = newMessage;
          primary.triggerValue = triggeringSensor.latestValue;
          primary.thresholdUsed = thresholdUsed;
          primary.autoActionTaken = autoActionTaken;
          primary.sourceType = sourceType;
          if (escalated) {
            primary.status = 'ACTIVE';
          }
          await primary.save();
          emitEvent('alert:update', primary);
        }
        createdAlert = primary;
      }
    } else if (triggeringSensor.status === 'NORMAL') {
      const openAlerts = await Alert.find({
        sensorId: triggeringSensor.sensorId,
        status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
        category: { $ne: 'COMMUNICATION_FAILURE' },
      });
      for (const openAlert of openAlerts) {
        openAlert.status = 'RESOLVED';
        openAlert.resolvedBy = 'AUTO_SYSTEM_RECOVERY';
        openAlert.resolvedAt = new Date();
        await openAlert.save();
        emitEvent('alert:update', openAlert);
      }

      // Also resolve any communication-loss alert now that healthy readings resumed
      const commAlerts = await Alert.find({
        sensorId: `${triggeringSensor.sensorId}-LINK`,
        category: 'COMMUNICATION_FAILURE',
        status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
      });
      for (const commAlert of commAlerts) {
        commAlert.status = 'RESOLVED';
        commAlert.resolvedBy = 'AUTO_SYSTEM_RECOVERY';
        commAlert.resolvedAt = new Date();
        await commAlert.save();
        emitEvent('alert:update', commAlert);
      }
    } else if (triggeringSensor.status === 'OFFLINE' || triggeringSensor.status === 'MALFUNCTION') {
      // NEVER auto-resolve active gas/hazard alerts when a sensor goes OFFLINE or MALFUNCTION.
      // Instead raise a separate sensor-lost/fault alarm so operators know telemetry is blind.
      if (triggeringSensor.deviceId !== 'AWAITING-WOKWI') {
        const linkKey = `${triggeringSensor.sensorId}-LINK`;
        const existingLinkAlert = await Alert.findOne({
          sensorId: linkKey,
          category: 'COMMUNICATION_FAILURE',
          status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
        });
        if (!existingLinkAlert) {
          const isFault = triggeringSensor.status === 'MALFUNCTION';
          const lostAlert = await Alert.create({
            alertId: makeId('ALT'),
            category: 'COMMUNICATION_FAILURE',
            severity: 'WARNING',
            sensorId: linkKey,
            zoneId,
            title: isFault
              ? `Sensor Malfunction Detected (${triggeringSensor.sensorId} · ${zoneId})`
              : `Sensor Communication Lost (${triggeringSensor.sensorId} · ${zoneId})`,
            message: `${triggeringSensor.name} [${triggeringSensor.sensorId}] reported ${triggeringSensor.status}. Any active hazard alert on this sensor remains OPEN until verified normal.`,
            recommendedResponse: 'Inspect ESP32 power/wiring, check WiFi gateway heartbeat, and verify tunnel atmosphere manually with a handheld detector.',
            status: 'ACTIVE',
            autoActionTaken: 'Held existing gas alerts open & raised sensor-lost warning',
            sourceType,
          });
          emitEvent('alert:new', lostAlert);
        }
      }
    }
  }

  // Automatic fail-safe safety control response:
  // Even when hardwareCommandLock is enabled in HARDWARE mode, emergency ventilation & alarms remain ON.
  const controlEvents = [];
  if (settings?.autoSafetyEnabled) {
    const controlMode = settings.dataMode || 'SIMULATION';
    const hardwareLocked = controlMode === 'HARDWARE' && settings.hardwareCommandLock !== false;
    const hardwareDispatched = controlMode === 'HARDWARE' && !hardwareLocked;

    if (worstStatus === 'CRITICAL' && (!zone.ventilationActive || zone.fanSpeedPercent < 100 || !zone.buzzerActive)) {
      zone.ventilationActive = true;
      zone.fanSpeedPercent = 100;
      zone.buzzerActive = true;

      const fanEvt = await ControlEvent.create({
        eventId: makeId('CTL'),
        targetType: 'VENTILATION_FAN',
        targetId: `FAN-${zoneId}`,
        zoneId,
        action: 'ACTIVATE',
        value: 100,
        mode: controlMode,
        triggeredBy: 'AUTO_SAFETY_ENGINE',
        reason: hardwareLocked
          ? `Critical hazard fail-safe in ${zoneId} — ventilation held at 100% (manual override locked)`
          : `Automatic critical hazard response in ${zoneId}`,
        alertId: createdAlert?.alertId || null,
        hardwareDispatched: controlMode === 'HARDWARE' ? true : hardwareDispatched,
      });
      const buzzerEvt = await ControlEvent.create({
        eventId: makeId('CTL'),
        targetType: 'ALARM_BUZZER',
        targetId: `BUZZER-${zoneId}`,
        zoneId,
        action: 'ACTIVATE',
        value: 1,
        mode: controlMode,
        triggeredBy: 'AUTO_SAFETY_ENGINE',
        reason: hardwareLocked
          ? `Critical hazard fail-safe in ${zoneId} — alarm buzzer held ON (manual silence locked)`
          : `Automatic critical evacuation warning buzzer in ${zoneId}`,
        alertId: createdAlert?.alertId || null,
        hardwareDispatched: controlMode === 'HARDWARE' ? true : hardwareDispatched,
      });
      controlEvents.push(fanEvt, buzzerEvt);
    } else if (worstStatus === 'WARNING' && (!zone.ventilationActive || zone.fanSpeedPercent < 75)) {
      zone.ventilationActive = true;
      zone.fanSpeedPercent = Math.max(zone.fanSpeedPercent || 0, 75);

      const fanEvt = await ControlEvent.create({
        eventId: makeId('CTL'),
        targetType: 'VENTILATION_FAN',
        targetId: `FAN-${zoneId}`,
        zoneId,
        action: 'SET_SPEED',
        value: zone.fanSpeedPercent,
        mode: controlMode,
        triggeredBy: 'AUTO_SAFETY_ENGINE',
        reason: hardwareLocked
          ? `Warning hazard fail-safe in ${zoneId} — ventilation boosted to ${zone.fanSpeedPercent}% (manual override locked)`
          : `Automatic warning-level ventilation boost in ${zoneId}`,
        alertId: createdAlert?.alertId || null,
        hardwareDispatched: controlMode === 'HARDWARE' ? true : hardwareDispatched,
      });
      controlEvents.push(fanEvt);
    } else if (worstStatus === 'NORMAL' && prevZoneStatus !== 'NORMAL' && !hardwareLocked) {
      zone.ventilationActive = false;
      zone.fanSpeedPercent = 25;
      zone.buzzerActive = false;

      const fanEvt = await ControlEvent.create({
        eventId: makeId('CTL'),
        targetType: 'VENTILATION_FAN',
        targetId: `FAN-${zoneId}`,
        zoneId,
        action: 'DEACTIVATE',
        value: 25,
        mode: controlMode,
        triggeredBy: 'AUTO_SAFETY_ENGINE',
        reason: `Atmosphere returned to NORMAL in ${zoneId}; returning fan to baseline idle`,
        hardwareDispatched,
      });
      controlEvents.push(fanEvt);
    }
  }

  await zone.save();
  emitEvent('zone:update', zone);
  for (const evt of controlEvents) {
    emitEvent('control:update', { event: evt, zone });
  }

  return { zone, createdAlert, controlEvents };
}

/**
 * Reconciles unresolved alerts with current live sensor statuses:
 * - Resolves stale alerts for sensors currently NORMAL or OFFLINE
 * - Resolves stale SIMULATION alerts if system is currently in HARDWARE mode
 * - Collapses duplicate open alerts per sensor to at most 1 current alert
 */
async function reconcileActiveAlertsWithSensors() {
  const [sensors, settings, openAlerts] = await Promise.all([
    Sensor.find(),
    SystemSetting.findOne({ key: 'GLOBAL' }),
    Alert.find({ status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] } }).sort({ createdAt: -1 }),
  ]);

  const sensorMap = Object.fromEntries(sensors.map((s) => [s.sensorId, s]));
  const isHardwareMode = settings?.dataMode === 'HARDWARE';
  const keptBySensor = new Set();
  let resolvedCount = 0;

  for (const alert of openAlerts) {
    const sensor = sensorMap[alert.sensorId];
    // Preserve COMMUNICATION_FAILURE sensor-lost alerts and alerts for OFFLINE/MALFUNCTION sensors
    if (alert.category === 'COMMUNICATION_FAILURE') continue;
    if (sensor && (sensor.status === 'OFFLINE' || sensor.status === 'MALFUNCTION')) continue;

    const sensorInHazard = sensor && (sensor.status === 'WARNING' || sensor.status === 'CRITICAL');
    const modeMismatch = isHardwareMode && alert.sourceType === 'SIMULATION';
    const duplicateForSensor = keptBySensor.has(alert.sensorId);

    if ((sensor && sensor.status === 'NORMAL') || modeMismatch || duplicateForSensor) {
      alert.status = 'RESOLVED';
      alert.resolvedBy = 'AUTO_SYSTEM_RECOVERY';
      alert.resolvedAt = new Date();
      await alert.save();
      resolvedCount++;
    } else if (sensorInHazard) {
      keptBySensor.add(alert.sensorId);
      if (alert.severity !== sensor.status) {
        alert.severity = sensor.status;
        alert.triggerValue = sensor.latestValue;
        await alert.save();
      }
    }
  }

  return resolvedCount;
}

async function checkStaleSensors(timeoutMs = STALE_TIMEOUT_MS) {
  const cutoff = new Date(Date.now() - timeoutMs);
  const staleSensors = await Sensor.find({
    connectionStatus: 'ONLINE',
    deviceId: { $ne: 'AWAITING-WOKWI' },
    lastUpdated: { $lt: cutoff },
  });

  for (const sensor of staleSensors) {
    sensor.connectionStatus = 'OFFLINE';
    sensor.status = 'OFFLINE';
    await sensor.save();
    emitEvent('sensor:update', { sensor: sensor.toObject() });
    await evaluateZoneAndSafety(sensor.zoneId, sensor.sourceMode || 'HARDWARE', sensor);
  }
  return staleSensors.length;
}

function startHeartbeatWatchdog(intervalMs = 15000) {
  if (watchdogHandle) clearInterval(watchdogHandle);
  watchdogHandle = setInterval(() => {
    checkStaleSensors().catch((err) => {
      console.error('[Watchdog] Stale sensor check error:', err.message);
    });
  }, intervalMs);
  if (typeof watchdogHandle.unref === 'function') watchdogHandle.unref();
  return watchdogHandle;
}

function stopHeartbeatWatchdog() {
  if (watchdogHandle) {
    clearInterval(watchdogHandle);
    watchdogHandle = null;
  }
}

module.exports = {
  evaluateReadingSeverity,
  evaluateZoneAndSafety,
  reconcileActiveAlertsWithSensors,
  checkStaleSensors,
  startHeartbeatWatchdog,
  stopHeartbeatWatchdog,
  makeId,
};
