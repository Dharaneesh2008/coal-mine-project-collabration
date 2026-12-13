const bcrypt = require('bcryptjs');
const User = require('../models/User');
const MineZone = require('../models/MineZone');
const Sensor = require('../models/Sensor');
const SensorReading = require('../models/SensorReading');
const Worker = require('../models/Worker');
const RfidEvent = require('../models/RfidEvent');
const Alert = require('../models/Alert');
const ControlEvent = require('../models/ControlEvent');
const Device = require('../models/Device');
const SystemSetting = require('../models/SystemSetting');
const OperationalTask = require('../models/OperationalTask');
const Equipment = require('../models/Equipment');
const Role = require('../models/Role');
const AuditLog = require('../models/AuditLog');
const { DEFAULT_ROLE_DEFINITIONS } = require('../utils/rbacConfig');
const { reconcileActiveAlertsWithSensors } = require('../services/hazardEngine');

async function seedDatabaseIfEmpty() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    console.log('[Seed] Database already populated. Skipping initial seed.');
    return false;
  }

  console.log('[Seed] Populating demonstration database...');

  // 1. System Settings
  await SystemSetting.create({
    key: 'GLOBAL',
    dataMode: 'SIMULATION',
    simulationScenario: 'NORMAL',
    simulationRunning: true,
    simulationIntervalMs: Number(process.env.SIMULATION_INTERVAL_MS) || 3000,
    autoSafetyEnabled: true,
    hardwareCommandLock: true,
  });

  // 2. Demo Users (safely migrated & expanded across all 7 RBAC roles in ensureDigitalTwinSync)
  const demoPasswordHash = await bcrypt.hash('MineTwin@2026', 10);
  await User.insertMany([
    {
      name: 'Vikram Deshmukh',
      email: 'superadmin@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Super Admin',
      department: 'Executive Mine Control',
      badgeId: 'ADM-001',
      assignedZones: ['ALL'],
    },
    {
      name: 'Ananya Sharma',
      email: 'admin@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Mine Manager',
      department: 'Operations & Asset Management',
      badgeId: 'MGR-002',
      assignedZones: ['ALL'],
    },
    {
      name: 'Rajesh Kulkarni',
      email: 'safety@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Safety Officer',
      department: 'Gas & Hazard Compliance',
      badgeId: 'SAF-003',
      assignedZones: ['ALL'],
    },
    {
      name: 'Mahesh Verma',
      email: 'supervisor@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Mine Supervisor',
      department: 'Underground Shift Operations',
      badgeId: 'SUP-004',
      assignedZones: ['ZONE-A', 'ZONE-B'],
    },
  ]);

  // 3. 5 Mine Zones (aligned with Unity 3D coordinates)
  const zones = [
    {
      zoneId: 'ZONE-A',
      name: 'Main Portal & Haulage Tunnel',
      sector: 'North Entry Drift',
      depthMeters: 120,
      status: 'NORMAL',
      ventilationActive: false,
      fanSpeedPercent: 30,
      buzzerActive: false,
      activeWorkersCount: 3,
      coordinates: { x: 0, y: 0, z: 12 },
      description: 'Primary underground access tunnel, RFID portal checkpoint, and main conveyor haulage.',
    },
    {
      zoneId: 'ZONE-B',
      name: 'Coal Face Extraction Chamber',
      sector: 'East Seam Face 1',
      depthMeters: 240,
      status: 'NORMAL',
      ventilationActive: true,
      fanSpeedPercent: 45,
      buzzerActive: false,
      activeWorkersCount: 5,
      coordinates: { x: 18, y: 0, z: 32 },
      description: 'Active continuous miner face with high methane & dust monitoring priority.',
    },
    {
      zoneId: 'ZONE-C',
      name: 'West Ventilation & Sump Drift',
      sector: 'West Return Airway',
      depthMeters: 210,
      status: 'NORMAL',
      ventilationActive: true,
      fanSpeedPercent: 40,
      buzzerActive: false,
      activeWorkersCount: 2,
      coordinates: { x: -18, y: 0, z: 30 },
      description: 'Return airway tunnel housing main exhaust ducting and carbon monoxide monitoring.',
    },
    {
      zoneId: 'ZONE-D',
      name: 'Substation & Equipment Bay',
      sector: 'Central Control Chamber',
      depthMeters: 185,
      status: 'NORMAL',
      ventilationActive: false,
      fanSpeedPercent: 25,
      buzzerActive: false,
      activeWorkersCount: 2,
      coordinates: { x: 0, y: 0, z: 46 },
      description: 'Underground electrical switchgear, transformer bay, and vehicle charging station.',
    },
    {
      zoneId: 'ZONE-E',
      name: 'Deep Seam Refuge & Haulage',
      sector: 'South Deep Drift',
      depthMeters: 310,
      status: 'NORMAL',
      ventilationActive: false,
      fanSpeedPercent: 35,
      buzzerActive: false,
      activeWorkersCount: 2,
      coordinates: { x: 0, y: 0, z: 64 },
      description: 'Deep coal seam haulage gallery and emergency refuge chamber checkpoint.',
    },
  ];
  await MineZone.insertMany(zones);

  // 4. 12 Sensors across all 5 categories & 5 zones
  const now = new Date();
  const sensors = [
    {
      sensorId: 'SENSOR-001',
      name: 'North Portal Methane Monitor',
      category: 'METHANE',
      hardwareModel: 'MQ-4',
      zoneId: 'ZONE-A',
      unit: 'ppm',
      rawUnit: 'ADC (12-bit)',
      latestValue: 310,
      latestRawAdc: 620,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-A',
      calibration: { slope: 0.5, intercept: 0, baselineAdc: 400, isCalibrated: true },
      thresholds: { warning: 800, critical: 1500 },
      location: { label: 'Main Tunnel Rib Wall @ 40m', coordinates: { x: -2.6, y: 2.2, z: 12 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-002',
      name: 'North Portal Temp Probe',
      category: 'TEMPERATURE',
      hardwareModel: 'DHT22',
      zoneId: 'ZONE-A',
      unit: '°C',
      rawUnit: 'ADC / Digital',
      latestValue: 26.4,
      latestRawAdc: 528,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-A',
      calibration: { slope: 0.05, intercept: 0, baselineAdc: 480, isCalibrated: true },
      thresholds: { warning: 34, critical: 40 },
      location: { label: 'Main Portal Roof Arch', coordinates: { x: 2.6, y: 2.6, z: 16 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-003',
      name: 'East Face Primary Methane (CH4)',
      category: 'METHANE',
      hardwareModel: 'MQ-4',
      zoneId: 'ZONE-B',
      unit: 'ppm',
      rawUnit: 'ADC (12-bit)',
      latestValue: 425,
      latestRawAdc: 850,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-B',
      calibration: { slope: 0.5, intercept: 0, baselineAdc: 400, isCalibrated: true },
      thresholds: { warning: 800, critical: 1500 },
      location: { label: 'Continuous Miner Cut Face', coordinates: { x: 16, y: 2.1, z: 32 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-004',
      name: 'East Face Respirable Dust',
      category: 'DUST',
      hardwareModel: 'PMS5003',
      zoneId: 'ZONE-B',
      unit: 'µg/m³',
      rawUnit: 'Laser Count',
      latestValue: 54.2,
      latestRawAdc: 542,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-B',
      calibration: { slope: 0.1, intercept: 0, baselineAdc: 250, isCalibrated: true },
      thresholds: { warning: 120, critical: 250 },
      location: { label: 'Conveyor Transfer Point', coordinates: { x: 20, y: 2.2, z: 36 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-005',
      name: 'East Face Humidity Sensor',
      category: 'HUMIDITY',
      hardwareModel: 'DHT22',
      zoneId: 'ZONE-B',
      unit: '%',
      rawUnit: 'ADC / Digital',
      latestValue: 61.8,
      latestRawAdc: 618,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-B',
      calibration: { slope: 0.1, intercept: 0, baselineAdc: 500, isCalibrated: true },
      thresholds: { warning: 80, critical: 90 },
      location: { label: 'East Chamber Support Pillar', coordinates: { x: 15, y: 1.9, z: 37 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-006',
      name: 'West Return CO Detector',
      category: 'CO',
      hardwareModel: 'MQ-7',
      zoneId: 'ZONE-C',
      unit: 'ppm',
      rawUnit: 'ADC (12-bit)',
      latestValue: 11.4,
      latestRawAdc: 456,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-C',
      calibration: { slope: 0.025, intercept: 0, baselineAdc: 200, isCalibrated: true },
      thresholds: { warning: 35, critical: 100 },
      location: { label: 'West Return Exhaust Duct', coordinates: { x: -16, y: 2.3, z: 30 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-007',
      name: 'West Drift Methane Monitor',
      category: 'METHANE',
      hardwareModel: 'MQ-4',
      zoneId: 'ZONE-C',
      unit: 'ppm',
      rawUnit: 'ADC (12-bit)',
      latestValue: 380,
      latestRawAdc: 760,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-C',
      calibration: { slope: 0.5, intercept: 0, baselineAdc: 400, isCalibrated: true },
      thresholds: { warning: 800, critical: 1500 },
      location: { label: 'West Sump Bulkhead', coordinates: { x: -20, y: 2.0, z: 35 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-008',
      name: 'West Drift Ambient Temp',
      category: 'TEMPERATURE',
      hardwareModel: 'DHT22',
      zoneId: 'ZONE-C',
      unit: '°C',
      rawUnit: 'ADC / Digital',
      latestValue: 27.1,
      latestRawAdc: 542,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-C',
      calibration: { slope: 0.05, intercept: 0, baselineAdc: 480, isCalibrated: true },
      thresholds: { warning: 34, critical: 40 },
      location: { label: 'West Airway Junction', coordinates: { x: -15, y: 2.5, z: 27 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-009',
      name: 'Substation Switchgear Temp',
      category: 'TEMPERATURE',
      hardwareModel: 'DHT22',
      zoneId: 'ZONE-D',
      unit: '°C',
      rawUnit: 'ADC / Digital',
      latestValue: 28.9,
      latestRawAdc: 578,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-D',
      calibration: { slope: 0.05, intercept: 0, baselineAdc: 480, isCalibrated: true },
      thresholds: { warning: 34, critical: 40 },
      location: { label: 'Electrical Control Panel Rack', coordinates: { x: -2.8, y: 2.1, z: 46 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-010',
      name: 'Substation CO Monitor',
      category: 'CO',
      hardwareModel: 'MQ-7',
      zoneId: 'ZONE-D',
      unit: 'ppm',
      rawUnit: 'ADC (12-bit)',
      latestValue: 9.2,
      latestRawAdc: 368,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-D',
      calibration: { slope: 0.025, intercept: 0, baselineAdc: 200, isCalibrated: true },
      thresholds: { warning: 35, critical: 100 },
      location: { label: 'Charging Bay Exhaust', coordinates: { x: 2.8, y: 2.1, z: 48 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-011',
      name: 'Deep Seam Particulate Dust',
      category: 'DUST',
      hardwareModel: 'PMS5003',
      zoneId: 'ZONE-E',
      unit: 'µg/m³',
      rawUnit: 'Laser Count',
      latestValue: 48.5,
      latestRawAdc: 485,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-E',
      calibration: { slope: 0.1, intercept: 0, baselineAdc: 250, isCalibrated: true },
      thresholds: { warning: 120, critical: 250 },
      location: { label: 'Deep Haulage Gallery', coordinates: { x: -2.5, y: 2.0, z: 62 } },
      lastUpdated: now,
    },
    {
      sensorId: 'SENSOR-012',
      name: 'Deep Seam Humidity Monitor',
      category: 'HUMIDITY',
      hardwareModel: 'DHT22',
      zoneId: 'ZONE-E',
      unit: '%',
      rawUnit: 'ADC / Digital',
      latestValue: 64.0,
      latestRawAdc: 640,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-E',
      calibration: { slope: 0.1, intercept: 0, baselineAdc: 500, isCalibrated: true },
      thresholds: { warning: 80, critical: 90 },
      location: { label: 'Refuge Chamber Entrance', coordinates: { x: 2.5, y: 2.0, z: 66 } },
      lastUpdated: now,
    },
  ];
  await Sensor.insertMany(sensors);

  // 5. Historical Sensor Readings (last 12 hours, 24 intervals per sensor = 288 records)
  const historyDocs = [];
  for (let i = 24; i >= 1; i--) {
    const ts = new Date(now.getTime() - i * 30 * 60 * 1000);
    for (const s of sensors) {
      const wave = Math.sin((i + sensors.indexOf(s)) * 0.45) * 0.12;
      const val = Number(Math.max(1, s.latestValue * (1 + wave)).toFixed(2));
      const raw = Math.round(val / (s.calibration.slope || 1));
      historyDocs.push({
        sensorId: s.sensorId,
        zoneId: s.zoneId,
        category: s.category,
        deviceId: s.deviceId,
        sourceType: 'SIMULATION',
        value: val,
        rawAdc: raw,
        unit: s.unit,
        status: 'NORMAL',
        calibrationMeta: {
          slope: s.calibration.slope,
          intercept: s.calibration.intercept,
          isCalibrated: true,
          disclaimer: 'Demo historical simulation sample',
        },
        timestamp: ts,
      });
    }
  }
  await SensorReading.insertMany(historyDocs);

  // 6. 20 Fictional Demo Workers
  const zoneCoordsMap = {
    'ZONE-A': [
      { label: 'Main Portal Gate', x: -1.2, y: 0, z: 8 },
      { label: 'Haulage Checkpoint A2', x: 1.5, y: 0, z: 16 },
    ],
    'ZONE-B': [
      { label: 'East Seam Entry CP-B1', x: 14, y: 0, z: 30 },
      { label: 'Continuous Miner Bay CP-B2', x: 19, y: 0, z: 34 },
    ],
    'ZONE-C': [
      { label: 'West Airway Gate CP-C1', x: -14, y: 0, z: 29 },
      { label: 'West Sump CP-C2', x: -19, y: 0, z: 33 },
    ],
    'ZONE-D': [
      { label: 'Substation Door CP-D1', x: -1.5, y: 0, z: 45 },
      { label: 'Switchgear Bay CP-D2', x: 1.8, y: 0, z: 49 },
    ],
    'ZONE-E': [
      { label: 'Deep Drift Gate CP-E1', x: -1.4, y: 0, z: 60 },
      { label: 'Refuge Chamber CP-E2', x: 1.6, y: 0, z: 66 },
    ],
  };

  const demoWorkersRaw = [
    ['WRK-101', 'Aarav Patel [DEMO]', 'RF-1001-A1', 'Continuous Miner Operator', 'ZONE-B', '+91-90001-00101', true],
    ['WRK-102', 'Rohan Nair [DEMO]', 'RF-1002-B2', 'Roof Bolter Technician', 'ZONE-B', '+91-90001-00102', true],
    ['WRK-103', 'Karan Singh [DEMO]', 'RF-1003-C3', 'Gas Safety Inspector', 'ZONE-A', '+91-90001-00103', true],
    ['WRK-104', 'Suresh Yadav [DEMO]', 'RF-1004-D4', 'Shuttle Car Driver', 'ZONE-A', '+91-90001-00104', true],
    ['WRK-105', 'Deepak Joshi [DEMO]', 'RF-1005-E5', 'Electrical Maintenance Lead', 'ZONE-D', '+91-90001-00105', true],
    ['WRK-106', 'Nitin Tiwari [DEMO]', 'RF-1006-F6', 'Ventilation Technician', 'ZONE-C', '+91-90001-00106', true],
    ['WRK-107', 'Manoj Kumar [DEMO]', 'RF-1007-G7', 'Conveyor Belt Operator', 'ZONE-A', '+91-90001-00107', true],
    ['WRK-108', 'Prakash Rao [DEMO]', 'RF-1008-H8', 'Shift Foreman', 'ZONE-B', '+91-90001-00108', true],
    ['WRK-109', 'Sanjay Gupta [DEMO]', 'RF-1009-J9', 'Shotfirer Specialist', 'ZONE-E', '+91-90001-00109', true],
    ['WRK-110', 'Imran Khan [DEMO]', 'RF-1010-K0', 'Pump & Sump Technician', 'ZONE-C', '+91-90001-00110', true],
    ['WRK-111', 'Vivek Mishra [DEMO]', 'RF-1011-L1', 'Longwall Support Tech', 'ZONE-B', '+91-90001-00111', true],
    ['WRK-112', 'Harish Gowda [DEMO]', 'RF-1012-M2', 'Switchgear Engineer', 'ZONE-D', '+91-90001-00112', true],
    ['WRK-113', 'Arjun Mehta [DEMO]', 'RF-1013-N3', 'Deep Seam Loader', 'ZONE-E', '+91-90001-00113', true],
    ['WRK-114', 'Gaurav Bansal [DEMO]', 'RF-1014-P4', 'Rock Dusting Operator', 'ZONE-B', '+91-90001-00114', true],
    ['WRK-115', 'Ramesh Chauhan [DEMO]', 'RF-1015-Q5', 'Haulage Signalman', 'ZONE-A', '+91-90001-00115', false],
    ['WRK-116', 'Tarun Bose [DEMO]', 'RF-1016-R6', 'Hydraulic Technician', 'ZONE-D', '+91-90001-00116', false],
    ['WRK-117', 'Lokesh Reddy [DEMO]', 'RF-1017-S7', 'Safety Rescue Crew', 'ZONE-E', '+91-90001-00117', false],
    ['WRK-118', 'Pankaj Saxena [DEMO]', 'RF-1018-T8', 'Ventilation Assistant', 'ZONE-C', '+91-90001-00118', false],
    ['WRK-119', 'Dinesh Iyer [DEMO]', 'RF-1019-U9', 'Mine Surveyor', 'ZONE-B', '+91-90001-00119', false],
    ['WRK-120', 'Nikhil Kapoor [DEMO]', 'RF-1020-V0', 'Conveyor Maintenance', 'ZONE-A', '+91-90001-00120', false],
  ];

  const workerDocs = demoWorkersRaw.map(([workerId, name, rfidUid, designation, assignedZoneId, contactPhone, inside], idx) => {
    const cps = zoneCoordsMap[assignedZoneId];
    const cp = cps[idx % cps.length];
    return {
      workerId,
      name,
      rfidUid,
      designation,
      assignedZoneId,
      currentZoneId: inside ? assignedZoneId : null,
      contactPhone,
      emergencyContact: '+91-1800-MINE-911',
      status: inside ? 'INSIDE_MINE' : 'OUTSIDE',
      isInsideMine: inside,
      lastCheckpoint: inside ? cp.label : 'Surface Portal Exit Gate',
      lastCheckpointCoords: inside ? { x: cp.x, y: cp.y, z: cp.z } : { x: 0, y: 0, z: -4 },
      lastScanTime: new Date(now.getTime() - (idx + 1) * 14 * 60 * 1000),
      isDemo: true,
    };
  });
  await Worker.insertMany(workerDocs);

  // Sync zone worker counts
  for (const z of zones) {
    const count = workerDocs.filter((w) => w.currentZoneId === z.zoneId && w.isInsideMine).length;
    await MineZone.updateOne({ zoneId: z.zoneId }, { activeWorkersCount: count });
  }

  // 7. Initial RFID Events
  const rfidDocs = workerDocs.slice(0, 14).map((w, idx) => ({
    eventId: `RFID-SEED-${100 + idx}`,
    workerId: w.workerId,
    workerName: w.name,
    rfidUid: w.rfidUid,
    zoneId: w.assignedZoneId,
    checkpointName: w.lastCheckpoint,
    action: idx % 3 === 0 ? 'CHECKPOINT' : 'ENTRY',
    sourceType: 'SIMULATION',
    timestamp: w.lastScanTime,
  }));
  rfidDocs.push(
    {
      eventId: 'RFID-SEED-201',
      workerId: 'WRK-115',
      workerName: 'Ramesh Chauhan [DEMO]',
      rfidUid: 'RF-1015-Q5',
      zoneId: 'ZONE-A',
      checkpointName: 'Surface Portal Exit Gate',
      action: 'EXIT',
      sourceType: 'SIMULATION',
      timestamp: new Date(now.getTime() - 55 * 60 * 1000),
    },
    {
      eventId: 'RFID-SEED-202',
      workerId: 'WRK-116',
      workerName: 'Tarun Bose [DEMO]',
      rfidUid: 'RF-1016-R6',
      zoneId: 'ZONE-D',
      checkpointName: 'Surface Portal Exit Gate',
      action: 'EXIT',
      sourceType: 'SIMULATION',
      timestamp: new Date(now.getTime() - 80 * 60 * 1000),
    }
  );
  await RfidEvent.insertMany(rfidDocs);

  // 8. Sample Alerts (Normal, Warning, Critical historical + resolved/acknowledged)
  await Alert.insertMany([
    {
      alertId: 'ALT-DEMO-001',
      category: 'METHANE_WARNING',
      severity: 'NORMAL',
      sensorId: 'SENSOR-001',
      zoneId: 'ZONE-A',
      title: 'Shift Startup Baseline Check (ZONE-A)',
      message: '[DEMO] Morning atmospheric sweep verified nominal CH4 levels at 310 ppm.',
      triggerValue: 310,
      unit: 'ppm',
      thresholdUsed: 800,
      recommendedResponse: 'Continue routine shift ventilation monitoring.',
      status: 'RESOLVED',
      resolvedBy: 'Rajesh Kulkarni (Safety Officer)',
      resolvedAt: new Date(now.getTime() - 5 * 3600 * 1000),
      autoActionTaken: 'None',
      sourceType: 'SIMULATION',
      createdAt: new Date(now.getTime() - 6 * 3600 * 1000),
    },
    {
      alertId: 'ALT-DEMO-002',
      category: 'HIGH_DUST',
      severity: 'WARNING',
      sensorId: 'SENSOR-004',
      zoneId: 'ZONE-B',
      title: 'Elevated Airborne Coal Dust (ZONE-B)',
      message: '[DEMO] Simulated coal cutting dust spike reached 148 µg/m³ near Conveyor Transfer Point.',
      triggerValue: 148,
      unit: 'µg/m³',
      thresholdUsed: 120,
      recommendedResponse: 'Activate water-spray suppression and increase local ventilation fan speed.',
      status: 'ACKNOWLEDGED',
      acknowledgedBy: 'Mahesh Verma (Mine Supervisor)',
      acknowledgedAt: new Date(now.getTime() - 95 * 60 * 1000),
      autoActionTaken: 'Boosted ZONE-B ventilation fan (75%)',
      sourceType: 'SIMULATION',
      createdAt: new Date(now.getTime() - 105 * 60 * 1000),
    },
    {
      alertId: 'ALT-DEMO-003',
      category: 'METHANE_WARNING',
      severity: 'CRITICAL',
      sensorId: 'SENSOR-003',
      zoneId: 'ZONE-B',
      title: 'Critical Methane Demonstration Incident (ZONE-B)',
      message: '[DEMO] Demonstration critical threshold test reached 1680 ppm in East Seam Face 1.',
      triggerValue: 1680,
      unit: 'ppm',
      thresholdUsed: 1500,
      recommendedResponse: 'Activate zone exhaust ventilation at 100%, suspend cutting operations, and verify evacuation.',
      status: 'RESOLVED',
      acknowledgedBy: 'Rajesh Kulkarni (Safety Officer)',
      acknowledgedAt: new Date(now.getTime() - 3 * 3600 * 1000),
      resolvedBy: 'Vikram Deshmukh (Super Admin)',
      resolvedAt: new Date(now.getTime() - 2.5 * 3600 * 1000),
      autoActionTaken: 'Auto-activated ZONE-B ventilation fan (100%) & simulated alarm buzzer',
      sourceType: 'SIMULATION',
      createdAt: new Date(now.getTime() - 3.2 * 3600 * 1000),
    },
    {
      alertId: 'ALT-DEMO-004',
      category: 'CO_WARNING',
      severity: 'WARNING',
      sensorId: 'SENSOR-006',
      zoneId: 'ZONE-C',
      title: 'Elevated Carbon Monoxide (ZONE-C)',
      message: '[DEMO] Simulated diesel shuttle exhaust spike reached 42 ppm in West Return Airway.',
      triggerValue: 42,
      unit: 'ppm',
      thresholdUsed: 35,
      recommendedResponse: 'Engage return airway scrubbers and verify vehicle emissions.',
      status: 'RESOLVED',
      resolvedBy: 'Ananya Sharma (Mine Administrator)',
      resolvedAt: new Date(now.getTime() - 4 * 3600 * 1000),
      autoActionTaken: 'Boosted ZONE-C ventilation fan (75%)',
      sourceType: 'SIMULATION',
      createdAt: new Date(now.getTime() - 4.4 * 3600 * 1000),
    },
  ]);

  // 9. Ventilation Control History
  await ControlEvent.insertMany([
    {
      eventId: 'CTL-DEMO-001',
      targetType: 'VENTILATION_FAN',
      targetId: 'FAN-ZONE-B',
      zoneId: 'ZONE-B',
      action: 'ACTIVATE',
      value: 100,
      mode: 'SIMULATION',
      triggeredBy: 'AUTO_SAFETY_ENGINE',
      reason: '[DEMO] Critical Methane test incident response in ZONE-B',
      alertId: 'ALT-DEMO-003',
      hardwareDispatched: false,
      timestamp: new Date(now.getTime() - 3.2 * 3600 * 1000),
    },
    {
      eventId: 'CTL-DEMO-002',
      targetType: 'ALARM_BUZZER',
      targetId: 'BUZZER-ZONE-B',
      zoneId: 'ZONE-B',
      action: 'ACTIVATE',
      value: 1,
      mode: 'SIMULATION',
      triggeredBy: 'AUTO_SAFETY_ENGINE',
      reason: '[DEMO] Evacuation buzzer triggered for critical methane drill',
      alertId: 'ALT-DEMO-003',
      hardwareDispatched: false,
      timestamp: new Date(now.getTime() - 3.2 * 3600 * 1000),
    },
    {
      eventId: 'CTL-DEMO-003',
      targetType: 'VENTILATION_FAN',
      targetId: 'FAN-ZONE-B',
      zoneId: 'ZONE-B',
      action: 'SET_SPEED',
      value: 75,
      mode: 'SIMULATION',
      triggeredBy: 'AUTO_SAFETY_ENGINE',
      reason: '[DEMO] Dust suppression boost in ZONE-B',
      alertId: 'ALT-DEMO-002',
      hardwareDispatched: false,
      timestamp: new Date(now.getTime() - 105 * 60 * 1000),
    },
    {
      eventId: 'CTL-DEMO-004',
      targetType: 'VENTILATION_FAN',
      targetId: 'FAN-ZONE-C',
      zoneId: 'ZONE-C',
      action: 'SET_SPEED',
      value: 40,
      mode: 'SIMULATION',
      triggeredBy: 'Ananya Sharma (Mine Administrator)',
      reason: '[DEMO] Baseline return airway purge',
      hardwareDispatched: false,
      timestamp: new Date(now.getTime() - 45 * 60 * 1000),
    },
  ]);

  // 10. ESP32 Hardware-Ready Devices
  const defaultKeyHash = await bcrypt.hash(process.env.ESP32_INGEST_KEY || 'esp32-dev-ingest-key-2026', 10);
  await Device.insertMany([
    {
      deviceId: 'ESP32-MINE-01',
      name: 'ESP32 North Portal Node [Ready]',
      zoneId: 'ZONE-A',
      hardwareType: 'ESP32-WROOM-32',
      firmwareVersion: '1.0.0-ready',
      mode: 'HARDWARE',
      status: 'PROVISIONED',
      apiKeyHash: defaultKeyHash,
      supportedSensors: ['MQ-4', 'DHT22', 'RC522'],
      registeredBy: 'System Seed',
    },
    {
      deviceId: 'ESP32-MINE-02',
      name: 'ESP32 East Face Node [Ready]',
      zoneId: 'ZONE-B',
      hardwareType: 'ESP32-S3',
      firmwareVersion: '1.0.0-ready',
      mode: 'HARDWARE',
      status: 'PROVISIONED',
      apiKeyHash: defaultKeyHash,
      supportedSensors: ['MQ-4', 'MQ-7', 'DHT22', 'PMS5003', 'RELAY'],
      registeredBy: 'System Seed',
    },
  ]);

  console.log('[Seed] Demonstration data seeded successfully.');
  return true;
}

async function ensureDigitalTwinSync() {
  const zoneUpdates = [
    { zoneId: 'ZONE-A', name: 'Main Entrance', sector: 'Zone A – Main Entrance Portal' },
    { zoneId: 'ZONE-B', name: 'Extraction Area', sector: 'Zone B – Active Coal Extraction' },
    { zoneId: 'ZONE-C', name: 'Conveyor Tunnel', sector: 'Zone C – Conveyor & West Return' },
    { zoneId: 'ZONE-D', name: 'Deep Mining Area', sector: 'Zone D – Deep Seam & Control Bay' },
    { zoneId: 'ZONE-E', name: 'Ventilation Chamber', sector: 'Zone E – Main Exhaust Chamber' },
  ];
  for (const z of zoneUpdates) {
    await MineZone.updateOne({ zoneId: z.zoneId }, { $set: { name: z.name, sector: z.sector } });
  }

  const s13 = await Sensor.findOne({ sensorId: 'SENSOR-013' });
  if (!s13) {
    await Sensor.create({
      sensorId: 'SENSOR-013',
      name: 'Ventilation Chamber Air Quality',
      category: 'AIR_QUALITY',
      hardwareModel: 'MQ-135',
      zoneId: 'ZONE-E',
      unit: 'AQI',
      rawUnit: 'ADC (12-bit)',
      latestValue: 52,
      latestRawAdc: 520,
      status: 'NORMAL',
      connectionStatus: 'ONLINE',
      sourceMode: 'SIMULATION',
      deviceId: 'SIM-ZONE-E',
      calibration: { slope: 0.1, intercept: 0, baselineAdc: 350, isCalibrated: true },
      thresholds: { warning: 150, critical: 250 },
      location: { label: 'Main Exhaust Chamber Outlet', coordinates: { x: 0, y: 2.4, z: 65 } },
      lastUpdated: new Date(),
    });
  }

  const wokwiDev = await Device.findOne({ deviceId: 'ESP32-WOKWI-01' });
  if (!wokwiDev) {
    const wokwiKeyHash = await bcrypt.hash(process.env.ESP32_INGEST_KEY || 'esp32-dev-ingest-key-2026', 10);
    await Device.create({
      deviceId: 'ESP32-WOKWI-01',
      name: 'Wokwi ESP32 Real-Time Mine Gateway',
      zoneId: 'ALL',
      hardwareType: 'ESP32-WROOM-32 (Wokwi)',
      firmwareVersion: '1.1.0-wokwi',
      mode: 'HARDWARE',
      status: 'PROVISIONED',
      apiKeyHash: wokwiKeyHash,
      supportedSensors: ['MQ-4', 'MQ-7', 'DHT22', 'PMS5003', 'MQ-135', 'BUZZER', 'RELAY'],
      registeredBy: 'System Sync',
    });
  }

  const existingOps = await OperationalTask.countDocuments();
  if (existingOps === 0) {
    await OperationalTask.insertMany([
      {
        taskId: 'OP-MAINT-101',
        type: 'MAINTENANCE',
        title: 'Inspect Conveyor Drive Bearing & Belt Tension',
        notes: 'Scheduled preventative mechanical inspection on primary haulage truss in ZONE-C.',
        zoneId: 'ZONE-C',
        priority: 'MEDIUM',
        status: 'OPEN',
        targetRole: 'Mine Administrator',
        createdBy: 'Ananya Sharma',
        createdByRole: 'Mine Administrator',
      },
      {
        taskId: 'OP-INSP-201',
        type: 'INSPECTION',
        title: 'Statutory Methane & Airflow Calibration Audit',
        notes: 'Verify MQ-4 baseline and Zone B extraction air velocity compliance prior to cutting shift.',
        zoneId: 'ZONE-B',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        targetRole: 'Safety Officer',
        createdBy: 'Rajesh Kulkarni',
        createdByRole: 'Safety Officer',
      },
      {
        taskId: 'OP-SHIFT-301',
        type: 'SHIFT_HANDOVER',
        title: 'Alpha Shift -> Bravo Shift Underground Roll-Call Handover',
        notes: 'Confirm RFID portal counts match zone crew rosters at ZONE-A Main Portal & ZONE-B seam.',
        zoneId: 'ZONE-A',
        priority: 'MEDIUM',
        status: 'OPEN',
        targetRole: 'Mine Supervisor',
        createdBy: 'Mahesh Verma',
        createdByRole: 'Mine Supervisor',
      },
      {
        taskId: 'OP-ESC-401',
        type: 'ESCALATION',
        title: 'Monitor Deep Dewatering Pump Seal Moisture',
        notes: 'Field crew flagged elevated condensation near sump enclosure in ZONE-D; Safety review requested.',
        zoneId: 'ZONE-D',
        priority: 'HIGH',
        status: 'OPEN',
        targetRole: 'Safety Officer',
        createdBy: 'Mahesh Verma',
        createdByRole: 'Mine Supervisor',
      },
    ]);
  }

  const existingEq = await Equipment.countDocuments();
  if (existingEq === 0) {
    await Equipment.insertMany([
      {
        equipmentId: 'EQ-CM-01',
        name: 'Continuous Mining Machine CM-400',
        type: 'CONTINUOUS_MINER',
        zoneId: 'ZONE-B',
        operatingMode: 'SIMULATED_CUTTING',
        isOn: true,
      },
      {
        equipmentId: 'EQ-SHUTTLE-01',
        name: 'Underground Haulage Shuttle EV-02',
        type: 'MINING_VEHICLE',
        zoneId: 'ZONE-A',
        operatingMode: 'SIMULATED_PATROL',
        isOn: true,
      },
      {
        equipmentId: 'EQ-CONV-01',
        name: 'Main Coal Conveyor Line #1',
        type: 'CONVEYOR_BELT',
        zoneId: 'ZONE-C',
        operatingMode: 'SIMULATED_HAULAGE',
        isOn: true,
      },
      {
        equipmentId: 'EQ-CTRL-01',
        name: 'Underground Control & Switchgear Bay',
        type: 'CONTROL_PANEL',
        zoneId: 'ZONE-D',
        operatingMode: 'ONLINE',
        isOn: true,
      },
    ]);
  }

  const reconciled = await reconcileActiveAlertsWithSensors();
  if (reconciled > 0) {
    console.log(`[Seed] Reconciled ${reconciled} stale alert(s) to match real-time sensor statuses.`);
  }

  // Ensure all 7 default RBAC roles exist without overwriting custom tweaks on restart
  const roleMap = {};
  for (const def of DEFAULT_ROLE_DEFINITIONS) {
    let roleDoc = await Role.findOne({ name: def.name });
    if (!roleDoc) {
      roleDoc = await Role.create(def);
    } else if (def.isSuperAdmin) {
      roleDoc.isSuperAdmin = true;
      roleDoc.isSystem = true;
      roleDoc.isActive = true;
      roleDoc.permissions = def.permissions;
      await roleDoc.save();
    }
    roleMap[def.name] = roleDoc;
  }

  // Safely migrate existing users without deleting any records
  await User.updateMany(
    { role: 'Mine Administrator' },
    { $set: { role: 'Mine Manager' } }
  );

  const allExistingUsers = await User.find();
  for (const u of allExistingUsers) {
    let changed = false;
    const matchedRole = roleMap[u.role];
    const wasFirstMigration = !u.roleId;
    if (matchedRole && (!u.roleId || u.roleId.toString() !== matchedRole._id.toString())) {
      u.roleId = matchedRole._id;
      changed = true;
    }
    if (!u.status) {
      u.status = u.isActive ? 'ACTIVE' : 'INACTIVE';
      changed = true;
    }
    if (wasFirstMigration && u.role === 'Mine Supervisor' && (!u.assignedZones || u.assignedZones.length === 0 || (u.assignedZones.length === 1 && u.assignedZones[0] === 'ALL'))) {
      u.assignedZones = ['ZONE-A', 'ZONE-B'];
      changed = true;
    }
    if (!u.assignedZones || u.assignedZones.length === 0) {
      u.assignedZones = ['ALL'];
      changed = true;
    }
    if (changed) {
      await u.save();
    }
  }

  // Idempotently add remaining role accounts for all 7 roles if missing
  const demoPasswordHash = await bcrypt.hash('MineTwin@2026', 10);
  const additionalRoleUsers = [
    {
      name: 'Arjun Nair',
      email: 'iot@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Sensor / IoT Engineer',
      department: 'Telemetry & ESP32 Hardware',
      badgeId: 'IOT-005',
      assignedZones: ['ALL'],
    },
    {
      name: 'Aarav Patel',
      email: 'worker@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Worker',
      department: 'East Seam Extraction',
      badgeId: 'WRK-101',
      assignedZones: ['ZONE-B'],
      linkedWorkerId: 'WRK-101',
    },
    {
      name: 'Meera Deshpande',
      email: 'auditor@minetwin.local',
      passwordHash: demoPasswordHash,
      role: 'Auditor / Viewer',
      department: 'Compliance & Safety Audit',
      badgeId: 'AUD-007',
      assignedZones: ['ALL'],
    },
  ];

  for (const spec of additionalRoleUsers) {
    const existing = await User.findOne({ email: spec.email });
    if (!existing) {
      await User.create({
        ...spec,
        roleId: roleMap[spec.role]?._id || null,
        status: 'ACTIVE',
        isActive: true,
      });
    }
  }

  // Idempotently backfill currentZoneId for legacy worker records and resync zone counts
  const existingWorkers = await Worker.find();
  for (const w of existingWorkers) {
    if (w.isInsideMine && !w.currentZoneId) {
      w.currentZoneId = w.assignedZoneId;
      await w.save();
    } else if (!w.isInsideMine && w.currentZoneId) {
      w.currentZoneId = null;
      await w.save();
    }
  }
  const existingZones = await MineZone.find();
  for (const z of existingZones) {
    const count = await Worker.countDocuments({ currentZoneId: z.zoneId, isInsideMine: true });
    if (z.activeWorkersCount !== count) {
      z.activeWorkersCount = count;
      await z.save();
    }
  }

  const auditCount = await AuditLog.countDocuments();
  if (auditCount === 0) {
    await AuditLog.create({
      auditId: `AUD-${Date.now().toString(36).toUpperCase()}-INIT`,
      userId: 'SYSTEM',
      username: 'System Initializer',
      role: 'System',
      action: 'SYSTEM_RBAC_INIT',
      module: 'roles',
      recordId: '7-ROLES',
      status: 'SUCCESS',
      details: 'Initialized 7 default RBAC roles and migrated existing operator accounts.',
    });
  }
}

module.exports = { seedDatabaseIfEmpty, ensureDigitalTwinSync };
