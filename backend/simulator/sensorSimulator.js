const Sensor = require('../models/Sensor');
const MineZone = require('../models/MineZone');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const SystemSetting = require('../models/SystemSetting');
const { ingestSensorReading } = require('../services/ingestionService');
const { makeId } = require('../services/hazardEngine');
const { emitEvent } = require('../sockets/socketManager');

let timerHandle = null;
let isRunning = false;
let currentScenario = 'NORMAL';
let intervalMs = 3000;
let manualOverrides = {};
let tickCount = 0;

const NORMAL_RANGES = {
  METHANE: [180, 460],
  CO: [4, 18],
  TEMPERATURE: [24.5, 29.5],
  HUMIDITY: [52, 68],
  DUST: [22, 65],
  AIR_QUALITY: [35, 78],
};

const ELEVATED_RANGES = {
  WARNING: {
    METHANE: [850, 1280],
    CO: [38, 72],
    TEMPERATURE: [34.5, 38.5],
    HUMIDITY: [78, 86],
    DUST: [130, 210],
    AIR_QUALITY: [155, 215],
  },
  CRITICAL: {
    METHANE: [1650, 2450],
    CO: [110, 185],
    TEMPERATURE: [41.0, 47.5],
    HUMIDITY: [88, 95],
    DUST: [275, 420],
    AIR_QUALITY: [265, 360],
  },
};

function randomBetween(min, max, decimals = 2) {
  const val = min + Math.random() * (max - min);
  return Number(val.toFixed(decimals));
}

function resolveBandForSensor(sensor, scenario) {
  if (scenario === 'NORMAL') return NORMAL_RANGES[sensor.category] || [10, 50];

  if (scenario === 'METHANE_WARNING') {
    if (sensor.category === 'METHANE' && (sensor.zoneId === 'ZONE-B' || sensor.zoneId === 'ZONE-C')) {
      return ELEVATED_RANGES.WARNING.METHANE;
    }
    return NORMAL_RANGES[sensor.category];
  }

  if (scenario === 'CO_WARNING') {
    if (sensor.category === 'CO') return ELEVATED_RANGES.WARNING.CO;
    return NORMAL_RANGES[sensor.category];
  }

  if (scenario === 'HIGH_TEMP') {
    if (sensor.category === 'TEMPERATURE' && (sensor.zoneId === 'ZONE-D' || sensor.zoneId === 'ZONE-B')) {
      return [38.5, 44.5];
    }
    return NORMAL_RANGES[sensor.category];
  }

  if (scenario === 'HIGH_DUST') {
    if (sensor.category === 'DUST' || sensor.category === 'AIR_QUALITY') {
      return ELEVATED_RANGES.CRITICAL[sensor.category];
    }
    return NORMAL_RANGES[sensor.category];
  }

  if (scenario === 'VENTILATION_FAILURE') {
    if (sensor.zoneId === 'ZONE-E' || sensor.zoneId === 'ZONE-B') {
      if (sensor.category === 'METHANE') return [1150, 1750];
      if (sensor.category === 'CO') return [55, 115];
      if (sensor.category === 'AIR_QUALITY') return [220, 310];
      if (sensor.category === 'TEMPERATURE') return [35.5, 41.2];
    }
    return NORMAL_RANGES[sensor.category];
  }

  if (scenario === 'MULTI_HAZARD' || scenario === 'CRITICAL') {
    if (sensor.zoneId === 'ZONE-B' || sensor.zoneId === 'ZONE-C' || sensor.zoneId === 'ZONE-D' || sensor.zoneId === 'ZONE-E') {
      return ELEVATED_RANGES.CRITICAL[sensor.category] || NORMAL_RANGES[sensor.category];
    }
    return ELEVATED_RANGES.WARNING[sensor.category] || NORMAL_RANGES[sensor.category];
  }

  if (scenario === 'WARNING') {
    if (sensor.zoneId === 'ZONE-B' || sensor.zoneId === 'ZONE-C') {
      return ELEVATED_RANGES.WARNING[sensor.category] || NORMAL_RANGES[sensor.category];
    }
    return NORMAL_RANGES[sensor.category];
  }

  return NORMAL_RANGES[sensor.category] || [10, 50];
}

