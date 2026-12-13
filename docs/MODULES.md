# SMART MINE — RBAC Roles, Modules, Zone Scoping & Safety Rules

This document defines the database-enforced Role-Based Access Control (RBAC) architecture, module permissions, zone scoping rules, RFID current-location separation, and ESP32 hardware command safety locks for **SMART MINE — Digital Twin Based Smart Coal Mine Safety & Monitoring System**.

> **Important:** All role permissions, zone restrictions, hardware command locks, and input validations are enforced server-side in Express middleware and route handlers (`backend/middleware/auth.js`, `backend/routes/*.js`, `backend/services/*.js`). UI restrictions mirror backend authority for convenience only.

---

## 1. The 7 System Roles & Accounts

All seeded demo accounts use the password `MineTwin@2026` (seed defined in `backend/config/seed.js` & `backend/utils/rbacConfig.js`):

| Role | Seeded Email | Zone Scope | Purpose & Governing Boundaries |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin@minetwin.local` | `ALL` | Unrestricted control across all 14 modules, user lifecycle (create, edit, suspend/reactivate, reset password, delete), role customization, hardware locks, simulator, and audit logs. Protected from deletion or privilege downgrade by non-Super Admins. |
| **Mine Manager** | `admin@minetwin.local` | `ALL` | Full operational oversight across mine zones, 3D Digital Twin, sensors, workforce roll-call, machinery/ventilation control, incident escalation/resolution, analytics, and exports. Cannot manage Super Admin/user accounts, system roles, global `dataMode`/`hardwareCommandLock`, or view audit logs. |
| **Safety Officer** | `safety@minetwin.local` | `ALL` | Atmospheric safety monitoring, incident creation/acknowledgement/resolution (`alerts:approve`), evacuation alarm siren/purge (`equipment:approve`), auto-safety engine toggle, safety compliance reports & exports. Cannot calibrate sensors, manage users/roles, or change global `dataMode`. |
| **Mine Supervisor** | `supervisor@minetwin.local` | `ASSIGNED` (`ZONE-A`, `ZONE-B`) | Assigned-sector shift management: crew attendance, RFID portal check-in/check-out (`workers:edit`), zone ventilation adjustments (`equipment:manage`), incident reporting, and alert acknowledgement within assigned sectors only. Blocked (`403`) from unassigned zones and cannot resolve/delete alerts (`alerts:approve` required). |
| **Sensor / IoT Engineer** | `iot@minetwin.local` | `ALL` | Sensor lifecycle management (`create`, `edit`, `delete`, calibration & threshold tuning), ESP32/Wokwi gateway device management (`integrations:*`), hardware ingestion health, and technical alert triage. Blocked (`403`) from workforce editing, user administration, and unsafe manual actuator commands (`equipment:manage`). |
| **Worker** | `worker@minetwin.local` | `ASSIGNED` (`ZONE-B` / `WRK-101`) | Personal worker portal (`/api/workers/me`): view own zone status, RFID scan history, safety notifications, assigned operational tasks, update personal contact details, and submit emergency hazard reports in own sector. Cannot inspect crew registries or system controls (`403`). |
| **Auditor / Viewer** | `auditor@minetwin.local` | `ALL` | Strict read-only inspection across dashboard, 3D Twin, zones, sensors, workforce, equipment, alerts, analytics, and reports, with CSV/print export privileges. All mutations return `403`. |

---

## 2. Module & Action Permission Matrix (14 Modules × 7 Actions)

Actions supported per module: `view`, `create`, `edit`, `delete`, `export`, `approve`, `manage`.

| Module Key | Super Admin | Mine Manager | Safety Officer | Mine Supervisor | Sensor / IoT Engineer | Worker | Auditor / Viewer |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`dashboard`** | All | `view, export` | `view` | `view` | `view` | `view` | `view` |
| **`digitalTwin`** | All | `view` | `view` | `view` | `view` | — | `view` |
| **`mineZones`** | All | `view, edit, manage` | `view` | `view` | `view` | `view` | `view` |
| **`sensors`** | All | `view, export` | `view` | `view` | `view, create, edit, delete, manage` | — | `view` |
| **`workers`** | All | `view, edit, export` | `view` | `view, edit` | — | *(own `/me` only)* | `view` |
| **`equipment`** | All | `view, create, edit, approve, manage` | `view, approve` *(buzzer/evac)* | `view, manage` | `view` | — | `view` |
| **`alerts`** | All | `view, create, edit, approve` | `view, create, edit, approve, export` | `view, create, edit` | `view, create, edit` | `view, create` *(hazard report)* | `view` |
| **`analytics`** | All | `view, export` | `view` | `view` | `view, export` | — | `view, export` |
| **`reports`** | All | `view, export` | `view, export` | — | — | — | `view, export` |
| **`integrations`** | All | `view` | — | — | `view, create, edit, delete, manage` | — | — |
| **`users`** | All | — | — | — | — | — | — |
| **`roles`** | All | — | — | — | — | — | — |
| **`settings`** | All | — | — | — | — | — | — |
| **`auditLogs`** | All | — | — | — | — | — | — |

> *Super Admin governance also allows creating custom roles (`POST /api/roles`), duplicating presets, and applying per-user permission overrides (`PUT /api/auth/users/:id`).*

---

## 3. Worker Current Location (`currentZoneId`) vs HR Assignment (`assignedZoneId`)

In earlier versions, RFID checkpoint scans mutated `worker.assignedZoneId`, overwriting the miner's permanent HR shift assignment whenever they entered another sector. The schema and pipeline now strictly separate these two fields:

- **`assignedZoneId`**: Permanent HR/shift sector assignment edited only in Workforce Management (`POST /api/workers`, `PUT /api/workers/:id`).
- **`currentZoneId`**: Live underground checkpoint sector updated exclusively by RFID telemetry (`POST /api/rfid/scan`):
  - **`ENTRY` / `CHECKPOINT`**: sets `isInsideMine = true`, `status = 'INSIDE_MINE'`, `currentZoneId = targetZone` (leaving `assignedZoneId` unchanged).
  - **`EXIT`**: sets `isInsideMine = false`, `status = 'OUTSIDE'`, `currentZoneId = null` (leaving `assignedZoneId` unchanged).
- **Consumers Updated:**
  - `MineZone.activeWorkersCount` is calculated using `{ currentZoneId: zoneId, isInsideMine: true }`.
  - `applyWorkerZoneFilter()` scopes supervisor queries across `{ currentZoneId }` and outside workers in `{ currentZoneId: null, assignedZoneId }`.
  - **Three.js Twin (`frontend/src/digital-twin/UnityTwinCanvas.jsx`)** renders live worker meshes dynamically at `currentZoneId || assignedZoneId` when `isInsideMine === true` and hides/isolates them accurately.
  - **Unity 6 Bridge (`MineTwinBridge.cs` & `WorkerAvatarController.cs`)** consumes `WorkerPayload.currentZoneId` (with fallback to `assignedZoneId`) for zone isolation filtering and click inspection.

---

## 4. ESP32 Hardware Command Lock (`hardwareCommandLock`)

When `SystemSetting.dataMode === 'HARDWARE'`:
- `hardwareCommandLock` defaults to `true` (safe read-only hardware telemetry mode unless explicitly unlocked by Super Admin).
- Manual actuator mutations (`POST /api/controls/simulate`) return **HTTP `423 Locked`** (`hardwareLocked: true`), record an audit failure (`HARDWARE_COMMAND_BLOCKED`) plus a blocked `ControlEvent` (`hardwareDispatched: false`, `value: 0`), and leave physical zone actuators untouched.
- Automated `hazardEngine.js` continues generating `WARNING` / `CRITICAL` alerts and logging blocked safety events (`reason` & `autoActionTaken` noting the command lock), while `/api/sensors/data` & `/api/sensors/device-state` advertise `controls.hardwareLocked = true` with safe `fanActive: false`, `fanSpeedPercent: 0`, and `buzzerActive: false`.
- Setting `hardwareCommandLock: false` via `POST /api/controls/settings` enables physical hardware relay command dispatch (`hardwareDispatched: true`).

---

## 5. Strict Input Validation Rules (`HTTP 400`)

Invalid client input returns **`HTTP 400`** (never `500`), enforced across:
- Malformed JSON payloads, Mongoose `ValidationError`, and `CastError` (`backend/server.js`).
- Non-finite or out-of-range simulation speeds (`< 500ms`), invalid scenario keys, or attempting synthetic scenarios while `dataMode === 'HARDWARE'` (`sensorSimulator.js`, `simulationRoutes.js`).
- Invalid actuator `targetType`, `action`, or non-numeric / out-of-bounds fan speed (`0..100`) (`controlRoutes.js`).
- Non-numeric sensor ingestion values, negative raw ADC, unknown `sensorId`, or invalid calibration / `warning >= critical` thresholds (`ingestionService.js`, `sensorRoutes.js`).
- Unknown `zoneId` or invalid RFID `action` (`rfidRoutes.js`), negative depth or fan percentage outside `0..100` (`zoneRoutes.js`), and invalid `from`/`to` dates or report periods/export types (`reportRoutes.js`).
