const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const Device = require('../models/Device');
const SystemSetting = require('../models/SystemSetting');
const { evaluateReadingSeverity, evaluateZoneAndSafety } = require('./hazardEngine');
const { emitEvent } = require('../sockets/socketManager');

function calibrateFromRawAdc(sensor, rawAdc) {
  const slope = sensor.calibration?.slope ?? 1;
  const intercept = sensor.calibration?.intercept ?? 0;
  const val = Math.max(0, Number((rawAdc * slope + intercept).toFixed(2)));
  return val;
}

function rawAdcFromValue(sensor, value) {
  const slope = sensor.calibration?.slope || 1;
  const intercept = sensor.calibration?.intercept || 0;
  return Math.max(0, Math.round((value - intercept) / slope));
}

/**
 * Common sensor ingestion service shared by BOTH:
 * 1) Sensor Simulator (sourceType: "SIMULATION")
 * 2) ESP32 Hardware REST/MQTT Endpoint (sourceType: "HARDWARE")
 */
async function ingestSensorReading({
  sensorId,
  value,
  rawAdc,
  sourceType = 'SIMULATION',
  deviceId = 'SIM-NODE',
  timestamp = new Date(),
  connectionStatus = 'ONLINE',
  forceMalfunction = false,
}) {
  const sensor = await Sensor.findOne({ sensorId });
  if (!sensor) {
    const err = new Error(`Sensor not found: ${sensorId}`);
    err.status = 400;
    throw err;
  }

  const settings = await SystemSetting.findOne({ key: 'GLOBAL' });
  const parsedTime = timestamp ? new Date(timestamp) : new Date();
  if (Number.isNaN(parsedTime.getTime())) {
    const err = new Error('Invalid timestamp value provided.');
    err.status = 400;
    throw err;
  }

  let computedValue = value;
  let computedRaw = rawAdc;

  if (computedValue === undefined || computedValue === null) {
    if (computedRaw !== undefined && computedRaw !== null) {
      const numericRaw = Number(computedRaw);
      if (!Number.isFinite(numericRaw) || numericRaw < 0) {
        const err = new Error('rawAdc must be a valid non-negative number.');
        err.status = 400;
        throw err;
      }
      computedValue = calibrateFromRawAdc(sensor, numericRaw);
    } else {
      const err = new Error('Either calibrated value or rawAdc must be provided.');
      err.status = 400;
      throw err;
    }
  } else {
    const numericVal = Number(computedValue);
    if (!Number.isFinite(numericVal)) {
      const err = new Error('Sensor reading value must be a finite number.');
      err.status = 400;
      throw err;
    }
    computedValue = Number(numericVal.toFixed(2));
    if (computedRaw === undefined || computedRaw === null) {
      computedRaw = rawAdcFromValue(sensor, computedValue);
    } else {
      const numericRaw = Number(computedRaw);
      if (!Number.isFinite(numericRaw) || numericRaw < 0) {
        const err = new Error('rawAdc must be a valid non-negative number.');
        err.status = 400;
        throw err;
      }
      computedRaw = Math.round(numericRaw);
    }
  }

  sensor.connectionStatus = connectionStatus;
  sensor.sourceMode = sourceType;
  sensor.deviceId = deviceId;
  sensor.latestValue = computedValue;
  sensor.latestRawAdc = computedRaw;
  sensor.lastUpdated = parsedTime;
  sensor.status = forceMalfunction
    ? 'MALFUNCTION'
    : evaluateReadingSeverity(sensor, computedValue, settings?.demoThresholds);

  await sensor.save();

  const reading = await SensorReading.create({
    sensorId: sensor.sensorId,
    zoneId: sensor.zoneId,
    category: sensor.category,
    deviceId,
    sourceType,
    value: computedValue,
    rawAdc: computedRaw,
    unit: sensor.unit,
    status: sensor.status,
    calibrationMeta: {
      slope: sensor.calibration?.slope ?? 1,
      intercept: sensor.calibration?.intercept ?? 0,
      isCalibrated: sensor.calibration?.isCalibrated ?? true,
      disclaimer:
        sourceType === 'SIMULATION'
          ? 'Simulated reading using demo calibration curve (not real gas measurement)'
          : 'Hardware reading converted via configured sensor calibration curve',
    },
    timestamp: parsedTime,
  });

  emitEvent('sensor:update', {
    sensor: sensor.toObject(),
    reading: reading.toObject(),
  });

  emitEvent('sensor:telemetry', {
    sensorId: sensor.sensorId,
    zoneId: sensor.zoneId,
    type: sensor.category.toLowerCase(),
    value: computedValue,
    unit: sensor.unit,
    status: sensor.status.toLowerCase(),
    source: sourceType.toLowerCase(),
    timestamp: parsedTime.toISOString(),
  });

  const safetyOutcome = await evaluateZoneAndSafety(sensor.zoneId, sourceType, sensor);

  return { sensor, reading, safetyOutcome };
}