async function runSimulationTick() {
  try {
    const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
    if (!settings || settings.dataMode !== 'SIMULATION' || !isRunning) {
      return;
    }

    tickCount += 1;
    const sensors = await Sensor.find().sort({ sensorId: 1 });
    const scenario = currentScenario;

    for (const sensor of sensors) {
      let nextValue;

      if (scenario === 'MANUAL' && manualOverrides[sensor.sensorId] !== undefined) {
        const target = Number(manualOverrides[sensor.sensorId]);
        const jitter = target === 0 ? 0 : (Math.random() - 0.5) * target * 0.015;
        nextValue = Number(Math.max(0, target + jitter).toFixed(2));
      } else {
        const [min, max] = resolveBandForSensor(sensor, scenario) || [10, 50];
        const mid = (min + max) / 2;
        const prev = sensor.latestValue || mid;
        const step = (mid - prev) * 0.48 + (Math.random() - 0.5) * (max - min) * 0.42;
        nextValue = Number(Math.max(0, Math.min(max * 1.08, Math.max(min * 0.92, prev + step))).toFixed(2));
      }

      await ingestSensorReading({
        sensorId: sensor.sensorId,
        value: nextValue,
        sourceType: 'SIMULATION',
        deviceId: `SIM-${sensor.zoneId}`,
        timestamp: new Date(),
      });
    }

    // If VENTILATION_FAILURE scenario is active, simulate fans offline in ZONE-E & ZONE-B
    if (scenario === 'VENTILATION_FAILURE') {
      await MineZone.updateMany(
        { zoneId: { $in: ['ZONE-E', 'ZONE-B'] } },
        { ventilationActive: false, fanSpeedPercent: 0, status: 'CRITICAL' }
      );
      const faultZones = await MineZone.find({ zoneId: { $in: ['ZONE-E', 'ZONE-B'] } });
      for (const z of faultZones) emitEvent('zone:update', z);
    }

    emitEvent('simulation:tick', getSimulatorStatus());
  } catch (err) {
    console.error('[Simulator] Tick error:', err.message);
  }
}

async function initSimulator() {
  const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
  if (settings) {
    currentScenario = settings.simulationScenario || 'NORMAL';
    intervalMs = settings.simulationIntervalMs || Number(process.env.SIMULATION_INTERVAL_MS) || 3000;
    if (settings.simulationRunning && settings.dataMode === 'SIMULATION') {
      await startSimulator();
    }
  }
}

async function startSimulator(customIntervalMs) {
  if (customIntervalMs !== undefined) {
    const parsedInterval = Number(customIntervalMs);
    if (!Number.isFinite(parsedInterval) || parsedInterval < 500) {
      const err = new Error('intervalMs must be a finite number >= 500.');
      err.status = 400;
      throw err;
    }
    intervalMs = Math.max(1000, Math.min(60000, parsedInterval));
  }
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  isRunning = true;
  await SystemSetting.findOneAndUpdate(
    { key: 'GLOBAL' },
    { simulationRunning: true, simulationIntervalMs: intervalMs, dataMode: 'SIMULATION' }
  );

  timerHandle = setInterval(runSimulationTick, intervalMs);
  emitEvent('simulation:status', getSimulatorStatus());
  return getSimulatorStatus();
}

async function stopSimulator() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
  isRunning = false;
  await SystemSetting.findOneAndUpdate({ key: 'GLOBAL' }, { simulationRunning: false });
  emitEvent('simulation:status', getSimulatorStatus());
  return getSimulatorStatus();
}

