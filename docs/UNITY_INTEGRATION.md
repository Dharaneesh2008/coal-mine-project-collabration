# Unity 3D Digital Twin & WebGL Integration Guide

## Overview
The `unity-project/` directory is a standalone **Unity 6 (6000.6.3f1) Universal Render Pipeline (URP)** project containing the underground & terraced geological cutaway coal mine 3D scene (`Assets/Scenes/CoalMineDigitalTwin.unity`).

If a compiled WebGL export is not yet placed inside `frontend/public/unity-webgl/`, [UnityTwinCanvas.jsx](../frontend/src/digital-twin/UnityTwinCanvas.jsx) automatically initializes the interactive Three.js 3D terraced geological cutaway model while preserving the identical `unityBridge.js` selection and telemetry interface.

### Included 3D Scene Elements (4K 180m URP & Three.js PBR Edition)
- **180m × 180m 4K PBR Terraced Geological Cutaway & Underground Tunnels (`MineTextureGenerator.cs`, `MineGeologyAndAssets.cs`, `mineGeology.js`)**: Multi-submesh sculpted 7-bench bedrock & open-pit strata cutaway (`Slate Overburden`, `Ferric Clay`, `Sandstone`, `Carbonaceous Shale`, `Primary & Deep Anthracite Coal Seams`, `Pit Haul Floor`, `Deep Bedrock`, plus 56 sculpted bench rock boulders) with `4096×4096` Albedo, Tangent-Space Normal, and Metallic/Smoothness maps, paired with interconnected vaulted tunnels (`MainHaulageTunnel`, `EastExtractionDrift`, `WestConveyorDrift`, `EastHoistCrosscut`, `DeepSeamCrosscut`), glowing utility conduits, and illuminated vertical hoist shafts.
- **High-Detail Mining Equipment & Industrial Infrastructure (`mineEquipment.js`, `CoalMineSceneBuilder.cs`)**: Multi-part Continuous Miners (`ZONE-B` & `ZONE-C`), 6-wheel tandem-axle haul dump trucks with hydraulic pistons & faceted coal loads (`VehiclePathMover.cs`), crawler excavators with forged bucket teeth, twin surface rotary blast-hole drill rigs (`SurfaceDrillRig_WestBench`, `SurfaceDrillRig_EastHighwall`), truss conveyor belt systems feeding conical-roof coal silos & jagged coal stockpiles (`ConveyorBeltAnimator.cs`), 25m diagonally X-braced steel headframe winding tower with raker backstays, dewatering sump basin, HV substation with diesel fuel tanks, floodlight towers, twin-stage exhaust fans (`ZoneController.cs`), and glowing cyan telemetry network arcs.
- **4K URP Rendering, Post-Processing & Optimization (`PC_RPAsset.asset`, `PC_Renderer.asset`)**: 4× MSAA, SMAA anti-aliasing, 4096 shadow maps (`240m` shadow distance), Screen-Space Ambient Occlusion (SSAO), ACES Filmic Tonemapping + Bloom (`Mine4KVolumeProfile.asset`), atmospheric dust particles, and `LODGroup` distance culling.
- **13 Interactive 3D Sensor Pylons** (`SENSOR-001`..`SENSOR-013` via `SensorNodeController.cs`): Armored sensor totems with dynamic Green (Normal) / Orange (Warning) / Red (Danger) / Grey (Offline) status domes, pulsing floor rings, and camera-facing dark-backed billboard labels.
- **20 Detailed Worker Avatars** (`WRK-101`..`WRK-120` via `WorkerAvatarController.cs`): Wearing hi-vis reflective vests, oxygen self-rescuers, helmets & headlamps, synchronized via live `currentZoneId` / discrete RFID checkpoints.

---

## JavaScript <-> Unity Message Formats

### 1. JavaScript -> Unity (`unityInstance.SendMessage('MineTwinBridge', method, json)`)
- `OnFullStateSync(json)`: `{ "sensors": [...], "zones": [...], "workers": [...] }`
- `OnSensorUpdate(json)`: `{ "sensorId": "SENSOR-003", "latestValue": 1650, "unit": "ppm", "status": "CRITICAL" }`
- `OnZoneUpdate(json)`: `{ "zoneId": "ZONE-B", "status": "CRITICAL", "ventilationActive": true, "fanSpeedPercent": 100, "buzzerActive": true }`
- `OnWorkerUpdate(json)`: `{ "workerId": "WRK-101", "isInsideMine": true, "lastCheckpoint": "...", "lastCheckpointCoords": { "x": 16, "y": 0, "z": 31 } }`
- `OnFanControl(json)`: Same payload as `OnZoneUpdate`.
- `FocusTarget(json)`: `{ "type": "sensor" | "worker" | "zone", "id": "SENSOR-003" }`

### 2. Unity -> JavaScript (`Assets/Plugins/WebGL/MineTwinBridge.jslib` -> `window.MineTwinUnityBridge`)
- `onUnityReady()`
- `onSensorSelected(json)`: `{"sensorId":"SENSOR-003","zoneId":"ZONE-B"}`
- `onWorkerSelected(json)`: `{"workerId":"WRK-101","zoneId":"ZONE-B"}`
- `onZoneSelected(json)`: `{"zoneId":"ZONE-B"}`
- `onUnityEvent(json)`: `{"eventType":"...","payload":"..."}`

---

## Opening & Rebuilding WebGL in Unity Hub
1. Open `unity-project/` in **Unity Hub** using **Unity 6000.6.3f1** (with WebGL Build Support installed).
2. Open `Assets/Scenes/CoalMineDigitalTwin.unity` (or click menu **MineTwin -> 1. Build Underground Coal Mine Scene** to regenerate).
3. To export WebGL into React (`frontend/public/unity-webgl/`), click **MineTwin -> 2. Build Scene & Export WebGL**.
4. Make sure WebGL **Compression Format** is set to **Disabled** (or configure your HTTP server with `Content-Encoding` headers for Brotli/Gzip).
