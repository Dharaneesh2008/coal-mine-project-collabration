# Unity 3D Digital Twin & WebGL Integration Guide

## Overview
The `unity-project/` directory is a standalone **Unity 6 (6000.6.3f1) Universal Render Pipeline (URP)** project containing the underground & terraced geological cutaway coal mine 3D scene (`Assets/Scenes/CoalMineDigitalTwin.unity`).

If a compiled WebGL export is not yet placed inside `frontend/public/unity-webgl/`, [UnityTwinCanvas.jsx](../frontend/src/digital-twin/UnityTwinCanvas.jsx) automatically initializes the interactive Three.js 3D terraced geological cutaway model while preserving the identical `unityBridge.js` selection and telemetry interface.

### Included 3D Scene Elements
- **Terraced Geological Cutaway & Underground Tunnels**: Stratified bedrock cutaway (`Slate`, `Terracotta`, `Tan Sandstone`, `Coal Seam`, `Deep Bedrock`), vaulted haulage tunnel, East coal extraction drift (`ZONE-B`), West ventilation return drift (`ZONE-C`), central substation (`ZONE-D`), and deep seam refuge (`ZONE-E`).
- **Mining Equipment & Beacons**: Continuous mining machine, haulage shuttle trucks, excavators, animated coal conveyor belt (`ConveyorBeltAnimator.cs`), industrial ventilation fans (`ZoneController.cs`), and orange telemetry towers.
- **13 Interactive Sensors** (`SENSOR-001`..`SENSOR-013` via `SensorNodeController.cs`): Dynamic Green/Amber/Red/Grey status indicators and click selection highlight rings.
- **20 Worker Avatars** (`WRK-101`..`WRK-120` via `WorkerAvatarController.cs`): Positioned at their last known discrete RFID checkpoint.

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