async function setScenario(scenario, overrides = null) {
  const valid = [
    'NORMAL',
    'WARNING',
    'CRITICAL',
    'MANUAL',
    'METHANE_WARNING',
    'CO_WARNING',
    'HIGH_TEMP',
    'HIGH_DUST',
    'VENTILATION_FAILURE',
    'MULTI_HAZARD',
  ];
  if (!valid.includes(scenario)) {
    const err = new Error(`Invalid scenario: ${scenario}`);
    err.status = 400;
    throw err;
  }
  const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
  if (settings?.dataMode === 'HARDWARE') {
    const err = new Error('Cannot run synthetic scenario while system is in HARDWARE mode. Switch to SIMULATION first.');
    err.status = 400;
    throw err;
  }
  currentScenario = scenario;
  if (overrides && typeof overrides === 'object') {
    manualOverrides = { ...manualOverrides, ...overrides };
  }
  await SystemSetting.findOneAndUpdate({ key: 'GLOBAL' }, { simulationScenario: scenario });

  if (scenario === 'VENTILATION_FAILURE') {
    const existingFault = await Alert.findOne({
      category: 'COMMUNICATION_FAILURE',
      status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
      createdAt: { $gte: new Date(Date.now() - 45000) },
    });
    if (!existingFault) {
      const faultAlert = await Alert.create({
        alertId: makeId('ALT'),
        category: 'COMMUNICATION_FAILURE',
        severity: 'CRITICAL',
        sensorId: 'FAN-ZONE-E',
        zoneId: 'ZONE-E',
        title: 'Simulated Ventilation Fan Failure (ZONE-E / ZONE-B)',
        message: '[DEMO] Simulated exhaust fan outage detected in Ventilation Chamber (ZONE-E) and Extraction Area (ZONE-B).',
        recommendedResponse: 'Switch to backup auxiliary fan circuit and monitor gas accumulation.',
        status: 'ACTIVE',
        autoActionTaken: 'Simulated backup fault alarm triggered',
        sourceType: 'SIMULATION',
      });
      emitEvent('alert:new', faultAlert);
    }
    const ctl = await ControlEvent.create({
      eventId: makeId('CTL'),
      targetType: 'VENTILATION_FAN',
      targetId: 'FAN-ZONE-E',
      zoneId: 'ZONE-E',
      action: 'DEACTIVATE',
      value: 0,
      mode: 'SIMULATION',
      triggeredBy: 'SIMULATOR_FAULT_SCENARIO',
      reason: 'Simulated ventilation failure scenario activated',
      hardwareDispatched: false,
    });
    emitEvent('control:update', { event: ctl });
  }

  const wasRunning = isRunning;
  if (!wasRunning) {
    isRunning = true;
    await runSimulationTick();
    isRunning = false;
  } else {
    await runSimulationTick();
  }

  emitEvent('simulation:status', getSimulatorStatus());
  return getSimulatorStatus();
}

async function setManualSensorValue(sensorId, value) {
  const numericValue = Number(value);
  if (!sensorId || !Number.isFinite(numericValue)) {
    const err = new Error('sensorId and finite numeric value are required.');
    err.status = 400;
    throw err;
  }
  const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
  if (settings?.dataMode === 'HARDWARE') {
    const err = new Error('Cannot inject manual simulation value while system is in HARDWARE mode.');
    err.status = 400;
    throw err;
  }
  manualOverrides[sensorId] = numericValue;
  currentScenario = 'MANUAL';
  await SystemSetting.findOneAndUpdate({ key: 'GLOBAL' }, { simulationScenario: 'MANUAL' });

  const result = await ingestSensorReading({
    sensorId,
    value: numericValue,
    sourceType: 'SIMULATION',
    deviceId: 'SIM-MANUAL',
    timestamp: new Date(),
  });

  emitEvent('simulation:status', getSimulatorStatus());
  return { status: getSimulatorStatus(), result };
}

async function setSimulationSpeed(newIntervalMs) {
  const parsedInterval = Number(newIntervalMs);
  if (!Number.isFinite(parsedInterval) || parsedInterval < 500) {
    const err = new Error('intervalMs must be a finite number >= 500.');
    err.status = 400;
    throw err;
  }
  intervalMs = Math.max(1000, Math.min(60000, parsedInterval));
  if (isRunning) {
    await startSimulator(intervalMs);
  } else {
    await SystemSetting.findOneAndUpdate({ key: 'GLOBAL' }, { simulationIntervalMs: intervalMs });
    emitEvent('simulation:status', getSimulatorStatus());
  }
  return getSimulatorStatus();
}

async function resetSimulator() {
  manualOverrides = {};
  currentScenario = 'NORMAL';
  tickCount = 0;
  await SystemSetting.findOneAndUpdate(
    { key: 'GLOBAL' },
    { simulationScenario: 'NORMAL', dataMode: 'SIMULATION', simulationRunning: true }
  );
  await startSimulator(3000);
  await runSimulationTick();
  return getSimulatorStatus();
}

function getSimulatorStatus() {
  return {
    running: isRunning,
    scenario: currentScenario,
    intervalMs,
    tickCount,
    manualOverrides,
  };
}

module.exports = {
  initSimulator,
  startSimulator,
  stopSimulator,
  setScenario,
  setManualSensorValue,
  setSimulationSpeed,
  resetSimulator,
  runSimulationTick,
  getSimulatorStatus,
};