/**
 * Ingests an aggregated ESP32 multi-sensor payload:
 * {
 *   deviceId: "ESP32-MINE-01",
 *   zoneId: "ZONE-A",
 *   temperature: 32.5,
 *   humidity: 65,
 *   methaneRaw: 1200,
 *   carbonMonoxideRaw: 850,
 *   dust: 45,
 *   timestamp: "ISO-8601"
 * }
 */
async function ingestEsp32Payload(payload, sourceType = 'HARDWARE') {
  const {
    deviceId,
    sensorId,
    zoneId,
    temperature,
    humidity,
    methane,
    methaneRaw,
    carbonMonoxide,
    carbonMonoxideRaw,
    dust,
    dustRaw,
    airQuality,
    airQualityRaw,
    sensors: explicitSensors,
    strictZoneOnly = false,
    timestamp,
  } = payload;

  if (deviceId) {
    await Device.findOneAndUpdate(
      { deviceId },
      {
        status: 'ONLINE',
        lastCommunication: new Date(),
        mode: sourceType,
      }
    );
  }

  // Batch array format: { sensors: [{ sensorId, value, rawAdc }] }
  if (Array.isArray(explicitSensors) && explicitSensors.length > 0) {
    const batchResults = [];
    for (const item of explicitSensors) {
      if (!item.sensorId) continue;
      const r = await ingestSensorReading({
        sensorId: item.sensorId,
        value: item.value,
        rawAdc: item.rawAdc,
        sourceType,
        deviceId: deviceId || 'ESP32-WOKWI-01',
        timestamp,
      });
      batchResults.push(r);
    }
    return batchResults;
  }

  // If a specific sensorId and single value/rawAdc are provided directly
  if (sensorId && (payload.value !== undefined || payload.rawAdc !== undefined)) {
    const res = await ingestSensorReading({
      sensorId,
      value: payload.value,
      rawAdc: payload.rawAdc,
      sourceType,
      deviceId: deviceId || 'ESP32-WOKWI-01',
      timestamp,
    });
    return [res];
  }

  const results = [];
  const allSensors = await Sensor.find().sort({ sensorId: 1 });
  const targetZoneSensors = !zoneId || zoneId === 'ALL' ? allSensors : allSensors.filter((s) => s.zoneId === zoneId);

  const mappings = [
    { category: 'TEMPERATURE', value: temperature },
    { category: 'HUMIDITY', value: humidity },
    { category: 'METHANE', value: methane, rawAdc: methaneRaw },
    { category: 'CO', value: carbonMonoxide, rawAdc: carbonMonoxideRaw },
    { category: 'DUST', value: dust, rawAdc: dustRaw },
    { category: 'AIR_QUALITY', value: airQuality, rawAdc: airQualityRaw },
  ];

  for (const m of mappings) {
    if (m.value === undefined && m.rawAdc === undefined) continue;

    let matchedSensors = [];
    if (!zoneId || zoneId === 'ALL') {
      // Single Wokwi station feeding all matching sensors across the mine
      matchedSensors = allSensors.filter((s) => s.category === m.category);
    } else {
      matchedSensors = targetZoneSensors.filter((s) => s.category === m.category);
      if (matchedSensors.length === 0 && !strictZoneOnly) {
        // Fallback to primary sensor of that category across the mine so no Wokwi sensor channel is dropped
        const primary = allSensors.find((s) => s.category === m.category);
        if (primary) matchedSensors = [primary];
      }
    }

    for (const targetSensor of matchedSensors) {
      const res = await ingestSensorReading({
        sensorId: targetSensor.sensorId,
        value: m.value,
        rawAdc: m.rawAdc,
        sourceType,
        deviceId: deviceId || 'ESP32-WOKWI-01',
        timestamp,
      });
      results.push(res);
    }
  }

  return results;
}

module.exports = {
  ingestSensorReading,
  ingestEsp32Payload,
  calibrateFromRawAdc,
  rawAdcFromValue,
};
