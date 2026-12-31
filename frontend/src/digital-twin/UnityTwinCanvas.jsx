import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { motion } from 'framer-motion';
import {
  Box,
  Compass,
  Droplets,
  Factory,
  Flame,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import { unityBridge } from './unityBridge';
import DigitalTwinLoadingOverlay from '../components/DigitalTwinLoadingOverlay';
import { SPRING, tapScale } from '../utils/motion';
import {
  createCautionStripeTexture,
  createCorrugatedMetalTexture,
  createHelipadTexture,
  createRockPbrMaps,
  createSafetySignTexture,
} from './mineTextures';
import {
  createGeologicalCutawayMesh,
  createUndergroundDriftGallery,
  getPitElevation,
  SITE_HALF,
} from './mineGeology';
import {
  createContinuousMinerMesh,
  createConveyorAndProcessingPlant,
  createExcavatorMesh,
  createHaulTruckMesh,
  createHeadframeAndEscapeShaft,
  createPortalAditMesh,
  createSurfaceDrillRigMesh,
  createUtilitySubstationYard,
  createVentFanStation,
} from './mineEquipment';
import {
  createRefugeAndEscapeRoute,
  createRfidGateMesh,
  createWorkerMesh,
} from './mineSafetyNodes';

const VIEW_MODES = [
  { id: 'overview', label: 'Panoramic Complex', icon: Box },
  { id: 'blueprint', label: 'Top Site Plan', icon: Layers },
  { id: 'seam', label: 'Underground Drift', icon: Compass },
  { id: 'portal', label: 'Entry Portal', icon: ShieldCheck },
  { id: 'extraction', label: 'Extraction Pit', icon: Flame },
  { id: 'conveyor', label: 'Washery & Silos', icon: Factory },
  { id: 'deep', label: 'Dewatering Sump', icon: Droplets },
  { id: 'ventilation', label: 'Headframe & Yard', icon: Wind },
];

const CAMERA_PRESETS = {
  overview: { radius: 132, phi: 1.0, theta: 0.74, target: [0, 1.5, 0] },
  blueprint: { radius: 185, phi: 0.08, theta: 0, target: [0, 0, 0] },
  seam: { radius: 46, phi: 1.12, theta: 0.08, target: [-6.0, -3.5, 34.0] },
  portal: { radius: 52, phi: 0.98, theta: -0.58, target: [-50.0, 14.5, -46.0] },
  extraction: { radius: 64, phi: 1.04, theta: 0.82, target: [4.0, -7.0, 4.0] },
  conveyor: { radius: 74, phi: 0.98, theta: 0.36, target: [-52.0, 14.5, 48.0] },
  deep: { radius: 52, phi: 1.04, theta: 1.12, target: [32.0, -4.5, -20.0] },
  ventilation: { radius: 72, phi: 0.98, theta: 0.52, target: [54.0, 16.5, 42.0] },
};

const SENSOR_COORDS = {
  'SENSOR-001': { x: -42.0, z: -40.0, zoneId: 'ZONE-A' },
  'SENSOR-002': { x: 14.0, z: -52.0, zoneId: 'ZONE-A' },
  'SENSOR-003': { x: 10.0, z: 8.0, zoneId: 'ZONE-B' },
  'SENSOR-004': { x: 24.0, z: 22.0, zoneId: 'ZONE-B' },
  'SENSOR-005': { x: -2.0, z: 33.0, zoneId: 'ZONE-B' },
  'SENSOR-006': { x: -26.0, z: 22.0, zoneId: 'ZONE-C' },
  'SENSOR-007': { x: -48.0, z: 42.0, zoneId: 'ZONE-C' },
  'SENSOR-008': { x: -16.0, z: -20.0, zoneId: 'ZONE-C' },
  'SENSOR-009': { x: 34.0, z: -18.0, zoneId: 'ZONE-D' },
  'SENSOR-010': { x: 46.0, z: -34.0, zoneId: 'ZONE-D' },
  'SENSOR-011': { x: 22.0, z: 32.0, zoneId: 'ZONE-E' },
  'SENSOR-012': { x: 52.0, z: 42.0, zoneId: 'ZONE-E' },
  'SENSOR-013': { x: -18.0, z: 34.0, zoneId: 'ZONE-E' },
};

const ZONE_WORKER_ANCHORS = {
  'ZONE-A': { x: -38.0, z: -38.0 },
  'ZONE-B': { x: 2.0, z: 33.0 },
  'ZONE-C': { x: -38.0, z: 32.0 },
  'ZONE-D': { x: 36.0, z: -8.0 },
  'ZONE-E': { x: 24.0, z: 36.0 },
};

export default function UnityTwinCanvas({
  sensors = [],
  zones = [],
  workers = [],
  selectedSensorId,
  isolateZoneId = 'ALL',
  layers = {
    showSensors: true,
    showLabels: true,
    showWorkers: true,
    showVehicles: true,
    showVentilation: true,
    showWarnings: true,
  },
  cameraPreset = 'overview',
  onCameraPresetChange,
  onSelectSensor,
  onSelectWorker,
  onSelectFan,
  onSelectZone,
  viewportRef,
  compactPreview = false,
  wideViewport = false,
}) {
  const internalRef = useRef(null);
  const containerRef = viewportRef || internalRef;
  const threeMountRef = useRef(null);
  const unityCanvasRef = useRef(null);

  const [unityState, setUnityState] = useState('checking');
  const [useUnityWebGLView, setUseUnityWebGLView] = useState(false);
  const [cutawayOpen, setCutawayOpen] = useState(true);
  const [projectedPins, setProjectedPins] = useState([]);
  const [autoTour, setAutoTour] = useState(false);
  const [sceneLoading, setSceneLoading] = useState(!compactPreview);
  const [loadProgress, setLoadProgress] = useState(12);
  const [loadStageLabel, setLoadStageLabel] = useState('Initializing WebGL2 & ACES Filmic Renderer...');

  const zonesRef = useRef(zones);
  zonesRef.current = zones;

  const threeStateRef = useRef({
    scene: null,
    camera: null,
    renderer: null,
    animFrameId: null,
    isDragging: false,
    dragButton: 0,
    prevMouse: { x: 0, y: 0 },
    spherical: { radius: 132, phi: 1.0, theta: 0.74 },
    target: new THREE.Vector3(0, 1.5, 0),
    desiredSpherical: { radius: 132, phi: 1.0, theta: 0.74 },
    desiredTarget: new THREE.Vector3(0, 1.5, 0),
    cameraTweening: false,
    sensorMeshes: new Map(),
    workerMeshes: null,
    workerMeshesMap: new Map(),
    beaconGroup: null,
    fanObjects: [],
    vehiclesGroup: null,
    telemetryGroup: null,
    vehicleObjects: [],
    continuousMiners: [],
    sheaveWheels: [],
    conveyorAnim: null,
    overburdenCap: null,
    dustPoints: null,
    pinAnchors: [],
    interactiveObjects: [],
    raycaster: new THREE.Raycaster(),
    mouse: new THREE.Vector2(),
    selectedMarker: null,
  });

  const buildBase = import.meta.env.VITE_UNITY_BUILD_PATH || '/unity-webgl';

  const loadUnityWebGL = useCallback(async () => {
    try {
      const loaderUrl = `${buildBase}/Build/UnityWebGL.loader.js`;
      const probe = await fetch(loaderUrl, { method: 'HEAD' });
      if (!probe.ok || probe.headers.get('content-type')?.includes('text/html')) {
        setUnityState('fallback');
        return;
      }
      setUnityState('loading');
      const scriptEl = document.createElement('script');
      scriptEl.src = loaderUrl;
      scriptEl.async = true;
      scriptEl.onload = async () => {
        if (typeof window.createUnityInstance !== 'function' || !unityCanvasRef.current) {
          setUnityState('fallback');
          return;
        }
        try {
          const instance = await window.createUnityInstance(unityCanvasRef.current, {
            dataUrl: `${buildBase}/Build/UnityWebGL.data`,
            frameworkUrl: `${buildBase}/Build/UnityWebGL.framework.js`,
            codeUrl: `${buildBase}/Build/UnityWebGL.wasm`,
            streamingAssetsUrl: `${buildBase}/StreamingAssets`,
            companyName: 'MineTwin',
            productName: 'CoalMineDigitalTwin',
            productVersion: '1.0.0',
          });
          unityBridge.setUnityInstance(instance);
          setUnityState('ready');
          setUseUnityWebGLView(true);
          unityBridge.syncState({ sensors, zones, workers });
        } catch {
          setUnityState('fallback');
        }
      };
      scriptEl.onerror = () => setUnityState('fallback');
      document.body.appendChild(scriptEl);
    } catch {
      setUnityState('fallback');
    }
  }, [buildBase]);

  useEffect(() => {
    loadUnityWebGL();
  }, [loadUnityWebGL]);

  useEffect(() => {
    if (unityState === 'ready') {
      unityBridge.updateSensorData(sensors);
      unityBridge.updateWorkerData(workers);
      zones.forEach((z) => unityBridge.updateFanStatus(z));
      unityBridge.setVisualizationLayers({ ...layers, isolateZoneId });
    }
  }, [unityState, sensors, zones, workers, layers, isolateZoneId]);

  useEffect(() => {
    const unsub = unityBridge.subscribe((evt) => {
      if (evt.type === 'SENSOR_SELECTED' && evt.payload?.sensorId) onSelectSensor?.(evt.payload.sensorId);
      else if (evt.type === 'WORKER_SELECTED' && evt.payload?.workerId) onSelectWorker?.(evt.payload.workerId);
      else if (evt.type === 'FAN_SELECTED' && evt.payload?.fanId) onSelectFan?.(evt.payload.fanId, evt.payload.zoneId);
      else if (evt.type === 'ZONE_SELECTED' && evt.payload?.zoneId) onSelectZone?.(evt.payload.zoneId);
    });
    return unsub;
  }, [onSelectSensor, onSelectWorker, onSelectFan, onSelectZone]);

  useEffect(() => {
    if (unityState === 'ready') {
      if (cameraPreset === 'overview') unityBridge.resetCamera();
      else unityBridge.setViewMode(cameraPreset);
    }
    const preset = CAMERA_PRESETS[cameraPreset];
    const s = threeStateRef.current;
    if (!preset || !s.camera) return;
    s.desiredSpherical = { radius: preset.radius, phi: preset.phi, theta: preset.theta };
    s.desiredTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    s.cameraTweening = true;
  }, [cameraPreset, unityState]);

  useEffect(() => {
    const cap = threeStateRef.current.overburdenCap;
    if (cap) cap.visible = !cutawayOpen;
  }, [cutawayOpen]);

  // Cinematic 3D Auto-Tour: smoothly flies between mine sectors
  useEffect(() => {
    if (!autoTour || compactPreview) return undefined;
    const tourOrder = ['overview', 'portal', 'seam', 'extraction', 'conveyor', 'deep', 'ventilation'];
    const id = setInterval(() => {
      const idx = tourOrder.indexOf(cameraPreset);
      const next = tourOrder[(idx + 1) % tourOrder.length];
      onCameraPresetChange?.(next);
    }, 4200);
    return () => clearInterval(id);
  }, [autoTour, compactPreview, cameraPreset, onCameraPresetChange]);

  useEffect(() => {
    const mount = threeMountRef.current;
    if (!mount) return;

    let cancelled = false;
    let bootTimerIds = [];
    const scheduleStage = (delay, pct, text) => {
      const id = setTimeout(() => {
        if (!cancelled) {
          setLoadProgress((prev) => Math.max(prev, pct));
          setLoadStageLabel(text);
        }
      }, delay);
      bootTimerIds.push(id);
    };

    if (!compactPreview) {
      setSceneLoading(true);
      setLoadProgress(16);
      setLoadStageLabel('Initializing WebGL2 & ACES Filmic Renderer...');
    }

    const width = mount.clientWidth || 1000;
    const height = mount.clientHeight || (compactPreview ? 400 : 800);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d18);
    scene.fog = new THREE.FogExp2(0x070d18, 0.0022);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.8, 720);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    mount.appendChild(renderer.domElement);

    // Photorealistic IBL Reflections via PMREMGenerator + RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.58;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 4);
    const shadowSize = Math.min(4096, renderer.capabilities.maxTextureSize || 2048);

    const rockPbr = createRockPbrMaps(maxAniso);
    const cautionTex = createCautionStripeTexture(maxAniso);
    const corrugatedTex = createCorrugatedMetalTexture('#334155', '#1e293b', maxAniso);
    const washeryTex = createCorrugatedMetalTexture('#1d4ed8', '#1e40af', maxAniso);
    const helipadTex = createHelipadTexture();
    const portalSignTex = createSafetySignTexture('ADIT PORTAL 01', 'RFID MANDATORY CHECK', '#111827', '#f59e0b');
    const escapeSignTex = createSafetySignTexture('EMERGENCY EXIT ->', 'REFUGE CHAMBER 01', '#065f46', '#34d399');

    const s = threeStateRef.current;
    s.scene = scene;
    s.camera = camera;
    s.renderer = renderer;
    s.interactiveObjects = [];
    s.sensorMeshes.clear();
    s.workerMeshesMap.clear();
    s.vehicleObjects = [];
    s.continuousMiners = [];
    s.sheaveWheels = [];
    s.fanObjects = [];
    s.pinAnchors = [];

    // Expansive Twilight Sky Dome & Surrounding Distant Valley Horizon Ring
    const skyGeo = new THREE.SphereGeometry(380, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: new THREE.Color(0x040812) },
        bottomColor: { value: new THREE.Color(0x10233a) },
      },
      vertexShader: 'varying vec3 vWorldPosition; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPosition = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: 'uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vWorldPosition; void main() { float h = normalize(vWorldPosition).y; gl_FragColor = vec4(mix(bottomColor, topColor, pow(max(h, 0.0), 0.7)), 1.0); }',
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    const grid = new THREE.GridHelper(340, 85, 0x1e3a5f, 0x0e1929);
    grid.position.y = -22.2;
    scene.add(grid);

    // 180m x 180m Multi-Seam Geological Cutaway + 64 Sculpted Boulders
    scene.add(createGeologicalCutawayMesh(rockPbr));

    // Massive Steel-Ribbed Subterranean Coal Drift Gallery (34m x 13.5m)
    const drift = createUndergroundDriftGallery();
    drift.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    drift.group.userData = { type: 'ZONE', zoneId: 'ZONE-B' };
    drift.overburdenCap.visible = !cutawayOpen;
    scene.add(drift.group);
    s.overburdenCap = drift.overburdenCap;
    s.interactiveObjects.push(drift.group);

    // Place 1: Main Entry Adit Portal + 17m Rail Tracks & Ore Cart Train + RFID Turnstile (ZONE-A NW)
    const portal = createPortalAditMesh(cautionTex, portalSignTex);
    portal.position.set(-50.0, getPitElevation(-50.0, -46.0), -46.0);
    portal.rotation.y = Math.PI * 0.25;
    portal.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    portal.userData = { type: 'ZONE', zoneId: 'ZONE-A' };
    scene.add(portal);
    s.interactiveObjects.push(portal);

    // Place 2: 86m Truss Overland Conveyor Bridge, Cyclones, Washery & Triple Silos (ZONE-C SW)
    const conv = createConveyorAndProcessingPlant(washeryTex, cautionTex);
    conv.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    conv.group.userData = { type: 'ZONE', zoneId: 'ZONE-C' };
    scene.add(conv.group);
    s.interactiveObjects.push(conv.group);
    s.conveyorAnim = conv;

    // Place 3: Deep Dewatering Water Basin + Centrifugal Pump Skid (ZONE-D)
    const sumpY = getPitElevation(32.0, -20.0);
    const waterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(11.5, 9.8, 0.7, 40),
      new THREE.MeshStandardMaterial({
        color: 0x0e7490,
        roughness: 0.08,
        metalness: 0.52,
        transparent: true,
        opacity: 0.86,
      })
    );
    waterMesh.position.set(32.0, sumpY + 0.35, -20.0);
    waterMesh.userData = { type: 'ZONE', zoneId: 'ZONE-D' };
    scene.add(waterMesh);
    s.interactiveObjects.push(waterMesh);

    const pumpSkid = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 2.4, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x0891b2, roughness: 0.3, metalness: 0.6 })
    );
    pumpSkid.position.set(42.5, getPitElevation(42.5, -17.0) + 1.2, -17.0);
    pumpSkid.castShadow = true;
    scene.add(pumpSkid);

    // Place 4: 26m Cross-Braced A-Frame Lattice Headframe Tower & Hoist Engine House (ZONE-E SE)
    const headframe = createHeadframeAndEscapeShaft(54.0, 42.0, corrugatedTex);
    headframe.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    headframe.group.userData = { type: 'ZONE', zoneId: 'ZONE-E' };
    scene.add(headframe.group);
    s.interactiveObjects.push(headframe.group);
    s.sheaveWheels.push(headframe.sheaveWheel);

    // Place 5: Operations Control Building, Diesel Fuel Farm, 11kV Substation, Helipad & 16m Comms Tower
    const opsYard = createUtilitySubstationYard(52.0, -38.0, helipadTex);
    opsYard.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    opsYard.userData = { type: 'ZONE', zoneId: 'ZONE-D' };
    scene.add(opsYard);
    s.interactiveObjects.push(opsYard);

    // Place 6: Underground Emergency Refuge Chamber + Glowing Green Exit Corridor (ZONE-E)
    const refuge = createRefugeAndEscapeRoute(escapeSignTex);
    refuge.group.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    refuge.group.userData = { type: 'ZONE', zoneId: 'ZONE-E' };
    scene.add(refuge.group);
    s.interactiveObjects.push(refuge.group);

    // 2 Surface Rotary Blast-Hole Drill Rigs working the upper Sandstone Bench
    [
      { x: -12.0, z: -52.0, rotY: 0.6, zoneId: 'ZONE-A' },
      { x: 18.0, z: -48.0, rotY: -0.4, zoneId: 'ZONE-A' },
    ].forEach((dr) => {
      const rig = createSurfaceDrillRigMesh(cautionTex);
      rig.position.set(dr.x, getPitElevation(dr.x, dr.z), dr.z);
      rig.rotation.y = dr.rotY;
      rig.userData = { type: 'ZONE', zoneId: dr.zoneId };
      rig.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      scene.add(rig);
      s.interactiveObjects.push(rig);
    });

    // Arched RFID Checkpoint Gates across all 5 Operational Sectors
    [
      { zoneId: 'ZONE-A', x: -36.0, z: -34.0, rotY: Math.PI * 0.25 },
      { zoneId: 'ZONE-B', x: -21.0, z: 31.0, rotY: Math.PI * 0.5 },
      { zoneId: 'ZONE-C', x: -30.0, z: 24.0, rotY: -0.45 },
      { zoneId: 'ZONE-D', x: 30.0, z: -6.0, rotY: 0.25 },
      { zoneId: 'ZONE-E', x: 34.0, z: 34.0, rotY: -0.35 },
    ].forEach((rg) => {
      const gate = createRfidGateMesh(rg.zoneId, rg.x, rg.z, rg.rotY);
      scene.add(gate);
      s.interactiveObjects.push(gate);
    });

    // High-Mast Lattice Floodlight Towers across the 180m Canyon Rim
    [
      { x: -28.0, z: -52.0 },
      { x: 32.0, z: -50.0 },
      { x: -64.0, z: 14.0 },
      { x: 64.0, z: 12.0 },
      { x: 16.0, z: 54.0 },
      { x: -12.0, z: -18.0 },
    ].forEach((lt) => {
      const ly = getPitElevation(lt.x, lt.z);
      const ltGroup = new THREE.Group();
      ltGroup.position.set(lt.x, ly, lt.z);
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.36, 10.5, 10),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75 })
      );
      pole.position.y = 5.25;
      const crossArm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.24), new THREE.MeshStandardMaterial({ color: 0x334155 }));
      crossArm.position.y = 10.6;
      const lampBar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.55, 0.55), new THREE.MeshBasicMaterial({ color: 0xfef9c3 }));
      lampBar.position.y = 10.85;
      ltGroup.add(pole, crossArm, lampBar);
      scene.add(ltGroup);
    });

    // Perimeter Safety Berm Guardrail Posts lining the 180m Rim Road
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
    for (let i = -SITE_HALF + 8; i <= SITE_HALF - 8; i += 12) {
      [
        [i, -SITE_HALF + 3.5],
        [i, SITE_HALF - 3.5],
        [-SITE_HALF + 3.5, i],
        [SITE_HALF - 3.5, i],
      ].forEach(([px, pz]) => {
        const py = getPitElevation(px, pz);
        const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.45, 8), postMat);
        bollard.position.set(px, py + 0.72, pz);
        scene.add(bollard);
      });
    }

    // Heavy Ultra-Class Fleet (16 Mining Vehicles, Excavators, & Continuous Miners)
    const vehiclesGroup = new THREE.Group();
    scene.add(vehiclesGroup);
    s.vehiclesGroup = vehiclesGroup;

    const vehiclePlacements = [
      { id: 'EQ-CM-01', type: 'continuousMiner', x: -14.0, z: 34.0, rotY: 0, zoneId: 'ZONE-B', sensorId: 'SENSOR-005', fixedY: getPitElevation(-6, 34) + 0.2 },
      { id: 'EQ-CM-02', type: 'continuousMiner', x: 9.0, z: 10.0, rotY: -0.65, zoneId: 'ZONE-B', sensorId: 'SENSOR-003' },
      { id: 'EQ-EX-01', type: 'excavator', x: -46.0, z: -22.0, rotY: -0.4, zoneId: 'ZONE-A', sensorId: 'SENSOR-001' },
      { id: 'EQ-TR-02', type: 'truck', x: -24.0, z: 6.0, rotY: 0.45, zoneId: 'ZONE-C', sensorId: 'SENSOR-006' },
      { id: 'EQ-EX-03', type: 'excavator', x: -10.0, z: -26.0, rotY: -1.1, zoneId: 'ZONE-C', sensorId: 'SENSOR-008' },
      { id: 'EQ-TR-04', type: 'truck', x: 26.0, z: -46.0, rotY: 2.3, zoneId: 'ZONE-A', sensorId: 'SENSOR-002' },
      { id: 'EQ-EX-05', type: 'excavator', x: 20.0, z: 18.0, rotY: 2.4, zoneId: 'ZONE-B', sensorId: 'SENSOR-004' },
      { id: 'EQ-TR-06', type: 'truck', x: 4.0, z: 34.0, rotY: 0.05, zoneId: 'ZONE-B', sensorId: 'SENSOR-005', fixedY: getPitElevation(-6, 34) + 0.2 },
      { id: 'EQ-TR-07', type: 'truck', x: 44.0, z: 4.0, rotY: 1.7, zoneId: 'ZONE-D', sensorId: 'SENSOR-009' },
      { id: 'EQ-EX-08', type: 'excavator', x: 8.0, z: 48.0, rotY: -2.1, zoneId: 'ZONE-D', sensorId: 'SENSOR-010' },
      { id: 'EQ-EX-09', type: 'excavator', x: -38.0, z: 28.0, rotY: 0.5, zoneId: 'ZONE-C', sensorId: 'SENSOR-007' },
      { id: 'EQ-TR-10', type: 'truck', x: 56.0, z: -14.0, rotY: 2.8, zoneId: 'ZONE-D', sensorId: 'SENSOR-010' },
      { id: 'EQ-TR-11', type: 'truck', x: -62.0, z: 32.0, rotY: 0.9, zoneId: 'ZONE-C', sensorId: 'SENSOR-007' },
      { id: 'EQ-TR-12', type: 'truck', x: -28.0, z: -58.0, rotY: -0.25, zoneId: 'ZONE-A', sensorId: 'SENSOR-002' },
    ];

    vehiclePlacements.forEach((vp) => {
      const y = vp.fixedY !== undefined ? vp.fixedY : getPitElevation(vp.x, vp.z);
      const mesh =
        vp.type === 'continuousMiner'
          ? createContinuousMinerMesh()
          : vp.type === 'excavator'
          ? createExcavatorMesh(cautionTex)
          : createHaulTruckMesh(cautionTex);
      mesh.position.set(vp.x, y, vp.z);
      mesh.rotation.y = vp.rotY;
      mesh.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      mesh.userData = { type: 'ZONE', zoneId: vp.zoneId, sensorId: vp.sensorId };
      vehiclesGroup.add(mesh);
      s.interactiveObjects.push(mesh);
      if (vp.type === 'continuousMiner' && mesh.userData.cutterDrum) {
        s.continuousMiners.push(mesh.userData.cutterDrum);
      } else {
        s.vehicleObjects.push({ mesh, basePos: new THREE.Vector3(vp.x, y, vp.z), spec: vp });
      }
    });

    // All 5 Zone Twin-Stage Exhaust Ventilation Fan Stations
    const beaconGroup = new THREE.Group();
    scene.add(beaconGroup);
    s.beaconGroup = beaconGroup;
    [
      { id: 'FAN-ZONE-A', x: -28.0, z: -60.0, zoneId: 'ZONE-A' },
      { id: 'FAN-ZONE-B', x: 34.0, z: 20.0, zoneId: 'ZONE-B' },
      { id: 'FAN-ZONE-C', x: -46.0, z: 26.0, zoneId: 'ZONE-C' },
      { id: 'FAN-ZONE-D', x: 46.0, z: -26.0, zoneId: 'ZONE-D' },
      { id: 'FAN-ZONE-E', x: 42.0, z: 56.0, zoneId: 'ZONE-E' },
    ].forEach((b) => {
      const fanObj = createVentFanStation(b.id, b.zoneId, b.x, b.z);
      fanObj.group.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      beaconGroup.add(fanObj.group);
      s.interactiveObjects.push(fanObj.group);
      s.fanObjects.push(fanObj);
    });

    const workerGroup = new THREE.Group();
    scene.add(workerGroup);
    s.workerMeshes = workerGroup;

    // 13 Industrial Sensor Telemetry Stations + Luminous Cyan Fiber Links
    const telemetryGroup = new THREE.Group();
    scene.add(telemetryGroup);
    s.telemetryGroup = telemetryGroup;

    Object.entries(SENSOR_COORDS).forEach(([sensorId, coord]) => {
      const sy = getPitElevation(coord.x, coord.z);
      const node = new THREE.Group();
      node.position.set(coord.x, sy + 0.18, coord.z);
      node.userData = { type: 'SENSOR', sensorId, zoneId: coord.zoneId };

      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.25, 2.4, 12),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.32 })
      );
      pole.position.y = 1.2;
      const cabinet = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.85, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65 })
      );
      cabinet.position.y = 1.65;
      node.add(pole, cabinet);

      const sphereMat = new THREE.MeshStandardMaterial({
        color: 0x16a34a,
        emissive: 0x16a34a,
        emissiveIntensity: 0.9,
      });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 16), sphereMat);
      sphere.position.y = 2.75;
      node.add(sphere);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x16a34a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.54,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.75, 32), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.12;
      node.add(halo);

      telemetryGroup.add(node);
      s.interactiveObjects.push(sphere);
      s.sensorMeshes.set(sensorId, { group: node, sphereMat, haloMat, halo });
      s.pinAnchors.push({
        sensorId,
        zoneId: coord.zoneId,
        worldPos: new THREE.Vector3(coord.x, sy + 3.65, coord.z),
      });
    });

    [
      ['SENSOR-001', 'SENSOR-008'],
      ['SENSOR-008', 'SENSOR-005'],
      ['SENSOR-005', 'SENSOR-003'],
      ['SENSOR-003', 'SENSOR-004'],
      ['SENSOR-005', 'SENSOR-006'],
      ['SENSOR-006', 'SENSOR-007'],
      ['SENSOR-003', 'SENSOR-009'],
      ['SENSOR-009', 'SENSOR-010'],
      ['SENSOR-010', 'SENSOR-012'],
      ['SENSOR-005', 'SENSOR-013'],
      ['SENSOR-013', 'SENSOR-011'],
    ].forEach(([idA, idB]) => {
      const a = SENSOR_COORDS[idA];
      const b = SENSOR_COORDS[idB];
      const ya = getPitElevation(a.x, a.z) + 2.95;
      const yb = getPitElevation(b.x, b.z) + 2.95;
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const midY = Math.max(ya, yb, getPitElevation(midX, midZ)) + 4.2;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(a.x, ya, a.z),
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(b.x, yb, b.z)
      );
      telemetryGroup.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, 24, 0.11, 8, false),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.44 })
        )
      );
    });

    // Atmospheric Dust Particles
    const particleCount = 460;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 160;
      pPositions[i * 3 + 1] = -8 + Math.random() * 34;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 160;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const dustPoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.28, transparent: true, opacity: 0.42 })
    );
    scene.add(dustPoints);
    s.dustPoints = dustPoints;

    const selectedMarker = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.75, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    selectedMarker.rotation.x = -Math.PI / 2;
    selectedMarker.visible = false;
    scene.add(selectedMarker);
    s.selectedMarker = selectedMarker;

    // Monumental Lighting Rig across 180m Site
    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 1.05));

    const sunLight = new THREE.DirectionalLight(0xfff7ed, 2.15);
    sunLight.position.set(105, 145, 85);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
    sunLight.shadow.camera.near = 20;
    sunLight.shadow.camera.far = 380;
    sunLight.shadow.camera.left = -112;
    sunLight.shadow.camera.right = 112;
    sunLight.shadow.camera.top = 112;
    sunLight.shadow.camera.bottom = -112;
    sunLight.shadow.bias = -0.0003;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-95, 58, -92);
    scene.add(rimLight);

    const driftLight = new THREE.PointLight(0xfde68a, 90, 48, 1.4);
    driftLight.position.set(-6, getPitElevation(-6, 34) + 4.2, 34);
    scene.add(driftLight);

    const refugeLight = new THREE.PointLight(0x34d399, 55, 36, 1.4);
    refugeLight.position.set(20.0, getPitElevation(20.0, 29.0) + 4.5, 29.0);
    scene.add(refugeLight);

    const clock = new THREE.Clock();
    let frameCount = 0;

    const animate = () => {
      s.animFrameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;

      if (s.cameraTweening) {
        s.spherical.radius = THREE.MathUtils.lerp(s.spherical.radius, s.desiredSpherical.radius, 0.1);
        s.spherical.phi = THREE.MathUtils.lerp(s.spherical.phi, s.desiredSpherical.phi, 0.1);
        s.spherical.theta = THREE.MathUtils.lerp(s.spherical.theta, s.desiredSpherical.theta, 0.1);
        s.target.lerp(s.desiredTarget, 0.1);
        if (
          Math.abs(s.spherical.radius - s.desiredSpherical.radius) < 0.05 &&
          s.target.distanceTo(s.desiredTarget) < 0.05
        ) {
          s.cameraTweening = false;
        }
      }

      const { radius, phi, theta } = s.spherical;
      camera.position.x = s.target.x + radius * Math.sin(phi) * Math.sin(theta);
      camera.position.y = s.target.y + radius * Math.cos(phi);
      camera.position.z = s.target.z + radius * Math.sin(phi) * Math.cos(theta);
      camera.lookAt(s.target);

      s.continuousMiners.forEach((drum) => {
        drum.rotation.z -= dt * 4.5;
      });
      s.sheaveWheels.forEach((wheel) => {
        wheel.rotation.z += dt * 0.95;
      });

      s.vehicleObjects.forEach((v, idx) => {
        if (v.spec.type === 'excavator' && v.mesh.userData.armGroup) {
          v.mesh.userData.armGroup.rotation.y = Math.sin(time * 0.78 + idx) * 0.34;
        } else if (v.spec.type === 'truck' && v.spec.fixedY === undefined) {
          const driftAmt = Math.sin(time * 0.34 + idx * 1.4) * 3.8;
          const nx = v.basePos.x + Math.cos(v.spec.rotY) * driftAmt;
          const nz = v.basePos.z - Math.sin(v.spec.rotY) * driftAmt;
          v.mesh.position.set(nx, getPitElevation(nx, nz), nz);
        }
      });

      if (s.conveyorAnim) {
        s.conveyorAnim.lumps.forEach((item) => {
          const t = (time * 0.08 + item.offset) % 1;
          item.mesh.position.lerpVectors(s.conveyorAnim.startPt, s.conveyorAnim.endPt, t);
          item.mesh.position.y += 0.55;
          item.mesh.rotation.x += dt * 1.2;
        });
      }

      s.fanObjects.forEach((f) => {
        const liveZone = zonesRef.current.find((z) => z.zoneId === f.zoneId);
        const speedPct = liveZone?.fanSpeedPercent ?? 25;
        if (speedPct > 0) {
          f.rotorGroup.rotation.x += dt * (2.5 + (speedPct / 100) * 18);
        }
        const zStatus = liveZone?.status || 'NORMAL';
        f.beaconMat.color.setHex(
          zStatus === 'CRITICAL' ? 0xdc2626 : zStatus === 'WARNING' ? 0xd97706 : speedPct > 0 ? 0x16a34a : 0x64748b
        );
      });

      s.sensorMeshes.forEach((m) => {
        const pulse = 1 + Math.sin(time * 3.2) * 0.14;
        m.halo.scale.set(pulse, pulse, 1);
      });

      if (s.dustPoints) s.dustPoints.rotation.y = time * 0.01;

      renderer.render(scene, camera);

      if (frameCount === 0 && !compactPreview) {
        scheduleStage(120, 48, 'Generating PBR Rock & Geological Cutaway (180m×180m)...');
        scheduleStage(280, 78, 'Assembling Subterranean Drift, Headframe & Conveyor...');
        scheduleStage(440, 96, 'Synchronizing Live Sensors, Workers & Fans...');
        const doneId = setTimeout(() => {
          if (!cancelled) {
            setLoadProgress(100);
            setLoadStageLabel('3D Digital Twin Ready');
          }
        }, 560);
        const hideId = setTimeout(() => {
          if (!cancelled) setSceneLoading(false);
        }, 760);
        bootTimerIds.push(doneId, hideId);
      }

      frameCount++;
      if (frameCount % 3 === 0 && mount) {
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        setProjectedPins(
          s.pinAnchors.map((p) => {
            const vec = p.worldPos.clone().project(camera);
            return { ...p, x: (vec.x * 0.5 + 0.5) * w, y: (-vec.y * 0.5 + 0.5) * h, visible: vec.z < 1 };
          })
        );
      }
    };

    animate();

    const handleResize = () => {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(mount);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelled = true;
      bootTimerIds.forEach((id) => clearTimeout(id));
      resizeObs.disconnect();
      window.removeEventListener('resize', handleResize);
      if (s.animFrameId) cancelAnimationFrame(s.animFrameId);
      envTex.dispose();
      pmrem.dispose();
      rockPbr.map.dispose();
      rockPbr.normalMap.dispose();
      rockPbr.roughnessMap.dispose();
      cautionTex.dispose();
      corrugatedTex.dispose();
      washeryTex.dispose();
      helipadTex.dispose();
      portalSignTex.dispose();
      escapeSignTex.dispose();
      if (renderer.domElement && mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, [compactPreview]);

  useEffect(() => {
    const mount = threeMountRef.current;
    const s = threeStateRef.current;
    if (!mount || !s.camera || !s.renderer) return;
    const id = requestAnimationFrame(() => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      s.camera.aspect = mount.clientWidth / mount.clientHeight;
      s.camera.updateProjectionMatrix();
      s.renderer.setSize(mount.clientWidth, mount.clientHeight);
    });
    return () => cancelAnimationFrame(id);
  }, [wideViewport]);

  useEffect(() => {
    const s = threeStateRef.current;
    if (!s.sensorMeshes) return;

    const showSensors = layers.showSensors !== false;
    const showWarnings = layers.showWarnings !== false;

    if (s.telemetryGroup) s.telemetryGroup.visible = showSensors;

    sensors.forEach((sensor) => {
      const m = s.sensorMeshes.get(sensor.sensorId);
      if (!m) return;
      const isIsolated = isolateZoneId === 'ALL' || isolateZoneId === sensor.zoneId;
      m.group.visible = showSensors && isIsolated;

      let hex = 0x16a34a;
      if (sensor.status === 'CRITICAL' && showWarnings) hex = 0xdc2626;
      else if ((sensor.status === 'WARNING' || sensor.status === 'MALFUNCTION') && showWarnings) hex = 0xd97706;
      else if (sensor.status === 'OFFLINE') hex = 0x64748b;

      m.sphereMat.color.setHex(hex);
      m.sphereMat.emissive.setHex(hex);
      m.haloMat.color.setHex(hex);

      if (selectedSensorId === sensor.sensorId && s.selectedMarker) {
        s.selectedMarker.position.copy(m.group.position);
        s.selectedMarker.position.y += 0.05;
        s.selectedMarker.visible = showSensors;
      }
    });

    if (s.workerMeshes) {
      s.workerMeshes.visible = layers.showWorkers !== false;
      const seenWorkerIds = new Set();
      workers.forEach((w, idx) => {
        seenWorkerIds.add(w.workerId);
        const activeZone = w.currentZoneId || w.assignedZoneId || 'ZONE-A';
        const anchor = ZONE_WORKER_ANCHORS[activeZone] || ZONE_WORKER_ANCHORS['ZONE-A'];
        const offsetX = ((idx % 4) - 1.5) * 2.2;
        const offsetZ = ((Math.floor(idx / 4) % 3) - 1) * 2.2;
        const wx = anchor.x + offsetX;
        const wz = anchor.z + offsetZ;
        const wy = getPitElevation(wx, wz);

        let wm = s.workerMeshesMap.get(w.workerId);
        if (!wm) {
          wm = createWorkerMesh(w.workerId, activeZone, wx, wz, wy);
          s.workerMeshes.add(wm);
          s.interactiveObjects.push(wm);
          s.workerMeshesMap.set(w.workerId, wm);
        } else {
          wm.position.set(wx, wy, wz);
          wm.userData.zoneId = activeZone;
        }
        const isZoneIsolated = isolateZoneId === 'ALL' || isolateZoneId === activeZone;
        wm.visible = Boolean(layers.showWorkers !== false && w.isInsideMine && isZoneIsolated);
      });

      for (const [workerId, wm] of s.workerMeshesMap.entries()) {
        if (!seenWorkerIds.has(workerId)) {
          s.workerMeshes.remove(wm);
          s.workerMeshesMap.delete(workerId);
        }
      }
    }
    if (s.vehiclesGroup) s.vehiclesGroup.visible = layers.showVehicles;
    if (s.beaconGroup) s.beaconGroup.visible = layers.showVentilation;
    if (s.dustPoints) s.dustPoints.visible = layers.showVentilation !== false;
  }, [sensors, workers, selectedSensorId, isolateZoneId, layers]);

  const handlePointerDown = (e) => {
    const s = threeStateRef.current;
    s.cameraTweening = false;
    s.isDragging = true;
    s.dragButton = e.button;
    s.prevMouse = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e) => {
    const s = threeStateRef.current;
    if (!s.isDragging) return;
    const dx = e.clientX - s.prevMouse.x;
    const dy = e.clientY - s.prevMouse.y;
    s.prevMouse = { x: e.clientX, y: e.clientY };

    if (s.dragButton === 0) {
      s.spherical.theta -= dx * 0.0065;
      s.spherical.phi = Math.max(0.08, Math.min(Math.PI * 0.46, s.spherical.phi - dy * 0.0065));
    } else if (s.dragButton === 2) {
      s.target.x -= dx * 0.1;
      s.target.z -= dy * 0.1;
    }
  };

  const handlePointerUp = () => {
    threeStateRef.current.isDragging = false;
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const s = threeStateRef.current;
    s.cameraTweening = false;
    s.spherical.radius = Math.max(14, Math.min(320, s.spherical.radius + e.deltaY * 0.09));
  };

  const handleClick = (e) => {
    const s = threeStateRef.current;
    const mount = threeMountRef.current;
    if (!mount || !s.camera) return;
    const rect = mount.getBoundingClientRect();
    s.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    s.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    s.raycaster.setFromCamera(s.mouse, s.camera);
    const hits = s.raycaster.intersectObjects(s.interactiveObjects, true);
    if (hits.length > 0) {
      let cur = hits[0].object;
      while (cur && !cur.userData?.type) cur = cur.parent;
      if (cur?.userData?.type === 'SENSOR') onSelectSensor?.(cur.userData.sensorId);
      else if (cur?.userData?.type === 'WORKER') onSelectWorker?.(cur.userData.workerId);
      else if (cur?.userData?.type === 'FAN') onSelectFan?.(cur.userData.fanId, cur.userData.zoneId);
      else if (cur?.userData?.zoneId) onSelectZone?.(cur.userData.zoneId);
    }
  };

  return (
    <div ref={containerRef} className="mono-card overflow-hidden flex flex-col bg-[#070D18]">
      {/* Camera Presets & Subterranean Controls (macOS Dock Style) */}
      <div className="px-3.5 py-2.5 bg-[#0F172A] text-[#F8FAFC] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {VIEW_MODES.map(({ id, label, icon: Icon }) => {
            const active = cameraPreset === id;
            return (
              <motion.button
                key={id}
                whileHover={{ y: -1.5, scale: 1.03, transition: SPRING.dock }}
                whileTap={tapScale}
                onClick={() => onCameraPresetChange?.(id)}
                className={`relative px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-colors ${
                  active ? 'text-white' : 'bg-[#1E293B] text-[#94A3B8] hover:text-white hover:bg-[#334155]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={compactPreview ? 'twinCamPresetCompact' : 'twinCamPreset'}
                    transition={SPRING.macSnappy}
                    className="absolute inset-0 rounded-lg bg-[#2563EB] shadow-sm"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{label}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          {!compactPreview && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={tapScale}
              onClick={() => setAutoTour((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border flex items-center gap-1.5 transition-colors ${
                autoTour
                  ? 'bg-[#2563EB] border-[#60A5FA]/60 text-white shadow-sm'
                  : 'bg-[#1E293B] border-[#334155] text-[#CBD5E1] hover:text-white'
              }`}
              title="Toggle Cinematic 3D Camera Auto-Tour"
            >
              {autoTour ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              <span>{autoTour ? 'Auto-Tour On' : 'Cinematic Tour'}</span>
            </motion.button>
          )}
          <button
            type="button"
            onClick={() => setCutawayOpen((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
              cutawayOpen
                ? 'bg-[#1E293B] border-[#38BDF8]/50 text-[#38BDF8]'
                : 'bg-[#1E293B] border-[#334155] text-[#CBD5E1]'
            }`}
            title="Toggle Underground Seam Cutaway Roof"
          >
            {cutawayOpen ? 'Seam Cutaway: Open' : 'Seam Cutaway: Sealed'}
          </button>
          <span className="hidden xl:inline-flex items-center px-2 py-1 rounded bg-[#1E293B] border border-[#334155] text-[10px] font-mono text-[#38BDF8]">
            180m×180m • HDR PBR
          </span>
          {unityState === 'ready' && (
            <button
              onClick={() => setUseUnityWebGLView((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-[#0891B2] text-white hover:bg-[#0E7490]"
            >
              {useUnityWebGLView ? '3D Cutaway' : 'Unity WebGL'}
            </button>
          )}
          <button
            onClick={() => onCameraPresetChange?.('overview')}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] hover:text-white"
            title="Reset Camera"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => containerRef.current?.requestFullscreen?.()}
            className="p-1.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] hover:text-white"
            title="Fullscreen"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* High-Resolution 3D Viewport */}
      <div
        className={`relative ${
          compactPreview
            ? 'h-[420px]'
            : wideViewport
            ? 'h-[720px] lg:h-[860px] 2xl:h-[920px]'
            : 'h-[660px] lg:h-[800px] 2xl:h-[860px]'
        } bg-[#070D18] overflow-hidden select-none`}
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas ref={unityCanvasRef} className={`w-full h-full block ${useUnityWebGLView ? 'block' : 'hidden'}`} />
        <div
          ref={threeMountRef}
          className={`w-full h-full cursor-grab active:cursor-grabbing ${useUnityWebGLView ? 'hidden' : 'block'}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onWheel={handleWheel}
          onClick={handleClick}
        />

        {/* Telemetry Marker Pins */}
        {layers.showLabels && layers.showSensors !== false && !useUnityWebGLView && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {projectedPins.map((p) => {
              if (!p.visible || (isolateZoneId !== 'ALL' && isolateZoneId !== p.zoneId)) return null;
              const sn = sensors.find((item) => item.sensorId === p.sensorId);
              if (!sn) return null;
              const isSel = selectedSensorId === p.sensorId;
              const isAwaiting = sn.status === 'OFFLINE' || sn.deviceId === 'AWAITING-WOKWI';
              const dotCol =
                sn.status === 'CRITICAL'
                  ? 'bg-[#DC2626]'
                  : sn.status === 'WARNING'
                  ? 'bg-[#D97706]'
                  : sn.status === 'OFFLINE'
                  ? 'bg-[#64748B]'
                  : 'bg-[#16A34A]';

              return (
                <button
                  key={p.sensorId}
                  onClick={() => onSelectSensor?.(p.sensorId)}
                  style={{ left: `${p.x}px`, top: `${p.y}px`, transform: 'translate(-50%, -125%)' }}
                  className={`pointer-events-auto absolute px-2 py-0.5 rounded-md text-[10px] font-mono whitespace-nowrap shadow-md flex items-center gap-1.5 transition-transform ${
                    isSel
                      ? 'bg-[#2563EB] text-white border border-white scale-110 z-20 font-semibold'
                      : 'bg-[#0F172A]/90 text-[#F8FAFC] border border-[#334155] z-10 hover:scale-105'
                  }`}
                >
                  <span className="relative flex h-2 w-2 items-center justify-center">
                    {(sn.status === 'CRITICAL' || sn.status === 'WARNING') && (
                      <span className={`absolute inset-0 rounded-full sm-ripple-ring ${dotCol}`} />
                    )}
                    <span className={`relative h-1.5 w-1.5 rounded-full ${dotCol}`} />
                  </span>
                  <span>
                    {sn.sensorId.slice(-3)}: {isAwaiting ? '--' : `${sn.latestValue}${sn.unit}`}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Floating Frosted Glass Live Telemetry HUD Pill inside 3D Viewport */}
        {!compactPreview && !sceneLoading && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={SPRING.mac}
            className="hidden sm:flex absolute top-3 left-3 z-20 items-center gap-3 px-3.5 py-2 rounded-xl mac-dock text-[11px] font-mono text-[#E2E8F0] pointer-events-none"
          >
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#22C55E] sm-pulse-safe" />
              <span className="text-white font-semibold">{autoTour ? 'AUTO-TOUR' : '3D LIVE'}</span>
            </span>
            <span className="text-white/20">|</span>
            <span>Sensors: <strong className="text-white">{sensors.filter((s) => s.connectionStatus === 'ONLINE').length}/{sensors.length}</strong></span>
            <span className="text-white/20">|</span>
            <span>Crew: <strong className="text-white">{workers.filter((w) => w.isInsideMine).length}</strong></span>
            <span className="text-white/20">|</span>
            <span>Fans: <strong className="text-[#38BDF8]">{zones.filter((z) => z.ventilationActive).length}/{zones.length}</strong></span>
          </motion.div>
        )}

        {/* Dedicated 3D Digital Twin Loading Screen */}
        {!compactPreview && (
          <DigitalTwinLoadingOverlay
            visible={sceneLoading || unityState === 'loading'}
            progress={unityState === 'loading' ? Math.max(loadProgress, 65) : loadProgress}
            stageLabel={
              unityState === 'loading'
                ? 'Loading Unity WebGL Digital Twin binary...'
                : loadStageLabel
            }
            rendererMode={unityState === 'loading' ? 'UNITY WEBGL ENGINE' : 'THREE.JS HDR PBR'}
          />
        )}

        <div className="absolute bottom-3 left-3 pointer-events-none text-[11px] font-mono text-[#CBD5E1] bg-[#0F172A]/85 mac-glass px-2.5 py-1 rounded-md border border-[#334155]">
          Left-drag: Rotate • Right-drag: Pan • Scroll: Zoom • Click sensors, miners, fans, drills or silos
        </div>
      </div>
    </div>
  );
}
